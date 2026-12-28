from fastapi import APIRouter, Depends, Response, status

from app.core.dependencies import get_current_doctor
from app.schemas.auth import DoctorProfile
from app.schemas.patient import (
    PatientCreate,
    PatientDirectoryItem,
    PatientResponse,
    PatientHistoryResponse
)
from app.services.patient_service import (
    list_patients,
    register_patient,
    get_patient_history,
    get_patient_by_cin
)


router = APIRouter(
    prefix="/patients",
    tags=["Patients"]
)


@router.get(
    "",
    response_model=list[PatientDirectoryItem]
)
def get_patients_directory(
    current_doctor: DoctorProfile = Depends(get_current_doctor)
) -> list[PatientDirectoryItem]:

    return list_patients(
        current_doctor=current_doctor
    )


@router.get(
    "/{cin}/analyses",
    response_model=PatientHistoryResponse
)
def patient_history(
    cin: str,
    current_doctor: DoctorProfile = Depends(get_current_doctor)
) -> PatientHistoryResponse:

    return get_patient_history(
        cin=cin,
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
    "/by-cin/{cin}",
    response_model=PatientResponse
)
def retrieve_patient(
    cin: str,
    current_doctor: DoctorProfile = Depends(get_current_doctor)
) -> PatientResponse:

    return get_patient_by_cin(
        cin=cin,
        current_doctor=current_doctor
    )