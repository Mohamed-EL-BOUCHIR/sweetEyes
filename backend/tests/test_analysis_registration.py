from io import BytesIO
from unittest.mock import Mock

import json 

import pytest

from PIL import Image
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app, get_prediction_service
from app.db.database import db_session, DEFAULT_SEED_ACCOUNTS
from app.schemas.prediction import PredictionResponse
from app.services.prediction_service import PredictionService


client = TestClient(app)


def create_test_image():

    image = Image.new("RGB", (224, 224))

    buffer = BytesIO()
    image.save(buffer, format="JPEG")

    return buffer.getvalue()


def count_analyses(patient_id):

    with db_session() as conn:

        return conn.execute(
            """
            SELECT COUNT(*)
            FROM analyses
            WHERE patient_id = ?
            """,
            (patient_id,)
        ).fetchone()[0]


@pytest.fixture
def patient(auth_headers):

    response = client.post(
        "/patients",
        json={
            "cin": "ANALYSISTEST001",
            "full_name": "Analysis Test Patient"
        },
        headers=auth_headers
    )

    assert response.status_code == 201

    return response.json()


@pytest.fixture
def mock_prediction_service(monkeypatch):

    service = Mock(spec=PredictionService)

    service.predict.return_value = PredictionResponse(
        grade=2,
        confidence=0.95
    )

    monkeypatch.setitem(
        app.dependency_overrides,
        get_prediction_service,
        lambda: service
    )

    return service


def submit_analysis(patient_id, headers=None, image=None):

    if image is None:
        image = create_test_image()

    return client.post(
        "/analyses",
        data={
            "patient_id": patient_id
        },
        files={
            "image": ("test.jpg", image, "image/jpeg")
        },
        headers=headers
    )


def test_analysis_registration(
    patient,
    auth_headers,
    mock_retinal_filter,
    mock_prediction_service
):

    response = submit_analysis(
        patient["id"],
        auth_headers
    )

    assert response.status_code == 201

    data = response.json()

    assert data["patient_id"] == patient["id"]
    assert data["predicted_grade"] == 2
    assert data["confidence"] == 0.95
    assert data["validated_grade"] is None
    assert data["validated_at"] is None

    assert count_analyses(patient["id"]) == 1

    mock_prediction_service.predict.assert_called_once()

    history = client.get(
        f"/patients/{patient['cin']}/analyses",
        headers=auth_headers
    )

    assert history.status_code == 200
    assert history.json()["total_analyses"] == 1
    assert history.json()["analyses"][0]["id"] == data["id"]


@pytest.mark.parametrize(
    "filter_status",
    ["non_retinal", "uncertain"]
)
def test_rejected_image_is_not_saved(
    patient,
    auth_headers,
    mock_retinal_filter,
    mock_prediction_service,
    filter_status
):

    mock_retinal_filter.return_value = {
        "status": filter_status,
        "retinal_score": 0.10
    }

    response = submit_analysis(
        patient["id"],
        auth_headers
    )

    assert response.status_code == 422
    assert count_analyses(patient["id"]) == 0

    mock_prediction_service.predict.assert_not_called()


def test_invalid_image_is_not_saved(
    patient,
    auth_headers,
    mock_retinal_filter,
    mock_prediction_service
):

    response = submit_analysis(
        patient["id"],
        auth_headers,
        image=b"invalid image"
    )

    assert response.status_code == 400
    assert count_analyses(patient["id"]) == 0

    mock_prediction_service.predict.assert_not_called()


def test_inference_failure_is_not_saved(
    patient,
    auth_headers,
    mock_retinal_filter,
    mock_prediction_service
):

    mock_prediction_service.predict.side_effect = HTTPException(
        status_code=503,
        detail="AI model is not available"
    )

    response = submit_analysis(
        patient["id"],
        auth_headers
    )

    assert response.status_code == 503
    assert count_analyses(patient["id"]) == 0


def test_nonexistent_patient(
    auth_headers,
    mock_retinal_filter,
    mock_prediction_service
):

    response = submit_analysis(
        999999,
        auth_headers
    )

    assert response.status_code == 404

    mock_prediction_service.predict.assert_not_called()


def test_invalid_patient_id(
    auth_headers,
    mock_retinal_filter,
    mock_prediction_service
):

    response = submit_analysis(
        0,
        auth_headers
    )

    assert response.status_code == 422


def test_analysis_requires_authentication(
    patient,
    mock_retinal_filter,
    mock_prediction_service
):

    response = submit_analysis(patient["id"])

    assert response.status_code == 401
    assert count_analyses(patient["id"]) == 0

    mock_prediction_service.predict.assert_not_called()


def test_unrelated_doctor_cannot_register_analysis(
    patient,
    mock_retinal_filter,
    mock_prediction_service
):

    doctor = next(
        account for account in DEFAULT_SEED_ACCOUNTS
        if account[3] == "doctor"
    )

    email, _, _, _, password = doctor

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

    response = submit_analysis(
        patient["id"],
        headers
    )

    assert response.status_code == 404
    assert count_analyses(patient["id"]) == 0

    mock_prediction_service.predict.assert_not_called()


def test_standalone_prediction_does_not_save_analysis(
    patient,
    auth_headers,
    mock_retinal_filter,
    mock_prediction_service
):

    response = client.post(
        "/predict",
        files={
            "image": (
                "test.jpg",
                create_test_image(),
                "image/jpeg"
            )
        },
        headers=auth_headers
    )

    assert response.status_code == 200
    assert count_analyses(patient["id"]) == 0

def test_prediction_and_saved_analysis_keep_scores(
    patient,
    auth_headers,
    mock_retinal_filter,
    mock_prediction_service
):
    scores = [0.01, 0.01, 0.95, 0.02, 0.01]

    mock_prediction_service.predict.return_value = (
        PredictionResponse(
            grade=2,
            confidence=0.95,
            scores=scores
        )
    )

    # Verify standalone prediction.

    prediction = client.post(
        "/predict",
        files={
            "image": (
                "test.jpg",
                create_test_image(),
                "image/jpeg"
            )
        },
        headers=auth_headers
    )

    assert prediction.status_code == 200
    assert prediction.json()["scores"] == scores

    # Verify examination creation.

    response = submit_analysis(
        patient["id"],
        auth_headers
    )

    assert response.status_code == 201

    data = response.json()

    assert data["scores"] == scores

    # Verify database persistence.

    with db_session() as conn:

        row = conn.execute(
            """
            SELECT scores_json
            FROM analyses
            WHERE id = ?
            """,
            (data["id"],)
        ).fetchone()

        assert json.loads(row["scores_json"]) == scores

    # Verify examination details.

    details = client.get(
        f"/analyses/{data['id']}",
        headers=auth_headers
    )

    assert details.status_code == 200
    assert details.json()["scores"] == scores