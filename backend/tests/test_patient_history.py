import pytest

from fastapi.testclient import TestClient

from app.main import app
from app.db.database import (
    db_session,
    DEFAULT_SEED_ACCOUNTS,
    utc_now_iso,
)


client = TestClient(app)


@pytest.fixture
def history_data():
    doctors = [
        account for account in DEFAULT_SEED_ACCOUNTS
        if account[3] == "doctor"
    ]

    owner = doctors[0]
    other = doctors[1]

    now = utc_now_iso()

    with db_session() as conn:

        owner_id = conn.execute(
            "SELECT id FROM doctors WHERE email = ?",
            (owner[0],)
        ).fetchone()["id"]

        other_id = conn.execute(
            "SELECT id FROM doctors WHERE email = ?",
            (other[0],)
        ).fetchone()["id"]

        patients = [
            ("TEST001", "Test Patient", owner_id),
            ("TEST002", "Empty History", owner_id),
            ("TEST003", "Other Patient", other_id),
        ]

        conn.executemany(
            """
            INSERT INTO patients (
                cin, full_name, created_by_doctor_id,
                created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?)
            """,
            [
                (cin, name, doctor_id, now, now)
                for cin, name, doctor_id in patients
            ]
        )

        patient_id = conn.execute(
            "SELECT id FROM patients WHERE cin = ?",
            ("TEST001",)
        ).fetchone()["id"]

        analyses = [
            (
                patient_id, owner_id,
                "2026-10-01T10:00:00+00:00", 1, 0.90, 1
            ),
            (
                patient_id, owner_id,
                "2026-12-01T10:00:00+00:00", 2, 0.85, 2
            ),
            (
                patient_id, other_id,
                "2026-11-01T10:00:00+00:00", 3, 0.80, None
            ),
        ]

        conn.executemany(
            """
            INSERT INTO analyses (
                patient_id, doctor_id, analyzed_at,
                predicted_grade, confidence, validated_grade,
                model_version, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (*analysis, "test-model", now)
                for analysis in analyses
            ]
        )

    return owner


@pytest.fixture
def owner_headers(history_data):

    email, _, _, _, password = history_data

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


def test_patient_history_success(owner_headers):

    response = client.get(
        "/patients/TEST001/analyses",
        headers=owner_headers
    )

    assert response.status_code == 200

    data = response.json()

    assert data["patient"]["cin"] == "TEST001"
    assert data["total_analyses"] == 2
    assert len(data["analyses"]) == 2


def test_patient_not_found(owner_headers):

    response = client.get(
        "/patients/UNKNOWN001/analyses",
        headers=owner_headers
    )

    assert response.status_code == 404


def test_invalid_cin(owner_headers):

    response = client.get(
        "/patients/ABC@123/analyses",
        headers=owner_headers
    )

    assert response.status_code == 422


def test_unrelated_patient_is_rejected(owner_headers):

    response = client.get(
        "/patients/TEST003/analyses",
        headers=owner_headers
    )

    assert response.status_code == 404


def test_authentication_required():

    response = client.get(
        "/patients/TEST001/analyses"
    )

    assert response.status_code == 401


def test_empty_patient_history(owner_headers):

    response = client.get(
        "/patients/TEST002/analyses",
        headers=owner_headers
    )

    assert response.status_code == 200
    assert response.json()["total_analyses"] == 0
    assert response.json()["analyses"] == []


def test_history_sorted_newest_first(owner_headers):

    response = client.get(
        "/patients/TEST001/analyses",
        headers=owner_headers
    )

    assert response.status_code == 200

    analyses = response.json()["analyses"]

    assert len(analyses) == 2
    assert analyses[0]["predicted_grade"] == 2
    assert analyses[1]["predicted_grade"] == 1


def test_cin_normalization(owner_headers):

    response = client.get(
        "/patients/test001/analyses",
        headers=owner_headers
    )

    assert response.status_code == 200
    assert response.json()["patient"]["cin"] == "TEST001"



@pytest.fixture
def admin_headers(history_data):

    admin = next(
        account for account in DEFAULT_SEED_ACCOUNTS
        if account[3] == "admin"
    )

    email, _, _, _, password = admin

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


def test_admin_can_retrieve_complete_history(admin_headers):

    response = client.get(
        "/patients/TEST001/analyses",
        headers=admin_headers
    )

    assert response.status_code == 200

    data = response.json()

    assert data["total_analyses"] == 3
    assert len(data["analyses"]) == 3


def test_unvalidated_analysis_preserved(admin_headers):

    response = client.get(
        "/patients/TEST001/analyses",
        headers=admin_headers
    )

    assert response.status_code == 200

    analyses = response.json()["analyses"]

    unvalidated = [
        analysis for analysis in analyses
        if analysis["validated_grade"] is None
    ]

    assert len(unvalidated) == 1
    assert unvalidated[0]["predicted_grade"] == 3
    assert unvalidated[0]["validated_at"] is None