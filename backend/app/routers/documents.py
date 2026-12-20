from fastapi import (
    APIRouter,
    Depends,
    Path,
    status
)

from app.core.dependencies import get_current_doctor

from app.schemas.auth import DoctorProfile

from app.schemas.document import (
    DocumentCreate,
    DocumentResponse
)

from app.services.document_service import (
    create_document,
    get_document_by_id
)


router = APIRouter(
    prefix="/documents",
    tags=["Documents"]
)


@router.post(
    "",
    response_model=DocumentResponse,
    status_code=status.HTTP_201_CREATED
)
def issue_document(
    data: DocumentCreate,
    current_doctor: DoctorProfile = Depends(
        get_current_doctor
    )
) -> DocumentResponse:

    return create_document(
        data=data,
        current_doctor=current_doctor
    )


@router.get(
    "/{document_id}",
    response_model=DocumentResponse
)
def retrieve_document(
    document_id: int = Path(..., gt=0),
    current_doctor: DoctorProfile = Depends(
        get_current_doctor
    )
) -> DocumentResponse:

    return get_document_by_id(
        document_id=document_id,
        current_doctor=current_doctor
    )