from io import BytesIO

from fastapi.testclient import TestClient
from PIL import Image

from app.main import app

client = TestClient(app)


def _create_image_bytes(mode: str = "RGB", size: tuple[int, int] = (224, 224), fmt: str = "PNG") -> BytesIO:
    image = Image.new(mode, size)
    buffer = BytesIO()
    image.save(buffer, format=fmt)
    buffer.seek(0)
    return buffer


def test_root_endpoint_running():
    response = client.get("/")

    assert response.status_code == 200
    assert response.json() == {"message": "SweetEyes API is running"}


def test_cors_preflight_allows_vite_localhost():
    response = client.options(
        "/predict",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
    )

    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert "POST" in response.headers.get("access-control-allow-methods", "")


def test_cors_preflight_allows_vite_loopback():
    response = client.options(
        "/predict",
        headers={
            "Origin": "http://127.0.0.1:5173",
            "Access-Control-Request-Method": "POST",
        },
    )

    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://127.0.0.1:5173"


def test_cors_preflight_rejects_unauthorized_origin():
    response = client.options(
        "/predict",
        headers={
            "Origin": "http://unauthorized.example.com",
            "Access-Control-Request-Method": "POST",
        },
    )

    assert response.headers.get("access-control-allow-origin") is None


def test_cors_header_and_detail_present_on_error_response(auth_headers):
    """Le frontend (predictionService.js) lit errorBody.detail sur les réponses 4xx."""
    response = client.post(
        "/predict",
        headers={"Origin": "http://localhost:5173", **auth_headers},
        files={"image": ("bad.jpg", b"not-an-image", "image/jpeg")},
    )

    assert response.status_code == 400
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert isinstance(response.json().get("detail"), str)
    assert len(response.json()["detail"]) > 0


def test_wrong_form_field_name_rejected(auth_headers):
    """Vérifie que l'endpoint exige exactement le champ multipart 'image'."""
    buffer = _create_image_bytes(mode="RGB", fmt="JPEG")

    response = client.post(
        "/predict",
        headers=auth_headers,
        files={"file": ("retina.jpg", buffer, "image/jpeg")},
    )

    assert response.status_code == 422


def test_get_method_not_allowed_on_predict():
    response = client.get("/predict")

    assert response.status_code == 405


def test_rgba_png_passes_validation(auth_headers):
    """Vérifie qu'un PNG avec canal alpha (RGBA) est accepté et converti en RGB."""
    buffer = _create_image_bytes(mode="RGBA", fmt="PNG")

    response = client.post(
        "/predict",
        headers=auth_headers,
        files={"image": ("retina_rgba.png", buffer, "image/png")},
    )

    # 200 sur la version actuelle (ou avec modèle chargé), 503 si le modèle IA n'est pas encore injecté
    assert response.status_code in (200, 503)
    if response.status_code == 200 and "mode" in response.json():
        assert response.json()["mode"] == "RGB"


def test_grayscale_jpeg_passes_validation(auth_headers):
    """Vérifie qu'une image en niveaux de gris (mode L) passe la validation."""
    buffer = _create_image_bytes(mode="L", fmt="JPEG")

    response = client.post(
        "/predict",
        headers=auth_headers,
        files={"image": ("retina_gray.jpg", buffer, "image/jpeg")},
    )

    assert response.status_code in (200, 503)
    if response.status_code == 200 and "mode" in response.json():
        assert response.json()["mode"] == "RGB"
