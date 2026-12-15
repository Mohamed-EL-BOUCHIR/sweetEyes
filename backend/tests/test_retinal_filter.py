from io import BytesIO
from unittest.mock import Mock

import pytest
from PIL import Image
from fastapi.testclient import TestClient

from app.main import app, get_prediction_service
from app.schemas.prediction import PredictionResponse


client = TestClient(app)


@pytest.fixture
def prediction_spy(monkeypatch):
    service = Mock()

    service.predict.return_value = PredictionResponse(
        grade=2,
        confidence=0.95
    )

    monkeypatch.setitem(
        app.dependency_overrides,
        get_prediction_service,
        lambda: service
    )

    return service.predict


@pytest.fixture
def image_bytes():
    image = Image.new("RGB", (224, 224))

    buffer = BytesIO()
    image.save(buffer, format="JPEG")

    return buffer.getvalue()


def upload_image(auth_headers, image_bytes):
    return client.post(
        "/predict",
        headers=auth_headers,
        files={
            "image": (
                "test.jpg",
                image_bytes,
                "image/jpeg"
            )
        }
    )



def test_retinal_image_accepted(
    auth_headers,
    image_bytes,
    mock_retinal_filter,
    prediction_spy
):
    response = upload_image(auth_headers, image_bytes)

    assert response.status_code == 200
    assert response.json()["grade"] == 2

    mock_retinal_filter.assert_called_once_with(image_bytes)
    prediction_spy.assert_called_once()

    validated_image = prediction_spy.call_args.args[0]

    assert isinstance(validated_image, Image.Image)
    assert validated_image.mode == "RGB"



def test_non_retinal_image_rejected(
    auth_headers,
    image_bytes,
    mock_retinal_filter,
    prediction_spy
):
    mock_retinal_filter.return_value = {
        "status": "non_retinal",
        "retinal_score": 0.02
    }

    response = upload_image(auth_headers, image_bytes)

    assert response.status_code == 422
    assert response.json()["detail"] == "Non-retinal image detected"

    mock_retinal_filter.assert_called_once_with(image_bytes)
    prediction_spy.assert_not_called()


def test_uncertain_image_rejected(
    auth_headers,
    image_bytes,
    mock_retinal_filter,
    prediction_spy
):
    mock_retinal_filter.return_value = {
        "status": "uncertain",
        "retinal_score": 0.50
    }

    response = upload_image(auth_headers, image_bytes)

    assert response.status_code == 422
    assert "Uncertain retinal image" in response.json()["detail"]

    mock_retinal_filter.assert_called_once_with(image_bytes)
    prediction_spy.assert_not_called()



def test_retinal_filter_unavailable(
    auth_headers,
    image_bytes,
    mock_retinal_filter,
    prediction_spy,
    monkeypatch
):
    monkeypatch.setattr(
        app.state,
        "retinal_filter_ready",
        False
    )

    response = upload_image(auth_headers, image_bytes)

    assert response.status_code == 503
    assert response.json()["detail"] == "Retinal filter unavailable"

    mock_retinal_filter.assert_not_called()
    prediction_spy.assert_not_called()



def test_retinal_filter_unavailable(
    auth_headers,
    image_bytes,
    mock_retinal_filter,
    prediction_spy
):
    app.state.retinal_filter_ready = False

    response = upload_image(auth_headers, image_bytes)

    assert response.status_code == 503
    assert response.json()["detail"] == "Retinal filter unavailable"

    mock_retinal_filter.assert_not_called()
    prediction_spy.assert_not_called()



def test_unexpected_filter_status(
    auth_headers,
    image_bytes,
    mock_retinal_filter,
    prediction_spy
):
    mock_retinal_filter.return_value = {
        "status": "unknown",
        "retinal_score": 0.50
    }

    response = upload_image(auth_headers, image_bytes)

    assert response.status_code == 503
    assert response.json()["detail"] == "Invalid retinal filter response"

    prediction_spy.assert_not_called()



def test_invalid_image_never_reaches_filter(
    auth_headers,
    mock_retinal_filter,
    prediction_spy
):
    response = upload_image(
        auth_headers,
        b"not a valid image"
    )

    assert response.status_code == 400

    mock_retinal_filter.assert_not_called()
    prediction_spy.assert_not_called()


def test_unauthenticated_request_never_reaches_filter(
    image_bytes,
    mock_retinal_filter,
    prediction_spy
):
    response = upload_image({}, image_bytes)

    assert response.status_code == 401

    mock_retinal_filter.assert_not_called()
    prediction_spy.assert_not_called()


def test_retinal_filter_failure(
    auth_headers,
    image_bytes,
    mock_retinal_filter,
    prediction_spy
):
    mock_retinal_filter.side_effect = RuntimeError(
        "Retinal inference failed"
    )

    response = upload_image(auth_headers, image_bytes)

    assert response.status_code == 503
    assert response.json()["detail"] == "Retinal filter failed"

    mock_retinal_filter.assert_called_once_with(image_bytes)
    prediction_spy.assert_not_called()