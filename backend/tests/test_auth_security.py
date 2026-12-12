from datetime import datetime, timedelta, timezone
from io import BytesIO

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from app.core.config import DEMO_DOCTOR_EMAIL, DEMO_DOCTOR_NAME, DEMO_DOCTOR_PASSWORD
from app.core.dependencies import ensure_patient_record_access, require_roles
from app.core.security import hash_password, hash_token, verify_password
from app.db.database import db_session
from app.main import app
from app.schemas.auth import DoctorProfile
from app.services.auth_service import authenticate_doctor, create_doctor

client = TestClient(app)


def _create_sample_image() -> BytesIO:
    image = Image.new("RGB", (224, 224))
    buffer = BytesIO()
    image.save(buffer, format="JPEG")
    buffer.seek(0)
    return buffer


# ==========================
# Password Hashing & DB Tests
# ==========================

def test_password_hashing_and_verification():
    raw = "StrongDoctorPass!2026"
    hashed_1 = hash_password(raw)
    hashed_2 = hash_password(raw)

    assert hashed_1.startswith("scrypt$")
    assert hashed_1 != hashed_2
    assert verify_password(raw, hashed_1) is True
    assert verify_password("WrongPassword", hashed_1) is False
    assert verify_password(raw, "invalid-hash-format") is False


def test_demo_doctor_seeded_with_hashed_password():
    with db_session() as conn:
        row = conn.execute(
            "SELECT email, full_name, role, password_hash, is_active FROM doctors WHERE email = ?;",
            (DEMO_DOCTOR_EMAIL.lower(),),
        ).fetchone()

    assert row is not None
    assert row["full_name"] == DEMO_DOCTOR_NAME
    assert row["role"] == "doctor"
    assert row["is_active"] == 1
    assert row["password_hash"] != DEMO_DOCTOR_PASSWORD
    assert verify_password(DEMO_DOCTOR_PASSWORD, row["password_hash"]) is True


# ==========================
# Login / Logout / Session Tests
# ==========================

