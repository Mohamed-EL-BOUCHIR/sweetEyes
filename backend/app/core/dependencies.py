from typing import Callable

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.schemas.auth import DoctorProfile
from app.services.auth_service import get_doctor_by_token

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


def ensure_patient_record_access(
    current_doctor: DoctorProfile,
    owner_doctor_id: int,
) -> None:
    """Enforce ownership/role access control for patient records.

    Admins may access any patient record; standard doctors may only access
    records assigned to their own doctor account.
    """
    if current_doctor.role == "admin":
        return
    if current_doctor.id != owner_doctor_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this patient record",
        )
