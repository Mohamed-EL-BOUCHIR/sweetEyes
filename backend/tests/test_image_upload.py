import pytest

from fastapi.testclient import TestClient
from PIL import Image
from io import BytesIO

from app.main import app, get_prediction_service
from app.models.base_model import BaseModel
from app.schemas.prediction import PredictionResponse
from app.services.prediction_service import PredictionService


client = TestClient(app)


class MockModel(BaseModel):

    def predict(self, image: Image.Image) -> PredictionResponse:

        assert image.mode == "RGB"
        assert image.size == (224, 224)

        return PredictionResponse(
            grade=2,
            confidence=0.95
        )


@pytest.fixture
def mock_prediction_service():

    app.dependency_overrides[get_prediction_service] = (
        lambda: PredictionService(MockModel())
    )

    yield

    app.dependency_overrides.pop(get_prediction_service, None)


def test_valid_image(
    mock_prediction_service,
    auth_headers,
    mock_retinal_filter
):

    image = Image.new("RGB", (224, 224))

    buffer = BytesIO()
    image.save(buffer, format="JPEG")
    buffer.seek(0)

    response = client.post(
        "/predict",
        headers=auth_headers,
        files={
            "image": ("retina.jpg", buffer, "image/jpeg")
        }
    )

    assert response.status_code == 200
    assert response.json()["grade"] == 2
    assert response.json()["confidence"] == 0.95


def test_fake_image(auth_headers):

    response = client.post(
        "/predict",
        headers=auth_headers,
        files={
            "image": (
                "fake.jpg",
                b"This is not a real image",
                "image/jpeg"
            )
        }
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Invalid or corrupted image"


def test_empty_image(auth_headers):

    response = client.post(
        "/predict",
        headers=auth_headers,
        files={
            "image": ("empty.jpg", b"", "image/jpeg")
        }
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "The image is empty"


def test_oversized_image(auth_headers):

    oversized_file = b"A" * (10 * 1024 * 1024 + 1)

    response = client.post(
        "/predict",
        headers=auth_headers,
        files={
            "image": ("large.jpg", oversized_file, "image/jpeg")
        }
    )

    assert response.status_code == 413
    assert response.json()["detail"] == "Image exceeds the 10 MB limit"


def test_unsupported_format(auth_headers):

    image = Image.new("RGB", (224, 224))

    buffer = BytesIO()
    image.save(buffer, format="GIF")
    buffer.seek(0)

    response = client.post(
        "/predict",
        headers=auth_headers,
        files={
            "image": ("retina.gif", buffer, "image/gif")
        }
    )

    assert response.status_code == 415
    assert response.json()["detail"] == "Unsupported image format"


def test_missing_image(auth_headers):

    response = client.post("/predict", headers=auth_headers)

    assert response.status_code == 422


def test_valid_png(
    mock_prediction_service,
    auth_headers,
    mock_retinal_filter
):

    image = Image.new("RGBA", (224, 224))

    buffer = BytesIO()
    image.save(buffer, format="PNG")
    buffer.seek(0)

    response = client.post(
        "/predict",
        headers=auth_headers,
        files={
            "image": ("retina.png", buffer, "image/png")
        }
    )

    assert response.status_code == 200
    assert response.json()["grade"] == 2


def test_corrupted_image(auth_headers):

    image = Image.new("RGB", (224, 224))

    buffer = BytesIO()
    image.save(buffer, format="JPEG")

    corrupted_image = buffer.getvalue()[:100]

    response = client.post(
        "/predict",
        headers=auth_headers,
        files={
            "image": ("corrupted.jpg", corrupted_image, "image/jpeg")
        }
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Invalid or corrupted image"


def test_excessive_dimensions(auth_headers):

    image = Image.new("RGB", (5000, 5000))

    buffer = BytesIO()
    image.save(buffer, format="PNG")
    buffer.seek(0)

    response = client.post(
        "/predict",
        headers=auth_headers,
        files={
            "image": ("large.png", buffer, "image/png")
        }
    )

    assert response.status_code == 413
    assert response.json()["detail"] == "Image dimensions are too large"