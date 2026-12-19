from fastapi import APIRouter, Depends, Response, status

from app.core.dependencies import get_current_doctor
from app.schemas.auth import DoctorProfile
from app.schemas.patient import (
    PatientCreate,
    PatientResponse,
    PatientHistoryResponse
)
from app.services.patient_service import (
    register_patient,
    get_patient_history,
    get_patient_by_cne
)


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



@router.post(
    "",
    response_model=PatientResponse,
    status_code=status.HTTP_201_CREATED,
    responses={
        200: {
            "model": PatientResponse,
            "description": "Existing patient returned"
        }
    }
)
def create_patient(
    data: PatientCreate,
    response: Response,
    current_doctor: DoctorProfile = Depends(get_current_doctor)
) -> PatientResponse:

    patient, created = register_patient(
        data=data,
        current_doctor=current_doctor
    )

    if not created:
        response.status_code = status.HTTP_200_OK

    return patient


@router.get(
    "/by-cne/{cne}",
    response_model=PatientResponse
)
def retrieve_patient(
    cne: str,
    current_doctor: DoctorProfile = Depends(get_current_doctor)
) -> PatientResponse:

    return get_patient_by_cne(
        cne=cne,
        current_doctor=current_doctor
    )