from datetime import datetime, timedelta, timezone
from io import BytesIO

import pytest
from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient
from PIL import Image

from app.core.config import DEMO_DOCTOR_EMAIL, DEMO_DOCTOR_NAME, DEMO_DOCTOR_PASSWORD
from app.core.dependencies import (
    ROLE_ADMIN,
    ROLE_DOCTOR,
    ensure_doctor_account_access,
    ensure_patient_record_access,
    get_accessible_doctor_id,
    get_current_doctor,
    require_admin,
    require_roles,
)
from app.core.security import hash_password, hash_token, verify_password
from app.db.database import DEFAULT_SEED_ACCOUNTS, db_session
from app.main import app
from app.schemas.auth import DoctorProfile
from app.services.auth_service import (
    authenticate_doctor,
    create_doctor,
    revoke_all_doctor_sessions,
)

client = TestClient(app)


def _create_sample_image() -> BytesIO:
    image = Image.new("RGB", (224, 224))
    buffer = BytesIO()
    image.save(buffer, format="JPEG")
    buffer.seek(0)
    return buffer


# ==========================
# Password Hashing & DB Seed Tests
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


def test_seeded_doctor_accounts_have_hashed_passwords_and_roles():
    with db_session() as conn:
        for email, full_name, _specialty, role, raw_password in DEFAULT_SEED_ACCOUNTS:
            row = conn.execute(
                "SELECT email, full_name, role, password_hash, is_active FROM doctors WHERE email = ?;",
                (email.strip().lower(),),
            ).fetchone()
            assert row is not None
            assert row["full_name"] == full_name
            assert row["role"] == role
            assert row["is_active"] == 1
            assert row["password_hash"] != raw_password
            assert verify_password(raw_password, row["password_hash"]) is True

        demo_row = conn.execute(
            "SELECT email, full_name, role FROM doctors WHERE email = ?;",
            (DEMO_DOCTOR_EMAIL.strip().lower(),),
        ).fetchone()
        assert demo_row is not None
        assert demo_row["full_name"] == DEMO_DOCTOR_NAME


# ==========================
# Login & Invalid Credentials Tests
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
    assert data["doctor"]["role"] == ROLE_ADMIN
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

    malformed_email = client.post(
        "/auth/login",
        json={"email": "not-an-email", "password": DEMO_DOCTOR_PASSWORD},
    )
    assert malformed_email.status_code == 422

    empty_password = client.post(
        "/auth/login",
        json={"email": DEMO_DOCTOR_EMAIL, "password": ""},
    )
    assert empty_password.status_code == 422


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


# ==========================
# Server-Side Session Control & Private Route Protection
# ==========================


def test_private_routes_reject_missing_or_invalid_session(auth_headers):
    for method, path, kwargs in [
        ("get", "/auth/me", {}),
        ("post", "/auth/logout", {}),
        (
            "post",
            "/predict",
            {"files": {"image": ("retina.jpg", _create_sample_image(), "image/jpeg")}},
        ),
    ]:
        no_auth = getattr(client, method)(path, **kwargs)
        assert no_auth.status_code == 401

        bad_scheme = getattr(client, method)(
            path, headers={"Authorization": "Basic abc123"}, **kwargs
        )
        assert bad_scheme.status_code == 401

        bad_token = getattr(client, method)(
            path, headers={"Authorization": "Bearer forged-token"}, **kwargs
        )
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


def test_deactivated_doctor_session_rejected_server_side():
    doc = create_doctor(
        email="temp.doctor@sweeteyes.local",
        password="TempDoctorPass2026!",
        full_name="Dr. Temp",
        role=ROLE_DOCTOR,
    )
    login_data = authenticate_doctor(doc.email, "TempDoctorPass2026!")
    headers = {"Authorization": f"Bearer {login_data.access_token}"}

    assert client.get("/auth/me", headers=headers).status_code == 200

    with db_session() as conn:
        conn.execute("UPDATE doctors SET is_active = 0 WHERE id = ?;", (doc.id,))

    me_res = client.get("/auth/me", headers=headers)
    assert me_res.status_code == 403
    assert me_res.json()["detail"] == "Doctor account is inactive"


def test_session_isolation_and_revoke_all_doctor_sessions():
    doc_a = authenticate_doctor("dr.souabni@sweeteyes.local", "SouabniEyes2026!")
    doc_b = authenticate_doctor("dr.berghabi@sweeteyes.local", "BerghabiEyes2026!")

    headers_a = {"Authorization": f"Bearer {doc_a.access_token}"}
    headers_b = {"Authorization": f"Bearer {doc_b.access_token}"}

    assert client.get("/auth/me", headers=headers_a).json()["email"] == "dr.souabni@sweeteyes.local"
    assert client.get("/auth/me", headers=headers_b).json()["email"] == "dr.berghabi@sweeteyes.local"

    revoked_count = revoke_all_doctor_sessions(doc_a.doctor.id)
    assert revoked_count == 1

    assert client.get("/auth/me", headers=headers_a).status_code == 401
    assert client.get("/auth/me", headers=headers_b).status_code == 200


# ==========================
# Cross-Account Access & Sprint 3 Access Rules
# ==========================


