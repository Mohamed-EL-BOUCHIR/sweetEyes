from fastapi import APIRouter, Depends

from app.core.dependencies import get_bearer_token, get_current_doctor
from app.schemas.auth import (
    DoctorProfile,
    LoginRequest,
    LoginResponse,
    LogoutResponse,
)
from app.services.auth_service import authenticate_doctor, revoke_session

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest) -> LoginResponse:
    """Authenticate a doctor and return an expiring Bearer session token."""
    return authenticate_doctor(payload.email, payload.password)


@router.post("/logout", response_model=LogoutResponse)
def logout(
    token: str = Depends(get_bearer_token),
    current_doctor: DoctorProfile = Depends(get_current_doctor),
) -> LogoutResponse:
    """Revoke the current doctor's active session token."""
    revoke_session(token)
    return LogoutResponse(message=f"Logged out {current_doctor.email}")


@router.get("/me", response_model=DoctorProfile)
def me(current_doctor: DoctorProfile = Depends(get_current_doctor)) -> DoctorProfile:
    """Return the authenticated doctor's profile."""
    return current_doctor
