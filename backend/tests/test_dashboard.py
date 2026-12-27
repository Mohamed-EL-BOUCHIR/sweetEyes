from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app

from app.db.database import (
    db_session,
    utc_now_iso,
    DEFAULT_SEED_ACCOUNTS
)

from app.schemas.auth import DoctorProfile
from app.schemas.patient import PatientCreate
from app.schemas.prediction import PredictionResponse

from app.services.patient_service import register_patient
from app.services.analysis_service import save_analysis


client = TestClient(app)


@pytest.fixture
def empty_dashboard_db(isolated_test_db):

    with db_session() as conn:

        databases = conn.execute(
            "PRAGMA database_list"
        ).fetchall()

        main_db = next(
            row for row in databases
            if row["name"] == "main"
        )

        # Ensure we are using the isolated test database.

        assert (
            Path(main_db["file"]).resolve()
            == isolated_test_db.resolve()
        )

        conn.execute("DELETE FROM analyses")


@pytest.fixture
def dashboard_doctor(empty_dashboard_db):

    account = next(
        account for account in DEFAULT_SEED_ACCOUNTS
        if account[3] == "doctor"
    )

    email, _, _, _, password = account

    login = client.post(
        "/auth/login",
        json={
            "email": email,
            "password": password
        }
    )

    assert login.status_code == 200

    headers = {
        "Authorization": (
            f"Bearer {login.json()['access_token']}"
        )
    }

    profile = client.get(
        "/auth/me",
        headers=headers
    )

    assert profile.status_code == 200

    doctor = DoctorProfile(**profile.json())

    assert doctor.role == "doctor"

    return doctor, headers


def create_test_patient(doctor, cin):

    patient, _ = register_patient(
        data=PatientCreate(
            cin=cin,
            full_name="Fictitious Dashboard Patient"
        ),
        current_doctor=doctor
    )

    return patient


def create_test_analysis(patient, doctor, grade):

    return save_analysis(
        patient_id=patient.id,
        prediction=PredictionResponse(
            grade=grade,
            confidence=0.95
        ),
        current_doctor=doctor
    )


def test_dashboard_requires_authentication():

    response = client.get("/dashboard/stats")

    assert response.status_code == 401


def test_dashboard_admin_forbidden(auth_headers):

    response = client.get(
        "/dashboard/stats",
        headers=auth_headers
    )

    assert response.status_code == 403


def test_dashboard_empty(dashboard_doctor):

    _, headers = dashboard_doctor

    response = client.get(
        "/dashboard/stats",
        headers=headers
    )

    assert response.status_code == 200

    data = response.json()

    assert data["total_analyses"] == 0
    assert data["validated_analyses"] == 0
    assert data["pending_analyses"] == 0

    assert data["grade_distribution"] == [
        {"grade": grade, "count": 0}
        for grade in range(5)
    ]


def test_dashboard_statistics_and_isolation(
    dashboard_doctor
):
    doctor, headers = dashboard_doctor

    patient = create_test_patient(
        doctor,
        "DASHBOARD001"
    )

    analyses = [
        create_test_analysis(patient, doctor, grade)
        for grade in [0, 2, 2, 4]
    ]

    # Validate two examinations, including grade zero.

    for analysis, grade in [
        (analyses[0], 0),
        (analyses[1], 3)
    ]:

        response = client.patch(
            f"/analyses/{analysis.id}/validation",
            json={"validated_grade": grade},
            headers=headers
        )

        assert response.status_code == 200

    # Create another doctor in the isolated database.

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
                "other-dashboard@example.test",
                "Other Test Doctor",
                "Ophthalmology",
                "doctor",
                "unused-test-only",
                1,
                utc_now_iso()
            )
        )

        other_id = cursor.lastrowid

    other_doctor = DoctorProfile(
        id=other_id,
        email="other-dashboard@example.test",
        full_name="Other Test Doctor",
        specialty="Ophthalmology",
        role="doctor",
        is_active=True
    )

    other_patient = create_test_patient(
        other_doctor,
        "DASHBOARD002"
    )

    create_test_analysis(
        other_patient,
        other_doctor,
        1
    )

    # Only the authenticated doctor's data should appear.

    response = client.get(
        "/dashboard/stats",
        headers=headers
    )

    assert response.status_code == 200

    data = response.json()

    assert data["total_analyses"] == 4
    assert data["validated_analyses"] == 2
    assert data["pending_analyses"] == 2

    assert [
        item["count"]
        for item in data["grade_distribution"]
    ] == [1, 0, 2, 0, 1]

    assert response.headers["cache-control"] == "no-store"


def test_dashboard_updates(dashboard_doctor):

    doctor, headers = dashboard_doctor

    patient = create_test_patient(
        doctor,
        "DASHBOARD003"
    )

    analysis = create_test_analysis(
        patient,
        doctor,
        3
    )

    response = client.get(
        "/dashboard/stats",
        headers=headers
    )

    assert response.status_code == 200
    assert response.json()["total_analyses"] == 1

    assert (
        response.json()["grade_distribution"][3]["count"]
        == 1
    )

    # Simulate removal only inside the isolated test DB.

    with db_session() as conn:

        conn.execute(
            "DELETE FROM analyses WHERE id = ?",
            (analysis.id,)
        )

    response = client.get(
        "/dashboard/stats",
        headers=headers
    )

    assert response.status_code == 200
    assert response.json()["total_analyses"] == 0
