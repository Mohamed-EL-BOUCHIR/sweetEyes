import pytest

from app.db.database import db_session, get_database_path, utc_now_iso, DEFAULT_SEED_ACCOUNTS
from app.schemas.auth import DoctorProfile
from app.schemas.patient import PatientCreate
from app.schemas.prediction import PredictionResponse
from app.schemas.analysis import AnalysisValidationRequest
from fastapi import HTTPException

from app.services.patient_service import register_patient
from app.services.analysis_service import (
    save_analysis,
    validate_analysis,
    get_analysis_by_id
)
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

@pytest.mark.parametrize("validated_grade", [2, 3, 0])
def test_medical_validation(saved_analysis, validated_grade):

    doctor, analysis = saved_analysis

    assert analysis.validated_grade is None
    assert analysis.validated_at is None

    data = AnalysisValidationRequest(
        validated_grade=validated_grade,
        notes="Result reviewed during testing"
    )

    result = validate_analysis(
        analysis_id=analysis.id,
        data=data,
        current_doctor=doctor
    )

    assert result.validated_grade == validated_grade
    assert result.validated_at is not None

    assert result.predicted_grade == 2
    assert result.confidence == analysis.confidence

    persisted = get_analysis_by_id(
        analysis.id,
        doctor
    )

    assert persisted.validated_grade == validated_grade
    assert persisted.validated_at == result.validated_at
    assert persisted.predicted_grade == analysis.predicted_grade
    assert persisted.notes == "Result reviewed during testing"

@pytest.fixture
def saved_analysis(isolated_test_db):

    assert get_database_path().resolve() == isolated_test_db.resolve()

    with db_session() as conn:

        row = conn.execute(
            """
            SELECT id, email, full_name, specialty,
                   role, is_active
            FROM doctors
            WHERE role = 'doctor'
            AND is_active = 1
            ORDER BY id
            LIMIT 1
            """
        ).fetchone()

    assert row is not None

    doctor = DoctorProfile(**dict(row))

    patient, created = register_patient(
        data=PatientCreate(
            cin="VALIDATIONTEST001",
            full_name="Validation Test Patient"
        ),
        current_doctor=doctor
    )

    prediction = PredictionResponse(
        grade=2,
        confidence=0.95
    )

    analysis = save_analysis(
        patient_id=patient.id,
        prediction=prediction,
        current_doctor=doctor
    )

    return doctor, analysis    