def test_role_based_access_control_guard():
    guard_app = FastAPI()

    @guard_app.get("/admin-only")
    def admin_only(doctor: DoctorProfile = Depends(require_admin)):
        return {"ok": True, "doctor": doctor.email}

    @guard_app.get("/clinical")
    def clinical_route(
        doctor: DoctorProfile = Depends(require_roles(ROLE_DOCTOR, ROLE_ADMIN)),
    ):
        return {"ok": True, "doctor": doctor.email}

    guard_client = TestClient(guard_app)

    doctor_login = authenticate_doctor("dr.souabni@sweeteyes.local", "SouabniEyes2026!")
    doctor_headers = {"Authorization": f"Bearer {doctor_login.access_token}"}

    assert guard_client.get("/admin-only", headers=doctor_headers).status_code == 403
    assert guard_client.get("/clinical", headers=doctor_headers).status_code == 200

    admin_login = authenticate_doctor("dr.elbouchir@sweeteyes.local", "ElBouchirEyes2026!")
    admin_headers = {"Authorization": f"Bearer {admin_login.access_token}"}

    admin_res = guard_client.get("/admin-only", headers=admin_headers)
    assert admin_res.status_code == 200
    assert admin_res.json()["doctor"] == "dr.elbouchir@sweeteyes.local"
    assert guard_client.get("/clinical", headers=admin_headers).status_code == 200


def test_cross_account_patient_record_and_doctor_account_access():
    doctor_a = DoctorProfile(
        id=1,
        email="a@sweeteyes.local",
        full_name="Dr. A",
        specialty="Ophthalmology",
        role=ROLE_DOCTOR,
        is_active=True,
    )
    doctor_b = DoctorProfile(
        id=2,
        email="b@sweeteyes.local",
        full_name="Dr. B",
        specialty="Ophthalmology",
        role=ROLE_DOCTOR,
        is_active=True,
    )
    admin = DoctorProfile(
        id=99,
        email="admin@sweeteyes.local",
        full_name="Admin",
        specialty="Chief of Ophthalmology",
        role=ROLE_ADMIN,
        is_active=True,
    )

    # Owner and admin can access patient record and account
    ensure_patient_record_access(doctor_a, owner_doctor_id=1)
    ensure_patient_record_access(admin, owner_doctor_id=1)
    ensure_doctor_account_access(doctor_a, target_doctor_id=1)
    ensure_doctor_account_access(admin, target_doctor_id=1)

    # Cross-account access by another doctor must be rejected with 403
    with pytest.raises(HTTPException) as exc_patient:
        ensure_patient_record_access(doctor_b, owner_doctor_id=1)
    assert exc_patient.value.status_code == 403

    with pytest.raises(HTTPException) as exc_account:
        ensure_doctor_account_access(doctor_b, target_doctor_id=1)
    assert exc_account.value.status_code == 403

    # Query scoping for Sprint 3 list endpoints
    assert get_accessible_doctor_id(doctor_a) == 1
    assert get_accessible_doctor_id(doctor_a, requested_doctor_id=1) == 1
    with pytest.raises(HTTPException) as exc_scope:
        get_accessible_doctor_id(doctor_b, requested_doctor_id=1)
    assert exc_scope.value.status_code == 403

    assert get_accessible_doctor_id(admin) is None
    assert get_accessible_doctor_id(admin, requested_doctor_id=1) == 1


def test_sprint3_patient_route_cross_account_enforcement():
    """Simulate Sprint 3 patient endpoints to verify end-to-end HTTP 401/403/200."""
    sprint3_app = FastAPI()
    doc_a = authenticate_doctor("dr.souabni@sweeteyes.local", "SouabniEyes2026!")
    doc_b = authenticate_doctor("dr.berghabi@sweeteyes.local", "BerghabiEyes2026!")
    admin = authenticate_doctor("dr.elbouchir@sweeteyes.local", "ElBouchirEyes2026!")

    fake_patients = {
        101: {"id": 101, "owner_doctor_id": doc_a.doctor.id, "name": "Patient A"},
        102: {"id": 102, "owner_doctor_id": doc_b.doctor.id, "name": "Patient B"},
    }

    @sprint3_app.get("/patients/{patient_id}")
    def get_patient(
        patient_id: int,
        current_doctor: DoctorProfile = Depends(get_current_doctor),
    ):
        record = fake_patients[patient_id]
        ensure_patient_record_access(current_doctor, record["owner_doctor_id"])
        return record

    @sprint3_app.get("/patients")
    def list_patients(
        doctor_id: int | None = None,
        current_doctor: DoctorProfile = Depends(get_current_doctor),
    ):
        scoped_id = get_accessible_doctor_id(current_doctor, doctor_id)
        if scoped_id is None:
            return list(fake_patients.values())
        return [p for p in fake_patients.values() if p["owner_doctor_id"] == scoped_id]

    sprint3_client = TestClient(sprint3_app)
    headers_a = {"Authorization": f"Bearer {doc_a.access_token}"}
    headers_b = {"Authorization": f"Bearer {doc_b.access_token}"}
    headers_admin = {"Authorization": f"Bearer {admin.access_token}"}

    # Unauthenticated -> 401
    assert sprint3_client.get("/patients/101").status_code == 401
    assert sprint3_client.get("/patients").status_code == 401

    # Owner -> 200; Cross-account -> 403; Admin -> 200
    assert sprint3_client.get("/patients/101", headers=headers_a).status_code == 200
    assert sprint3_client.get("/patients/101", headers=headers_b).status_code == 403
    assert sprint3_client.get("/patients/101", headers=headers_admin).status_code == 200

    # List scoping
    list_a = sprint3_client.get("/patients", headers=headers_a)
    assert list_a.status_code == 200
    assert [p["id"] for p in list_a.json()] == [101]

    assert (
        sprint3_client.get(
            f"/patients?doctor_id={doc_a.doctor.id}", headers=headers_b
        ).status_code
        == 403
    )

    list_admin = sprint3_client.get("/patients", headers=headers_admin)
    assert list_admin.status_code == 200
    assert len(list_admin.json()) == 2
