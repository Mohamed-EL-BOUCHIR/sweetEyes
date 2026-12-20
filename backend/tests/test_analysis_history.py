import json

import pytest

from fastapi.testclient import TestClient

from app.main import app
from app.db.database import (
    db_session,
    DEFAULT_SEED_ACCOUNTS,
    utc_now_iso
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

    email, _, _, _, password = owner

    login = client.post(
        "/auth/login",
        json={
            "email": email,
            "password": password
        }
    )

    assert login.status_code == 200

    headers = {
        "Authorization":
            f"Bearer {login.json()['access_token']}"
    }

    patient_response = client.post(
        "/patients",
        json={
            "cin": "HISTORYTEST001",
            "full_name": "History Test Patient"
        },
        headers=headers
    )

    assert patient_response.status_code == 201

    patient_id = patient_response.json()["id"]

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

        records = [
            (
                owner_id,
                "2026-10-01T10:00:00+00:00",
                1,
                0.80,
                0
            ),
            (
                owner_id,
                "2026-12-01T10:00:00+00:00",
                3,
                0.90,
                None
            ),
            (
                other_id,
                "2026-11-01T10:00:00+00:00",
                2,
                0.85,
                2
            )
        ]

        analysis_ids = []

        for doctor_id, analyzed_at, grade, confidence, validated in records:

            cursor = conn.execute(
                """
                INSERT INTO analyses (
                    patient_id,
                    doctor_id,
                    analyzed_at,
                    predicted_grade,
                    confidence,
                    validated_grade,
                    model_version,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    patient_id,
                    doctor_id,
                    analyzed_at,
                    grade,
                    confidence,
                    validated,
                    "test-model",
                    now
                )
            )

            analysis_ids.append(cursor.lastrowid)

        conn.execute(
            """
            UPDATE analyses
            SET scores_json = ?
            WHERE id = ?
            """,
            (
                json.dumps([0.05, 0.05, 0.05, 0.80, 0.05]),
                analysis_ids[1]
            )
        )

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
                "TEST-RX-001",
                patient_id,
                owner_id,
                analysis_ids[1],
                "active",
                now,
                now
            )
        )

    return {
        "headers": headers,
        "patient_id": patient_id,
        "ids": analysis_ids,
        "cin": "HISTORYTEST001"
    }


def test_doctor_history_scope(history_data):

    response = client.get(
        "/analyses",
        params={"cin": history_data["cin"]},
        headers=history_data["headers"]
    )

    assert response.status_code == 200
    assert response.json()["total"] == 2

    returned_ids = [
        analysis["id"]
        for analysis in response.json()["analyses"]
    ]

    assert returned_ids == [
        history_data["ids"][1],
        history_data["ids"][0]
    ]


def test_admin_history_scope(history_data, auth_headers):

    response = client.get(
        "/analyses",
        params={"cin": history_data["cin"]},
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["total"] == 3


@pytest.mark.parametrize(
    "filters, expected_index",
    [
        ({"predicted_grade": 3}, 1),
        ({"validated_grade": 0}, 0),
        ({"validation_status": "pending"}, 1),
        ({"validation_status": "validated"}, 0),
        (
            {
                "date_from": "2026-12-01",
                "date_to": "2026-12-01"
            },
            1
        )
    ]
)
def test_analysis_filters(
    history_data,
    filters,
    expected_index
):

    response = client.get(
        "/analyses",
        params={
            "cin": history_data["cin"],
            **filters
        },
        headers=history_data["headers"]
    )

    assert response.status_code == 200

    data = response.json()

    assert data["total"] == 1

    assert data["analyses"][0]["id"] == (
        history_data["ids"][expected_index]
    )


def test_analysis_pagination(history_data):

    first_page = client.get(
        "/analyses",
        params={
            "cin": history_data["cin"],
            "limit": 1,
            "offset": 0
        },
        headers=history_data["headers"]
    )

    second_page = client.get(
        "/analyses",
        params={
            "cin": history_data["cin"],
            "limit": 1,
            "offset": 1
        },
        headers=history_data["headers"]
    )

    assert first_page.status_code == 200
    assert second_page.status_code == 200

    first = first_page.json()
    second = second_page.json()

    assert first["total"] == 2
    assert second["total"] == 2

    assert len(first["analyses"]) == 1
    assert len(second["analyses"]) == 1

    assert first["analyses"][0]["id"] != (
        second["analyses"][0]["id"]
    )


@pytest.mark.parametrize(
    "params",
    [
        {"predicted_grade": 5},
        {"limit": 0},
        {
            "date_from": "2026-12-20",
            "date_to": "2026-12-19"
        },
        {"validation_status": "unknown"}
    ]
)
def test_invalid_filters(history_data, params):

    response = client.get(
        "/analyses",
        params=params,
        headers=history_data["headers"]
    )

    assert response.status_code == 422


def test_analysis_details(history_data):

    analysis_id = history_data["ids"][1]

    response = client.get(
        f"/analyses/{analysis_id}",
        headers=history_data["headers"]
    )

    assert response.status_code == 200

    data = response.json()

    assert data["id"] == analysis_id
    assert data["patient_id"] == history_data["patient_id"]
    assert data["predicted_grade"] == 3
    assert data["validated_grade"] is None

    assert len(data["scores"]) == 5
    assert len(data["prescriptions"]) == 1

    assert data["prescriptions"][0]["reference"] == (
        "TEST-RX-001"
    )

    assert data["prescriptions"][0]["document_type"] == (
    "prescription"
    )

    assert data["prescriptions"][0]["has_snapshot"] is False


def test_analysis_without_scores(history_data):

    analysis_id = history_data["ids"][0]

    response = client.get(
        f"/analyses/{analysis_id}",
        headers=history_data["headers"]
    )

    assert response.status_code == 200
    assert response.json()["scores"] is None
    assert response.json()["prescriptions"] == []


def test_unrelated_analysis_rejected(history_data):

    analysis_id = history_data["ids"][2]

    response = client.get(
        f"/analyses/{analysis_id}",
        headers=history_data["headers"]
    )

    assert response.status_code == 404


def test_analysis_not_found(history_data):

    response = client.get(
        "/analyses/999999",
        headers=history_data["headers"]
    )

    assert response.status_code == 404


def test_invalid_analysis_id(history_data):

    response = client.get(
        "/analyses/0",
        headers=history_data["headers"]
    )

    assert response.status_code == 422


def test_history_requires_authentication():

    response = client.get("/analyses")

    assert response.status_code == 401


def test_details_require_authentication():

    response = client.get("/analyses/1")

    assert response.status_code == 401


def test_malformed_stored_scores(history_data):

    analysis_id = history_data["ids"][1]

    with db_session() as conn:

        conn.execute(
            """
            UPDATE analyses
            SET scores_json = ?
            WHERE id = ?
            """,
            ("invalid-json", analysis_id)
        )

    response = client.get(
        f"/analyses/{analysis_id}",
        headers=history_data["headers"]
    )

    assert response.status_code == 500
    assert response.json()["detail"] == (
        "Stored analysis scores are invalid"
    )