@pytest.fixture
def other_doctor(isolated_test_db):

    assert get_database_path().resolve() == isolated_test_db.resolve()

    with db_session() as conn:

        cursor = conn.execute(
            """
            INSERT INTO doctors (
                email,
                full_name,
                specialty,
                role,
                password_hash,
                is_active,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "validation-other@example.test",
                "Second Test Doctor",
                "Ophthalmology",
                "doctor",
                "unused-test-only",
                1,
                utc_now_iso()
            )
        )

        doctor_id = cursor.lastrowid

    return DoctorProfile(
        id=doctor_id,
        email="validation-other@example.test",
        full_name="Second Test Doctor",
        specialty="Ophthalmology",
        role="doctor",
        is_active=True
    )

def test_other_doctor_cannot_validate(
    saved_analysis,
    other_doctor
):

    owner, analysis = saved_analysis

    data = AnalysisValidationRequest(
        validated_grade=4
    )

    with pytest.raises(HTTPException) as exc_info:

        validate_analysis(
            analysis_id=analysis.id,
            data=data,
            current_doctor=other_doctor
        )

    assert exc_info.value.status_code == 404

    persisted = get_analysis_by_id(
        analysis.id,
        owner
    )

    assert persisted.validated_grade is None
    assert persisted.validated_at is None

@pytest.mark.parametrize(
    "profile_changes",
    [
        {"role": "admin"},
        {"is_active": False}
    ]
)
def test_forbidden_profile(
    saved_analysis,
    profile_changes
):

    doctor, analysis = saved_analysis

    forbidden_doctor = doctor.model_copy(
        update=profile_changes
    )

    data = AnalysisValidationRequest(
        validated_grade=3
    )

    with pytest.raises(HTTPException) as exc_info:

        validate_analysis(
            analysis_id=analysis.id,
            data=data,
            current_doctor=forbidden_doctor
        )

    assert exc_info.value.status_code == 403

    persisted = get_analysis_by_id(
        analysis.id,
        doctor
    )

    assert persisted.validated_grade is None

def test_nonexistent_analysis(saved_analysis):

    doctor, analysis = saved_analysis

    with db_session() as conn:

        missing_id = conn.execute(
            """
            SELECT COALESCE(MAX(id), 0) + 1
            FROM analyses
            """
        ).fetchone()[0]

    data = AnalysisValidationRequest(
        validated_grade=3
    )

    with pytest.raises(HTTPException) as exc_info:

        validate_analysis(
            analysis_id=missing_id,
            data=data,
            current_doctor=doctor
        )

    assert exc_info.value.status_code == 404

def test_analysis_with_prescription_cannot_be_modified(
    saved_analysis
):

    doctor, analysis = saved_analysis

    original = validate_analysis(
        analysis_id=analysis.id,
        data=AnalysisValidationRequest(validated_grade=2),
        current_doctor=doctor
    )

    now = utc_now_iso()

    with db_session() as conn:

        conn.execute(
            """
            INSERT INTO prescriptions (
                reference,
                patient_id,
                doctor_id,
                analysis_id,
                status,
                created_at,
                updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "ORD-TEST-001",
                analysis.patient_id,
                doctor.id,
                analysis.id,
                "active",
                now,
                now
            )
        )

    with pytest.raises(HTTPException) as exc_info:

        validate_analysis(
            analysis_id=analysis.id,
            data=AnalysisValidationRequest(validated_grade=3),
            current_doctor=doctor
        )

    assert exc_info.value.status_code == 409

    persisted = get_analysis_by_id(
        analysis.id,
        doctor
    )

    assert persisted.validated_grade == 2
    assert persisted.validated_at == original.validated_at

@pytest.fixture
def doctor_auth_headers(isolated_test_db):

    assert get_database_path().resolve() == isolated_test_db.resolve()

    doctor = next(
        account for account in DEFAULT_SEED_ACCOUNTS
        if account[3] == "doctor"
    )

    email, _, _, _, password = doctor

    response = client.post(
        "/auth/login",
        json={
            "email": email,
            "password": password
        }
    )

    assert response.status_code == 200

    token = response.json()["access_token"]

    return {"Authorization": f"Bearer {token}"}

@pytest.fixture
def api_analysis(doctor_auth_headers, isolated_test_db):

    assert get_database_path().resolve() == isolated_test_db.resolve()

    response = client.get(
        "/auth/me",
        headers=doctor_auth_headers
    )

    assert response.status_code == 200

    doctor = DoctorProfile(**response.json())

    assert doctor.role == "doctor"

    patient, created = register_patient(
        data=PatientCreate(
            cin="VALIDATIONAPI001",
            full_name="API Validation Test Patient"
        ),
        current_doctor=doctor
    )

    analysis = save_analysis(
        patient_id=patient.id,
        prediction=PredictionResponse(
            grade=2,
            confidence=0.95
        ),
        current_doctor=doctor
    )

    return doctor, analysis

def test_validation_api_success(
    api_analysis,
    doctor_auth_headers
):

    doctor, analysis = api_analysis

    response = client.patch(
        f"/analyses/{analysis.id}/validation",
        headers=doctor_auth_headers,
        json={
            "validated_grade": 3,
            "notes": "Result medically reviewed"
        }
    )

    assert response.status_code == 200

    data = response.json()

    assert data["id"] == analysis.id
    assert data["predicted_grade"] == 2
    assert data["validated_grade"] == 3
    assert data["validated_at"] is not None

    history_response = client.get(
        f"/analyses/{analysis.id}",
        headers=doctor_auth_headers
    )

    assert history_response.status_code == 200

    persisted = history_response.json()

    assert persisted["validated_grade"] == 3
    assert persisted["predicted_grade"] == 2
    assert persisted["notes"] == "Result medically reviewed"

