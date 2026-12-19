import pytest

from fastapi.testclient import TestClient

from app.main import app
from app.db.database import DEFAULT_SEED_ACCOUNTS, db_session


client = TestClient(app)

PATIENT_DATA = {
    "cin": "TESTPAT001",
    "full_name": "Test Patient"
}


@pytest.fixture
def doctor_headers():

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

    return {
        "Authorization":
            f"Bearer {response.json()['access_token']}"
    }


@pytest.fixture
def registered_patient(doctor_headers):

    response = client.post(
        "/patients",
        json=PATIENT_DATA,
        headers=doctor_headers
    )

    assert response.status_code == 201

    return response.json()


def test_register_patient(doctor_headers):

    response = client.post(
        "/patients",
        json=PATIENT_DATA,
        headers=doctor_headers
    )

    assert response.status_code == 201

    data = response.json()

    assert data["cin"] == PATIENT_DATA["cin"]
    assert data["full_name"] == PATIENT_DATA["full_name"]
    assert data["id"] > 0


def test_retrieve_patient(
    doctor_headers,
    registered_patient
):

    response = client.get(
        "/patients/by-cin/TESTPAT001",
        headers=doctor_headers
    )

    assert response.status_code == 200
    assert response.json() == registered_patient


def test_duplicate_patient(
    doctor_headers,
    registered_patient
):

    response = client.post(
        "/patients",
        json=PATIENT_DATA,
        headers=doctor_headers
    )

    assert response.status_code == 200
    assert response.json() == registered_patient

    with db_session() as conn:

        count = conn.execute(
            "SELECT COUNT(*) FROM patients WHERE cin = ?",
            (PATIENT_DATA["cin"],)
        ).fetchone()[0]

        assert count == 1


def test_patient_name_mismatch(
    doctor_headers,
    registered_patient
):

    response = client.post(
        "/patients",
        json={
            "cin": PATIENT_DATA["cin"],
            "full_name": "Different Patient"
        },
        headers=doctor_headers
    )

    assert response.status_code == 409


def test_patient_not_found(doctor_headers):

    response = client.get(
        "/patients/by-cin/UNKNOWN001",
        headers=doctor_headers
    )

    assert response.status_code == 404


def test_patient_normalization(doctor_headers):

    response = client.post(
        "/patients",
        json={
            "cin": "  testpat002  ",
            "full_name": "  Test   Patient  "
        },
        headers=doctor_headers
    )

    assert response.status_code == 201

    assert response.json()["cin"] == "TESTPAT002"
    assert response.json()["full_name"] == "Test Patient"


@pytest.mark.parametrize(
    "payload",
    [
        {"cin": "", "full_name": "Test Patient"},
        {"cin": "ABC@123", "full_name": "Test Patient"},
        {"cin": "TEST003", "full_name": ""},
        {"cin": "TEST003", "full_name": "   "},
    ]
)
def test_invalid_patient_data(doctor_headers, payload):

    response = client.post(
        "/patients",
        json=payload,
        headers=doctor_headers
    )

    assert response.status_code == 422


def test_registration_requires_authentication():

    response = client.post(
        "/patients",
        json=PATIENT_DATA
    )

    assert response.status_code == 401


def test_retrieval_requires_authentication():

    response = client.get(
        "/patients/by-cin/TESTPAT001"
    )

    assert response.status_code == 401


def test_new_patient_has_empty_history(
    doctor_headers,
    registered_patient
):

    response = client.get(
        "/patients/TESTPAT001/analyses",
        headers=doctor_headers
    )

    assert response.status_code == 200

    data = response.json()

    assert data["patient"] == registered_patient
    assert data["total_analyses"] == 0
    assert data["analyses"] == []


@pytest.fixture
def other_doctor_headers():

    doctors = [
        account for account in DEFAULT_SEED_ACCOUNTS
        if account[3] == "doctor"
    ]

    email, _, _, _, password = doctors[1]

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
def admin_headers():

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


def test_patient_retrieval_restricted_to_owner(
    registered_patient,
    other_doctor_headers
):

    response = client.get(
        "/patients/by-cin/TESTPAT001",
        headers=other_doctor_headers
    )

    assert response.status_code == 404


def test_unauthorized_patient_registration_rejected(
    registered_patient,
    other_doctor_headers
):

    response = client.post(
        "/patients",
        json=PATIENT_DATA,
        headers=other_doctor_headers
    )

    assert response.status_code == 409
    assert "patient" not in response.json()
    assert "full_name" not in response.json()


def test_admin_can_retrieve_patient(
    registered_patient,
    admin_headers
):

    response = client.get(
        "/patients/by-cin/TESTPAT001",
        headers=admin_headers
    )

    assert response.status_code == 200
    assert response.json() == registered_patient


def test_patient_assigned_to_authenticated_doctor(
    registered_patient,
    doctor_headers
):

    response = client.get(
        "/auth/me",
        headers=doctor_headers
    )

    assert response.status_code == 200

    doctor_id = response.json()["id"]

    with db_session() as conn:

        patient = conn.execute(
            """
            SELECT created_by_doctor_id
            FROM patients
            WHERE id = ?
            """,
            (registered_patient["id"],)
        ).fetchone()

    assert patient["created_by_doctor_id"] == doctor_id