def test_login_with_demo_account_succeeds():
    response = client.post(
        "/auth/login",
        json={
            "email": f"  {DEMO_DOCTOR_EMAIL.upper()}  ",
            "password": DEMO_DOCTOR_PASSWORD,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["token_type"] == "bearer"
    assert len(data["access_token"]) > 20
    assert data["doctor"]["email"] == DEMO_DOCTOR_EMAIL.lower()
    assert data["doctor"]["role"] == "doctor"
    assert "password_hash" not in data["doctor"]


def test_login_invalid_credentials_rejected():
    wrong_pw = client.post(
        "/auth/login",
        json={"email": DEMO_DOCTOR_EMAIL, "password": "wrong-password"},
    )
    assert wrong_pw.status_code == 401
    assert wrong_pw.json()["detail"] == "Invalid email or password"

    unknown_user = client.post(
        "/auth/login",
        json={"email": "unknown@sweeteyes.local", "password": DEMO_DOCTOR_PASSWORD},
    )
    assert unknown_user.status_code == 401
    assert unknown_user.json()["detail"] == "Invalid email or password"


def test_login_inactive_doctor_rejected():
    create_doctor(
        email="inactive@sweeteyes.local",
        password="InactivePass123!",
        full_name="Dr. Inactive",
        is_active=False,
    )

    response = client.post(
        "/auth/login",
        json={"email": "inactive@sweeteyes.local", "password": "InactivePass123!"},
    )
    assert response.status_code == 403
    assert response.json()["detail"] == "Doctor account is inactive"


def test_me_endpoint_requires_valid_bearer_token(auth_headers):
    no_auth = client.get("/auth/me")
    assert no_auth.status_code == 401

    bad_scheme = client.get("/auth/me", headers={"Authorization": "Basic abc123"})
    assert bad_scheme.status_code == 401

    bad_token = client.get("/auth/me", headers={"Authorization": "Bearer invalid-token"})
    assert bad_token.status_code == 401

    valid = client.get("/auth/me", headers=auth_headers)
    assert valid.status_code == 200
    assert valid.json()["email"] == DEMO_DOCTOR_EMAIL.lower()


def test_logout_revokes_session_token(auth_headers):
    logout_res = client.post("/auth/logout", headers=auth_headers)
    assert logout_res.status_code == 200

    me_after_logout = client.get("/auth/me", headers=auth_headers)
    assert me_after_logout.status_code == 401
    assert me_after_logout.json()["detail"] == "Session has been logged out"

    predict_after_logout = client.post(
        "/predict",
        headers=auth_headers,
        files={"image": ("retina.jpg", _create_sample_image(), "image/jpeg")},
    )
    assert predict_after_logout.status_code == 401


def test_expired_session_rejected():
    login_data = authenticate_doctor(DEMO_DOCTOR_EMAIL, DEMO_DOCTOR_PASSWORD)
    token = login_data.access_token
    expired_at = (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()

    with db_session() as conn:
        conn.execute(
            "UPDATE sessions SET expires_at = ? WHERE token_hash = ?;",
            (expired_at, hash_token(token)),
        )

    headers = {"Authorization": f"Bearer {token}"}
    me_res = client.get("/auth/me", headers=headers)
    assert me_res.status_code == 401
    assert me_res.json()["detail"] == "Session has expired"

    predict_res = client.post(
        "/predict",
        headers=headers,
        files={"image": ("retina.jpg", _create_sample_image(), "image/jpeg")},
    )
    assert predict_res.status_code == 401


# ==========================
# Protected Endpoints & Access Control
# ==========================

def test_predict_rejects_unauthenticated_requests():
    no_auth = client.post(
        "/predict",
        files={"image": ("retina.jpg", _create_sample_image(), "image/jpeg")},
    )
    assert no_auth.status_code == 401

    bad_auth = client.post(
        "/predict",
        headers={"Authorization": "Bearer forged-token"},
        files={"image": ("retina.jpg", _create_sample_image(), "image/jpeg")},
    )
    assert bad_auth.status_code == 401


def test_role_based_access_control_guard():
    guard_app = FastAPI()

    @guard_app.get("/admin-only")
    def admin_only(doctor: DoctorProfile = Depends(require_roles("admin"))):
        return {"ok": True, "doctor": doctor.email}

    guard_client = TestClient(guard_app)

    doctor_login = authenticate_doctor(DEMO_DOCTOR_EMAIL, DEMO_DOCTOR_PASSWORD)
    doctor_res = guard_client.get(
        "/admin-only",
        headers={"Authorization": f"Bearer {doctor_login.access_token}"},
    )
    assert doctor_res.status_code == 403

    create_doctor(
        email="admin@sweeteyes.local",
        password="AdminPassword2026!",
        full_name="Dr. Admin",
        role="admin",
    )
    admin_login = authenticate_doctor("admin@sweeteyes.local", "AdminPassword2026!")
    admin_res = guard_client.get(
        "/admin-only",
        headers={"Authorization": f"Bearer {admin_login.access_token}"},
    )
    assert admin_res.status_code == 200
    assert admin_res.json()["doctor"] == "admin@sweeteyes.local"


def test_patient_record_ownership_access_control():
    doctor_a = DoctorProfile(
        id=1,
        email="a@sweeteyes.local",
        full_name="Dr. A",
        specialty="Ophthalmology",
        role="doctor",
        is_active=True,
    )
    doctor_b = DoctorProfile(
        id=2,
        email="b@sweeteyes.local",
        full_name="Dr. B",
        specialty="Ophthalmology",
        role="doctor",
        is_active=True,
    )
    admin = DoctorProfile(
        id=99,
        email="admin@sweeteyes.local",
        full_name="Admin",
        specialty="Administration",
        role="admin",
        is_active=True,
    )

    # Owner doctor and admin can access record owned by doctor_a (id=1)
    ensure_patient_record_access(doctor_a, owner_doctor_id=1)
    ensure_patient_record_access(admin, owner_doctor_id=1)

    # Another doctor cannot access doctor_a's patient record
    with pytest.raises(Exception) as exc_info:
        ensure_patient_record_access(doctor_b, owner_doctor_id=1)
    assert getattr(exc_info.value, "status_code", None) == 403
