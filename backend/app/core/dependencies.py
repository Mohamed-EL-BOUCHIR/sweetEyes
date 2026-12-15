from typing import Callable

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.schemas.auth import DoctorProfile
from app.services.auth_service import get_doctor_by_token

ROLE_DOCTOR = "doctor"
ROLE_ADMIN = "admin"
VALID_ROLES = frozenset({ROLE_DOCTOR, ROLE_ADMIN})

bearer_scheme = HTTPBearer(auto_error=False)


def get_bearer_token(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> str:
    """Extract and validate the presence of a Bearer token from the Authorization header."""
    if (
        credentials is None
        or credentials.scheme.lower() != "bearer"
        or not credentials.credentials
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return credentials.credentials


def get_current_doctor(token: str = Depends(get_bearer_token)) -> DoctorProfile:
    """Resolve the currently authenticated doctor from the Bearer session token."""
    return get_doctor_by_token(token)


def require_roles(*allowed_roles: str) -> Callable[[DoctorProfile], DoctorProfile]:
    """Dependency factory enforcing role-based access control on protected endpoints."""

    def _role_guard(
        current_doctor: DoctorProfile = Depends(get_current_doctor),
    ) -> DoctorProfile:
        if current_doctor.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this resource",
            )
        return current_doctor

    return _role_guard


require_admin = require_roles(ROLE_ADMIN)


def ensure_patient_record_access(
    current_doctor: DoctorProfile,
    owner_doctor_id: int,
) -> None:
    """Enforce ownership/role access control for patient records.

    Admins may access any patient record; standard doctors may only access
    records assigned to their own doctor account.
    """
    if current_doctor.role == ROLE_ADMIN:
        return
    if current_doctor.id != owner_doctor_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this patient record",
        )


def ensure_doctor_account_access(
    current_doctor: DoctorProfile,
    target_doctor_id: int,
) -> None:
    """Enforce self-or-admin access control for doctor account resources."""
    if current_doctor.role == ROLE_ADMIN:
        return
    if current_doctor.id != target_doctor_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this doctor account",
        )


def get_accessible_doctor_id(
    current_doctor: DoctorProfile,
    requested_doctor_id: int | None = None,
) -> int | None:
    """Resolve the doctor ID scope for list/query endpoints in Sprint 3.

    Admins can query any requested doctor_id or all doctors (None).
    Standard doctors are restricted to their own ID and receive 403 if they
    request another doctor's scope.
    """
    if current_doctor.role == ROLE_ADMIN:
        return requested_doctor_id
    if requested_doctor_id is not None and requested_doctor_id != current_doctor.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to query another doctor's records",
        )
    return current_doctor.id