@pytest.mark.parametrize(
    "payload",
    [
        {"validated_grade": 5},
        {"validated_grade": "3"},
        {"validated_grade": True},
        {"validated_grade": 2, "doctor_id": 15}
    ]
)
def test_validation_api_invalid_payload(
    api_analysis,
    doctor_auth_headers,
    payload
):

    doctor, analysis = api_analysis

    response = client.patch(
        f"/analyses/{analysis.id}/validation",
        headers=doctor_auth_headers,
        json=payload
    )

    assert response.status_code == 422

    persisted = get_analysis_by_id(
        analysis.id,
        doctor
    )

    assert persisted.validated_grade is None

def test_validation_api_requires_authentication(api_analysis):

    doctor, analysis = api_analysis

    response = TestClient(app).patch(
        f"/analyses/{analysis.id}/validation",
        json={"validated_grade": 3}
    )

    assert response.status_code == 401

    persisted = get_analysis_by_id(
        analysis.id,
        doctor
    )

    assert persisted.validated_grade is None

def test_validation_api_other_doctor(
    api_analysis,
    doctor_auth_headers,
    other_doctor
):

    patient, created = register_patient(
        data=PatientCreate(
            cin="OTHERVALIDATION001",
            full_name="Other Doctor Patient"
        ),
        current_doctor=other_doctor
    )

    other_analysis = save_analysis(
        patient_id=patient.id,
        prediction=PredictionResponse(
            grade=2,
            confidence=0.95
        ),
        current_doctor=other_doctor
    )

    response = client.patch(
        f"/analyses/{other_analysis.id}/validation",
        headers=doctor_auth_headers,
        json={"validated_grade": 4}
    )

    assert response.status_code == 404

    persisted = get_analysis_by_id(
        other_analysis.id,
        other_doctor
    )

    assert persisted.validated_grade is None

def test_validation_api_notes_behavior(
    api_analysis,
    doctor_auth_headers
):

    doctor, analysis = api_analysis

    url = f"/analyses/{analysis.id}/validation"

    # First validation: store medical notes
    response = client.patch(
        url,
        headers=doctor_auth_headers,
        json={
            "validated_grade": 2,
            "notes": "Initial medical observations"
        }
    )

    assert response.status_code == 200
    assert response.json()["notes"] == "Initial medical observations"

    # Second validation: omit notes
    response = client.patch(
        url,
        headers=doctor_auth_headers,
        json={"validated_grade": 3}
    )

    assert response.status_code == 200
    assert response.json()["notes"] == "Initial medical observations"

    # Third validation: explicitly clear notes
    response = client.patch(
        url,
        headers=doctor_auth_headers,
        json={
            "validated_grade": 3,
            "notes": None
        }
    )

    assert response.status_code == 200

    persisted = get_analysis_by_id(
        analysis.id,
        doctor
    )

    assert persisted.notes is None
    assert persisted.validated_grade == 3
    assert persisted.predicted_grade == 2

def test_validation_api_admin_rejected(
    api_analysis,
    auth_headers
):

    doctor, analysis = api_analysis

    response = client.patch(
        f"/analyses/{analysis.id}/validation",
        headers=auth_headers,
        json={"validated_grade": 4}
    )

    assert response.status_code == 403

    persisted = get_analysis_by_id(
        analysis.id,
        doctor
    )

    assert persisted.validated_grade is None
    assert persisted.validated_at is None

@pytest.mark.parametrize(
    "origin",
    [
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ]
)
def test_validation_cors_preflight(origin):

    response = client.options(
        "/analyses/42/validation",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "PATCH",
            "Access-Control-Request-Headers": "authorization,content-type"
        }
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == origin
    assert "PATCH" in response.headers["access-control-allow-methods"]

def test_validation_cors_untrusted_origin():

    response = client.options(
        "/analyses/42/validation",
        headers={
            "Origin": "https://untrusted.example",
            "Access-Control-Request-Method": "PATCH"
        }
    )

    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers
