from io import BytesIO

import pytest
from PIL import Image
from fastapi.testclient import TestClient
from pathlib import Path

from app.main import app
from app.models.efficientnet_model import EfficientNetModel
from scripts.predict_image import MODEL_PATH


pytestmark = pytest.mark.skipif(
    not MODEL_PATH.is_file(),
    reason="AI model file is not available"
)


def test_real_model_prediction():
    model = EfficientNetModel()

    image = Image.new("RGB", (224, 224))

    result = model.predict(image)

    assert 0 <= result.grade <= 4
    assert 0.0 <= result.confidence <= 1.0


def test_real_api_prediction(auth_headers):

    image_path = (
        Path(__file__).resolve().parents[1]
        / "test_data"
        / "images"
        / "IDRiD_030.jpg"
    )

    with TestClient(app) as client:
        response = client.post(
            "/predict",
            headers=auth_headers,
            files={
                "image": (
                    image_path.name,
                    image_path.read_bytes(),
                    "image/jpeg"
                )
            }
        )

        assert response.status_code == 200

        data = response.json()

        assert 0 <= data["grade"] <= 4
        assert 0.0 <= data["confidence"] <= 1.0