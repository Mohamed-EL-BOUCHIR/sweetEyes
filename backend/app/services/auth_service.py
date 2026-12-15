from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status

from app.core.config import get_session_ttl_minutes
from app.core.security import (
    generate_session_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.db.database import db_session, utc_now_iso
from app.schemas.auth import DoctorProfile, LoginResponse


def _row_to_doctor_profile(row) -> DoctorProfile:
    return DoctorProfile(
        id=row["id"],
        email=row["email"],
        full_name=row["full_name"],
        specialty=row["specialty"],
        role=row["role"],
        is_active=bool(row["is_active"]),
    )


def create_doctor(
    email: str,
    password: str,
    full_name: str,
    specialty: str = "Ophthalmology",
    role: str = "doctor",
    is_active: bool = True,
) -> DoctorProfile:
    """Create a new doctor account with a hashed password."""
    normalized_email = email.strip().lower()
    password_hash = hash_password(password)
    with db_session() as conn:
        cursor = conn.execute(
            """
            INSERT INTO doctors (email, full_name, specialty, role, password_hash, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?);
            """,
            (
                normalized_email,
                full_name,
                specialty,
                role,
                password_hash,
                1 if is_active else 0,
                utc_now_iso(),
            ),
        )
        doctor_id = cursor.lastrowid
        row = conn.execute(
            "SELECT id, email, full_name, specialty, role, is_active FROM doctors WHERE id = ?;",
            (doctor_id,),
        ).fetchone()
    return _row_to_doctor_profile(row)


def authenticate_doctor(
    email: str,
    password: str,
    ttl_minutes: int | None = None,
) -> LoginResponse:
    """Validate doctor credentials and issue a time-limited session token."""
    normalized_email = email.strip().lower()
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT id, email, full_name, specialty, role, password_hash, is_active
            FROM doctors
            WHERE email = ?;
            """,
            (normalized_email,),
        ).fetchone()

        if row is None or not verify_password(password, row["password_hash"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if not row["is_active"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Doctor account is inactive",
            )

        ttl = ttl_minutes if ttl_minutes is not None else get_session_ttl_minutes()
        now = datetime.now(timezone.utc)
        expires_at = (now + timedelta(minutes=ttl)).isoformat()
        token = generate_session_token()
        token_hash = hash_token(token)

        conn.execute(
            """
            INSERT INTO sessions (token_hash, doctor_id, created_at, expires_at, revoked_at)
            VALUES (?, ?, ?, ?, NULL);
            """,
            (token_hash, row["id"], now.isoformat(), expires_at),
        )

    return LoginResponse(
        access_token=token,
        token_type="bearer",
        expires_at=expires_at,
        doctor=_row_to_doctor_profile(row),
    )


def get_doctor_by_token(token: str) -> DoctorProfile:
    """Resolve an active, non-expired, non-revoked session token to a doctor profile."""
    token_hash = hash_token(token)
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT
                s.expires_at,
                s.revoked_at,
                d.id,
                d.email,
                d.full_name,
                d.specialty,
                d.role,
                d.is_active
            FROM sessions s
            JOIN doctors d ON d.id = s.doctor_id
            WHERE s.token_hash = ?;
            """,
            (token_hash,),
        ).fetchone()

    if row is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if row["revoked_at"] is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been logged out",
            headers={"WWW-Authenticate": "Bearer"},
        )

    expires_at = datetime.fromisoformat(row["expires_at"])
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has expired",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not row["is_active"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Doctor account is inactive",
        )

    return _row_to_doctor_profile(row)


def revoke_session(token: str) -> None:
    """Revoke an active session token so it can no longer be used."""
    token_hash = hash_token(token)
    with db_session() as conn:
        conn.execute(
            """
            UPDATE sessions
            SET revoked_at = ?
            WHERE token_hash = ? AND revoked_at IS NULL;
            """,
            (utc_now_iso(), token_hash),
        )


def revoke_all_doctor_sessions(doctor_id: int) -> int:
    """Revoke all active sessions belonging to a given doctor account."""
    with db_session() as conn:
        cursor = conn.execute(
            """
            UPDATE sessions
            SET revoked_at = ?
            WHERE doctor_id = ? AND revoked_at IS NULL;
            """,
            (utc_now_iso(), doctor_id),
        )
        return cursor.rowcount
