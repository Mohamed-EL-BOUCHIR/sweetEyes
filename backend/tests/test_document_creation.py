import pytest
import sqlite3
import json

from io import BytesIO
from pypdf import PdfReader

from app.schemas.document import DocumentSnapshot
from app.services.pdf_service import render_document_pdf

from fastapi import HTTPException

from fastapi.testclient import TestClient

from app.main import app
from app.db.database import DEFAULT_SEED_ACCOUNTS

from app.schemas.document import (
    DocumentCreate,
    DocumentSnapshot
)

from app.services.document_service import (
    _build_document_snapshot
)

from app.db.database import (
    db_session,
    get_database_path,
    utc_now_iso
)

from app.schemas.auth import DoctorProfile
from app.schemas.patient import PatientCreate
from app.schemas.prediction import PredictionResponse
from app.schemas.analysis import AnalysisValidationRequest

from app.services.patient_service import register_patient

from app.services.analysis_service import (
    save_analysis,
    validate_analysis
)

from app.services.document_service import create_document
from app.services.document_service import get_document_by_id

from app.services.document_service import (
    _get_validated_analysis
)
client = TestClient(app)

@pytest.fixture
def document_analysis(isolated_test_db):

    assert (
        get_database_path().resolve()
        == isolated_test_db.resolve()
    )

    with db_session() as conn:

        row = conn.execute(
            """
            SELECT
                id,
                email,
                full_name,
                specialty,
                role,
                is_active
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
            cin="DOCUMENTTEST001",
            full_name="Document Test Patient"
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

def test_document_requires_validated_analysis(
    document_analysis
):

    doctor, analysis = document_analysis

    with pytest.raises(HTTPException) as exc_info:

        with db_session() as conn:

            _get_validated_analysis(
                conn,
                analysis.id,
                doctor
            )

    assert exc_info.value.status_code == 409

@pytest.mark.parametrize("validated_grade", [3, 0])
def test_document_accepts_validated_analysis(
    document_analysis,
    validated_grade
):

    doctor, analysis = document_analysis

    validate_analysis(
        analysis_id=analysis.id,
        data=AnalysisValidationRequest(
            validated_grade=validated_grade
        ),
        current_doctor=doctor
    )

    with db_session() as conn:

        result = _get_validated_analysis(
            conn,
            analysis.id,
            doctor
        )

    assert result["analysis_id"] == analysis.id
    assert result["patient_id"] == analysis.patient_id
    assert result["doctor_id"] == doctor.id

    assert result["predicted_grade"] == 2
    assert result["validated_grade"] == validated_grade
    assert result["validated_at"] is not None

    assert result["patient_cin"] == "DOCUMENTTEST001"
    assert result["patient_name"] == "Document Test Patient"

    assert result["doctor_name"] == doctor.full_name

def test_document_rejects_unauthorized_analysis(
    document_analysis
):

    doctor, analysis = document_analysis

    validate_analysis(
        analysis_id=analysis.id,
        data=AnalysisValidationRequest(
            validated_grade=3
        ),
        current_doctor=doctor
    )

    unrelated_doctor = doctor.model_copy(
        update={"id": doctor.id + 1000000}
    )

    with pytest.raises(HTTPException) as exc_info:

        with db_session() as conn:

            _get_validated_analysis(
                conn,
                analysis.id,
                unrelated_doctor
            )

    assert exc_info.value.status_code == 404

@pytest.mark.parametrize(
    "document_type, prefix",
    [
        ("report", "RPT"),
        ("prescription", "ORD")
    ]
)
def test_build_document_snapshot(
    document_analysis,
    document_type,
    prefix
):

    doctor, analysis = document_analysis

    validate_analysis(
        analysis_id=analysis.id,
        data=AnalysisValidationRequest(
            validated_grade=3
        ),
        current_doctor=doctor
    )

    items = (
        [{"item_name": "Example examination"}]
        if document_type == "prescription"
        else []
    )

    data = DocumentCreate(
        analysis_id=analysis.id,
        document_type=document_type,
        diagnosis_note="Test medical observations",
        items=items
    )

    with db_session() as conn:

        trusted_analysis = _get_validated_analysis(
            conn,
            analysis.id,
            doctor
        )

        snapshot = _build_document_snapshot(
            trusted_analysis,
            data
        )

    assert snapshot.document_type == document_type
    assert snapshot.reference.startswith(f"{prefix}-")

    assert snapshot.patient.id == analysis.patient_id
    assert snapshot.doctor.id == doctor.id

    assert snapshot.analysis.predicted_grade == 2
    assert snapshot.analysis.validated_grade == 3

    assert snapshot.diagnosis_note == "Test medical observations"

    assert len(snapshot.items) == len(items)

    restored = DocumentSnapshot.model_validate_json(
        snapshot.model_dump_json()
    )

    assert restored == snapshot

@pytest.mark.parametrize(
    "document_type, item_count",
    [
        ("report", 0),
        ("prescription", 2)
    ]
)
def test_create_document(
    document_analysis,
    document_type,
    item_count
):

    doctor, analysis = document_analysis

    validate_analysis(
        analysis_id=analysis.id,
        data=AnalysisValidationRequest(
            validated_grade=0
        ),
        current_doctor=doctor
    )

    items = [
        {
            "item_name": f"Example item {i + 1}",
            "instructions": "Test instructions"
        }
        for i in range(item_count)
    ]

    data = DocumentCreate(
        analysis_id=analysis.id,
        document_type=document_type,
        diagnosis_note="Test observations",
        items=items
    )

    result = create_document(
        data,
        doctor
    )

    assert result.status == "active"

    assert result.snapshot.document_type == document_type
    assert result.snapshot.analysis.validated_grade == 0

    with db_session() as conn:

        stored = conn.execute(
            """
            SELECT *
            FROM prescriptions
            WHERE id = ?
            """,
            (result.id,)
        ).fetchone()

        stored_items = conn.execute(
            """
            SELECT *
            FROM prescription_items
            WHERE prescription_id = ?
            ORDER BY id
            """,
            (result.id,)
        ).fetchall()

    assert stored is not None

    assert stored["reference"] == result.snapshot.reference
    assert stored["patient_id"] == analysis.patient_id
    assert stored["doctor_id"] == doctor.id
    assert stored["analysis_id"] == analysis.id
    assert stored["document_type"] == document_type

    assert len(stored_items) == item_count

    restored = DocumentSnapshot.model_validate_json(
        stored["snapshot_json"]
    )

    assert restored == result.snapshot

    assert [
        item["item_name"]
        for item in stored_items
    ] == [
        item.item_name
        for item in result.snapshot.items
    ]

def test_document_creation_rollback(document_analysis):

    doctor, analysis = document_analysis

    validate_analysis(
        analysis_id=analysis.id,
        data=AnalysisValidationRequest(
            validated_grade=3
        ),
        current_doctor=doctor
    )

    with db_session() as conn:

        conn.execute(
            """
            CREATE TRIGGER force_item_failure
            BEFORE INSERT ON prescription_items

            WHEN NEW.item_name = 'FAIL-TEST'

            BEGIN
                SELECT RAISE(
                    ABORT,
                    'Forced test failure'
                );
            END
            """
        )

    data = DocumentCreate(
        analysis_id=analysis.id,
        document_type="prescription",
        items=[
            {"item_name": "Valid test item"},
            {"item_name": "FAIL-TEST"}
        ]
    )

    with pytest.raises(sqlite3.IntegrityError):

        create_document(
            data,
            doctor
        )

    with db_session() as conn:

        document_count = conn.execute(
            """
            SELECT COUNT(*)
            FROM prescriptions
            WHERE analysis_id = ?
            """,
            (analysis.id,)
        ).fetchone()[0]

        item_count = conn.execute(
            """
            SELECT COUNT(*)
            FROM prescription_items
            WHERE item_name IN (?, ?)
            """,
            (
                "Valid test item",
                "FAIL-TEST"
            )
        ).fetchone()[0]

    assert document_count == 0
    assert item_count == 0

@pytest.fixture
def issued_document(document_analysis):

    doctor, analysis = document_analysis

    validate_analysis(
        analysis_id=analysis.id,
        data=AnalysisValidationRequest(
            validated_grade=3
        ),
        current_doctor=doctor
    )

    document = create_document(
        data=DocumentCreate(
            analysis_id=analysis.id,
            document_type="prescription",
            items=[
                {
                    "item_name": "Example examination",
                    "instructions": "Test instructions"
                }
            ]
        ),
        current_doctor=doctor
    )

    return doctor, analysis, document

def test_get_document(issued_document):

    doctor, analysis, original = issued_document

    retrieved = get_document_by_id(
        original.id,
        doctor
    )

    assert retrieved == original

def test_document_snapshot_preserved(
    issued_document
):

    doctor, analysis, original = issued_document

    with db_session() as conn:

        conn.execute(
            """
            UPDATE patients
            SET full_name = ?
            WHERE id = ?
            """,
            (
                "Modified Patient Name",
                analysis.patient_id
            )
        )

        conn.execute(
            """
            UPDATE doctors
            SET full_name = ?
            WHERE id = ?
            """,
            (
                "Modified Doctor Name",
                doctor.id
            )
        )

    retrieved = get_document_by_id(
        original.id,
        doctor
    )

    assert retrieved.snapshot == original.snapshot

    assert (
        retrieved.snapshot.patient.full_name
        == "Document Test Patient"
    )

    assert (
        retrieved.snapshot.doctor.full_name
        == doctor.full_name
    )

def test_document_retrieval_unauthorized(
    issued_document
):

    doctor, analysis, original = issued_document

    unrelated_doctor = doctor.model_copy(
        update={"id": doctor.id + 1000000}
    )

    with pytest.raises(HTTPException) as exc_info:

        get_document_by_id(
            original.id,
            unrelated_doctor
        )

    assert exc_info.value.status_code == 404

def test_legacy_document_without_snapshot(
    issued_document
):

    doctor, analysis, original = issued_document

    now = original.snapshot.issued_at.isoformat()

    with db_session() as conn:

        cursor = conn.execute(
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
                "LEGACY-TEST-001",
                analysis.patient_id,
                doctor.id,
                analysis.id,
                "active",
                now,
                now
            )
        )

        legacy_id = cursor.lastrowid

    with pytest.raises(HTTPException) as exc_info:

        get_document_by_id(
            legacy_id,
            doctor
        )

    assert exc_info.value.status_code == 409

def test_corrupted_document_snapshot(
    issued_document
):

    doctor, analysis, original = issued_document

    with db_session() as conn:

        conn.execute(
            """
            UPDATE prescriptions
            SET snapshot_json = ?
            WHERE id = ?
            """,
            ("invalid JSON", original.id)
        )

    with pytest.raises(HTTPException) as exc_info:

        get_document_by_id(
            original.id,
            doctor
        )

    assert exc_info.value.status_code == 500

@pytest.fixture
def doctor_auth_headers(isolated_test_db):

    assert (
        get_database_path().resolve()
        == isolated_test_db.resolve()
    )

    account = next(
        account
        for account in DEFAULT_SEED_ACCOUNTS
        if account[3] == "doctor"
    )

    email, _, _, _, password = account

    response = client.post(
        "/auth/login",
        json={
            "email": email,
            "password": password
        }
    )

    assert response.status_code == 200

    return {
        "Authorization":
            f"Bearer {response.json()['access_token']}"
    }

@pytest.fixture
def api_document_analysis(doctor_auth_headers):

    response = client.get(
        "/auth/me",
        headers=doctor_auth_headers
    )

    assert response.status_code == 200

    doctor = DoctorProfile(**response.json())

    assert doctor.role == "doctor"

    patient, created = register_patient(
        data=PatientCreate(
            cin="DOCUMENTAPI001",
            full_name="Document API Test Patient"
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

@pytest.mark.parametrize(
    "document_type",
    ["report", "prescription"]
)
def test_document_api_success(
    api_document_analysis,
    doctor_auth_headers,
    document_type
):

    doctor, analysis = api_document_analysis

    validation = client.patch(
        f"/analyses/{analysis.id}/validation",
        headers=doctor_auth_headers,
        json={"validated_grade": 0}
    )

    assert validation.status_code == 200

    items = (
        [{"item_name": "Example examination"}]
        if document_type == "prescription"
        else []
    )

    response = client.post(
        "/documents",
        headers=doctor_auth_headers,
        json={
            "analysis_id": analysis.id,
            "document_type": document_type,
            "diagnosis_note": "Test observations",
            "items": items
        }
    )

    assert response.status_code == 201

    document = response.json()

    assert document["status"] == "active"

    snapshot = document["snapshot"]

    assert snapshot["document_type"] == document_type

    assert snapshot["doctor"]["id"] == doctor.id
    assert snapshot["patient"]["id"] == analysis.patient_id

    assert snapshot["analysis"]["predicted_grade"] == 2
    assert snapshot["analysis"]["validated_grade"] == 0

    assert len(snapshot["items"]) == len(items)

    retrieved = client.get(
        f"/documents/{document['id']}",
        headers=doctor_auth_headers
    )

    assert retrieved.status_code == 200
    assert retrieved.json() == document

def count_documents(analysis_id):

    with db_session() as conn:

        return conn.execute(
            """
            SELECT COUNT(*)
            FROM prescriptions
            WHERE analysis_id = ?
            """,
            (analysis_id,)
        ).fetchone()[0]

def test_document_api_pending_analysis(
    api_document_analysis,
    doctor_auth_headers
):

    doctor, analysis = api_document_analysis

    response = client.post(
        "/documents",
        headers=doctor_auth_headers,
        json={
            "analysis_id": analysis.id,
            "document_type": "report"
        }
    )

    assert response.status_code == 409

    assert count_documents(analysis.id) == 0

@pytest.mark.parametrize(
    "payload",
    [
        {
            "document_type": "prescription",
            "items": []
        },
        {
            "document_type": "report",
            "validated_grade": 4
        }
    ]
)
def test_document_api_invalid_payload(
    api_document_analysis,
    doctor_auth_headers,
    payload
):

    doctor, analysis = api_document_analysis

    response = client.post(
        "/documents",
        headers=doctor_auth_headers,
        json={
            "analysis_id": analysis.id,
            **payload
        }
    )

    assert response.status_code == 422

    assert count_documents(analysis.id) == 0

def test_document_api_requires_authentication(
    api_document_analysis
):

    doctor, analysis = api_document_analysis

    response = TestClient(app).post(
        "/documents",
        json={
            "analysis_id": analysis.id,
            "document_type": "report"
        }
    )

    assert response.status_code == 401

    assert count_documents(analysis.id) == 0

@pytest.fixture
def api_issued_document(
    api_document_analysis,
    doctor_auth_headers
):
    _, analysis = api_document_analysis

    validation = client.patch(
        f"/analyses/{analysis.id}/validation",
        json={"validated_grade": 3},
        headers=doctor_auth_headers
    )

    assert validation.status_code == 200

    response = client.post(
        "/documents",
        json={
            "analysis_id": analysis.id,
            "document_type": "report"
        },
        headers=doctor_auth_headers
    )

    assert response.status_code == 201

    return response.json()

def test_document_api_get_requires_authentication(
    api_issued_document
):
    anonymous_client = TestClient(app)

    response = anonymous_client.get(
        f"/documents/{api_issued_document['id']}"
    )

    assert response.status_code == 401

def test_document_api_admin_forbidden(
    api_document_analysis,
    api_issued_document,
    auth_headers
):
    _, analysis = api_document_analysis

    creation_response = client.post(
        "/documents",
        json={
            "analysis_id": analysis.id,
            "document_type": "report"
        },
        headers=auth_headers
    )

    assert creation_response.status_code == 403

    retrieval_response = client.get(
        f"/documents/{api_issued_document['id']}",
        headers=auth_headers
    )

    assert retrieval_response.status_code == 403

    assert count_documents(analysis.id) == 1

def test_document_api_cross_doctor_access(
    doctor_auth_headers,
    api_document_analysis
):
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
                "other-document-doctor@example.test",
                "Other Test Doctor",
                "Ophthalmology",
                "doctor",
                "unused-test-only",
                1,
                utc_now_iso()
            )
        )

        other_doctor_id = cursor.lastrowid

    other_doctor = DoctorProfile(
        id=other_doctor_id,
        email="other-document-doctor@example.test",
        full_name="Other Test Doctor",
        specialty="Ophthalmology",
        role="doctor",
        is_active=True
    )

    patient, _ = register_patient(
        data=PatientCreate(
            cin="OTHERDOC001",
            full_name="Other Test Patient"
        ),
        current_doctor=other_doctor
    )

    analysis = save_analysis(
        patient_id=patient.id,
        prediction=PredictionResponse(
            grade=2,
            confidence=0.95
        ),
        current_doctor=other_doctor
    )

    validate_analysis(
        analysis_id=analysis.id,
        data=AnalysisValidationRequest(
            validated_grade=3
        ),
        current_doctor=other_doctor
    )

    document = create_document(
        data=DocumentCreate(
            analysis_id=analysis.id,
            document_type="report"
        ),
        current_doctor=other_doctor
    )

    creation_response = client.post(
        "/documents",
        json={
            "analysis_id": analysis.id,
            "document_type": "report"
        },
        headers=doctor_auth_headers
    )

    assert creation_response.status_code == 404

    retrieval_response = client.get(
        f"/documents/{document.id}",
        headers=doctor_auth_headers
    )

    assert retrieval_response.status_code == 404

    preview_response = client.post(
        "/documents/preview",
        json={
            "analysis_id": analysis.id,
            "document_type": "report"
        },
        headers=doctor_auth_headers
    )

    assert preview_response.status_code == 404

    pdf_response = client.get(
        f"/documents/{document.id}/pdf",
        headers=doctor_auth_headers
    )

    assert pdf_response.status_code == 404

    assert count_documents(analysis.id) == 1

def test_document_api_nonexistent_document(
    doctor_auth_headers
):
    response = client.get(
        "/documents/999999",
        headers=doctor_auth_headers
    )

    assert response.status_code == 404

def test_documents_in_analysis_history(
    api_document_analysis,
    api_issued_document,
    doctor_auth_headers
):
    _, analysis = api_document_analysis

    # A report already exists through the fixture.

    prescription_response = client.post(
        "/documents",
        json={
            "analysis_id": analysis.id,
            "document_type": "prescription",
            "items": [
                {
                    "item_name": "Example examination"
                }
            ]
        },
        headers=doctor_auth_headers
    )

    assert prescription_response.status_code == 201

    prescription = prescription_response.json()

    response = client.get(
        f"/analyses/{analysis.id}",
        headers=doctor_auth_headers
    )

    assert response.status_code == 200

    summaries = response.json()["prescriptions"]

    assert len(summaries) == 2

    documents_by_id = {
        item["id"]: item for item in summaries
    }

    report_summary = documents_by_id[
        api_issued_document["id"]
    ]

    prescription_summary = documents_by_id[
        prescription["id"]
    ]

    assert report_summary["document_type"] == "report"

    assert prescription_summary["document_type"] == (
        "prescription"
    )

    assert report_summary["has_snapshot"] is True
    assert prescription_summary["has_snapshot"] is True

    assert report_summary["reference"] == (
        api_issued_document["snapshot"]["reference"]
    )

    assert prescription_summary["reference"] == (
        prescription["snapshot"]["reference"]
    )

    assert "snapshot" not in report_summary
    assert "snapshot" not in prescription_summary

def extract_pdf_text(pdf_bytes):

    reader = PdfReader(BytesIO(pdf_bytes))

    return "\n".join(
        page.extract_text() or ""
        for page in reader.pages
    )

@pytest.mark.parametrize(
    "document_type",
    ["report", "prescription"]
)
def test_pdf_document_workflow(
    document_type,
    api_document_analysis,
    doctor_auth_headers
):
    _, analysis = api_document_analysis

    validation = client.patch(
        f"/analyses/{analysis.id}/validation",
        json={"validated_grade": 3},
        headers=doctor_auth_headers
    )

    assert validation.status_code == 200

    payload = {
        "analysis_id": analysis.id,
        "document_type": document_type,
        "diagnosis_note": "<b>Observation fictive</b>",
        "recommendations": "Recommandation de test."
    }

    if document_type == "prescription":

        payload["items"] = [
            {
                "item_name": "Examen fictif",
                "instructions": "Instruction de test"
            }
        ]

    preview = client.post(
        "/documents/preview",
        json=payload,
        headers=doctor_auth_headers
    )

    assert preview.status_code == 200
    assert preview.headers["content-type"] == "application/pdf"

    assert "inline" in preview.headers["content-disposition"]
    assert preview.headers["cache-control"] == "no-store"

    preview_text = extract_pdf_text(preview.content)

    assert "BROUILLON" in preview_text
    assert "NON ÉMIS" in preview_text
    assert "Réf :" not in preview_text
    assert "Émission :" not in preview_text

    assert "<b>Observation fictive</b>" in preview_text

    # Preview must not persist a document.

    assert count_documents(analysis.id) == 0

    issued = client.post(
        "/documents",
        json=payload,
        headers=doctor_auth_headers
    )

    assert issued.status_code == 201

    document = issued.json()

    assert count_documents(analysis.id) == 1

    download = client.get(
        f"/documents/{document['id']}/pdf",
        headers=doctor_auth_headers
    )

    assert download.status_code == 200
    assert download.headers["content-type"] == "application/pdf"

    assert "attachment" in download.headers["content-disposition"]
    assert download.headers["cache-control"] == "no-store"

    text = extract_pdf_text(download.content)

    assert "BROUILLON" not in text

    # Remove whitespace in case the reference wraps.

    compact_text = "".join(text.split())

    assert document["snapshot"]["reference"] in compact_text

    assert "Stade validé : 3" in text

    if document_type == "report":

        assert "RAPPORT MÉDICAL" in text
        assert "Stade prédit : 2" in text

    else:

        assert "ORDONNANCE" in text
        assert "Examen fictif" in text

    assert count_documents(analysis.id) == 1

def test_pdf_pending_preview(
    api_document_analysis,
    doctor_auth_headers
):
    _, analysis = api_document_analysis

    response = client.post(
        "/documents/preview",
        json={
            "analysis_id": analysis.id,
            "document_type": "report"
        },
        headers=doctor_auth_headers
    )

    assert response.status_code == 409

    assert count_documents(analysis.id) == 0

def test_pdf_authentication_and_role(
    api_issued_document,
    api_document_analysis,
    auth_headers
):
    _, analysis = api_document_analysis

    document_id = api_issued_document["id"]

    payload = {
        "analysis_id": analysis.id,
        "document_type": "report"
    }

    anonymous = TestClient(app)

    assert anonymous.post(
        "/documents/preview",
        json=payload
    ).status_code == 401

    assert anonymous.get(
        f"/documents/{document_id}/pdf"
    ).status_code == 401

    assert client.post(
        "/documents/preview",
        json=payload,
        headers=auth_headers
    ).status_code == 403

    assert client.get(
        f"/documents/{document_id}/pdf",
        headers=auth_headers
    ).status_code == 403

    assert count_documents(analysis.id) == 1

@pytest.mark.parametrize(
    "condition",
    ["cancelled", "legacy"]
)
def test_pdf_unavailable_document(
    condition,
    api_issued_document,
    doctor_auth_headers
):
    document_id = api_issued_document["id"]

    with db_session() as conn:

        if condition == "cancelled":

            conn.execute(
                """
                UPDATE prescriptions
                SET status = 'cancelled'
                WHERE id = ?
                """,
                (document_id,)
            )

        else:

            conn.execute(
                """
                UPDATE prescriptions
                SET snapshot_json = NULL
                WHERE id = ?
                """,
                (document_id,)
            )

    response = client.get(
        f"/documents/{document_id}/pdf",
        headers=doctor_auth_headers
    )

    assert response.status_code == 409

    missing = client.get(
        "/documents/999999/pdf",
        headers=doctor_auth_headers
    )

    assert missing.status_code == 404

def test_pdf_missing_scores_and_grade_zero(
    api_issued_document
):
    data = api_issued_document["snapshot"]

    data["analysis"]["scores"] = None
    data["analysis"]["validated_grade"] = 0

    snapshot = DocumentSnapshot.model_validate(data)

    pdf_bytes = render_document_pdf(snapshot)

    text = extract_pdf_text(pdf_bytes)

    assert "Scores détaillés indisponibles." in text

    assert "Stade retenu par le médecin : 0" in text

def test_pdf_multipage_preview(
    api_document_analysis,
    doctor_auth_headers
):
    _, analysis = api_document_analysis

    validation = client.patch(
        f"/analyses/{analysis.id}/validation",
        json={"validated_grade": 3},
        headers=doctor_auth_headers
    )

    assert validation.status_code == 200

    items = [
        {
            "item_name": f"DEMO-ITEM-{index:02d}",

            "instructions": (
                "Instruction fictive pour tester le retour "
                "à la ligne et la pagination. " * 8
            )
        }

        for index in range(50)
    ]

    response = client.post(
        "/documents/preview",
        json={
            "analysis_id": analysis.id,
            "document_type": "prescription",
            "items": items
        },
        headers=doctor_auth_headers
    )

    assert response.status_code == 200

    reader = PdfReader(BytesIO(response.content))

    assert len(reader.pages) > 1

    text = extract_pdf_text(response.content)

    for index in range(50):

        assert f"DEMO-ITEM-{index:02d}" in text

    for index, page in enumerate(reader.pages, start=1):

        page_text = page.extract_text() or ""

        assert "BROUILLON - NON ÉMIS" in page_text
        assert f"Page {index}" in page_text

    assert count_documents(analysis.id) == 0

def test_pdf_issued_snapshot_unchanged(
    api_issued_document,
    doctor_auth_headers
):
    document_id = api_issued_document["id"]

    snapshot = api_issued_document["snapshot"]

    first_response = client.get(
        f"/documents/{document_id}/pdf",
        headers=doctor_auth_headers
    )

    assert first_response.status_code == 200

    first_text = extract_pdf_text(first_response.content)

    with db_session() as conn:

        conn.execute(
            """
            UPDATE patients
            SET full_name = ?
            WHERE id = ?
            """,
            (
                "Modified Patient Name",
                snapshot["patient"]["id"]
            )
        )

        conn.execute(
            """
            UPDATE doctors
            SET full_name = ?
            WHERE id = ?
            """,
            (
                "Modified Doctor Name",
                snapshot["doctor"]["id"]
            )
        )

    second_response = client.get(
        f"/documents/{document_id}/pdf",
        headers=doctor_auth_headers
    )

    assert second_response.status_code == 200

    second_text = extract_pdf_text(
        second_response.content
    )

    assert first_text == second_text

    assert "Modified Patient Name" not in second_text
    assert "Modified Doctor Name" not in second_text

def test_legacy_scores_compatibility(
    api_document_analysis,
    doctor_auth_headers
):
    _, analysis = api_document_analysis

    legacy_scores = {
        "4": 0.01,
        "2": 0.95,
        "0": 0.01,
        "3": 0.02,
        "1": 0.01
    }

    expected = [0.01, 0.01, 0.95, 0.02, 0.01]

    with db_session() as conn:

        conn.execute(
            """
            UPDATE analyses
            SET scores_json = ?
            WHERE id = ?
            """,
            (
                json.dumps(legacy_scores),
                analysis.id
            )
        )

    details = client.get(
        f"/analyses/{analysis.id}",
        headers=doctor_auth_headers
    )

    assert details.status_code == 200
    assert details.json()["scores"] == expected

    validation = client.patch(
        f"/analyses/{analysis.id}/validation",
        json={"validated_grade": 3},
        headers=doctor_auth_headers
    )

    assert validation.status_code == 200

    document = client.post(
        "/documents",
        json={
            "analysis_id": analysis.id,
            "document_type": "report"
        },
        headers=doctor_auth_headers
    )

    assert document.status_code == 201

    assert (
        document.json()["snapshot"]["analysis"]["scores"]
        == expected
    )