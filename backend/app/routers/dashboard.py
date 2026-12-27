from fastapi import APIRouter, Depends, Response

from app.core.dependencies import get_current_doctor
from app.schemas.auth import DoctorProfile
from app.schemas.dashboard import DashboardStatsResponse
from app.services.dashboard_service import get_dashboard_stats


router = APIRouter(
    prefix="/dashboard",
    tags=["Dashboard"]
)


@router.get(
    "/stats",
    response_model=DashboardStatsResponse
)
def dashboard_statistics(
    response: Response,

    current_doctor: DoctorProfile = Depends(
        get_current_doctor
    )
) -> DashboardStatsResponse:

    response.headers["Cache-Control"] = "no-store"

    return get_dashboard_stats(
        current_doctor
    )
