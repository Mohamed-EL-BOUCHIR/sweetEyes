from fastapi import APIRouter, Depends

from app.core.dependencies import get_current_doctor
from app.schemas.auth import DoctorProfile
from app.schemas.patient import PatientHistoryResponse
from app.services.patient_service import get_patient_history


router = APIRouter(
    prefix="/patients",
    tags=["Patients"]
)


@router.get(
    "/{cne}/analyses",
    response_model=PatientHistoryResponse
)
def patient_history(
    cne: str,
    current_doctor: DoctorProfile = Depends(get_current_doctor)
) -> PatientHistoryResponse:

    return get_patient_history(
        cne=cne,
        current_doctor=current_doctor
    )