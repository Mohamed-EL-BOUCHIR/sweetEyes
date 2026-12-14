import pytest
from fastapi.testclient import TestClient
from unittest.mock import Mock

from app.core.config import DEMO_DOCTOR_EMAIL, DEMO_DOCTOR_PASSWORD
from app.db.database import init_db
from app.main import app


@pytest.fixture(autouse=True)
def isolated_test_db(tmp_path, monkeypatch):
    """Provide an isolated SQLite database per test function."""
    db_path = tmp_path / "test_sweeteyes.db"
    monkeypatch.setenv("SWEETEYES_DB_PATH", str(db_path))
    init_db()
    return db_path


@pytest.fixture
def auth_headers() -> dict[str, str]:
    """Authenticate as the seeded demo doctor and return Bearer auth headers."""
    client = TestClient(app)
    response = client.post(
        "/auth/login",
        json={
            "email": DEMO_DOCTOR_EMAIL,
            "password": DEMO_DOCTOR_PASSWORD,
        },
    )
    assert response.status_code == 200
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}



@pytest.fixture
def mock_retinal_filter(monkeypatch):
    monkeypatch.setattr(
        app.state,
        "retinal_filter_ready",
        True,
        raising=False
    )

    validator = Mock(
        return_value={
            "status": "retinal",
            "retinal_score": 0.99
        }
    )

    monkeypatch.setattr(
        "app.main.validate_retinal_image",
        validator
    )

    return validator
