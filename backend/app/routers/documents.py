from fastapi import (
    APIRouter,
    Depends,
    Path,
    status
)
from fastapi import Response, HTTPException

from app.services.document_service import create_preview_snapshot

from app.services.pdf_service import render_document_pdf

from app.core.dependencies import get_current_doctor

from app.schemas.auth import DoctorProfile

from app.schemas.document import (
    DocumentCreate,
    DocumentDetailView,
    DocumentListItem,
    DocumentResponse
)

from app.services.document_service import (
    create_document,
    get_document_by_id,
    get_document_detail_view,
    list_documents,
)


router = APIRouter(
    prefix="/documents",
    tags=["Documents"]
)

PDF_RESPONSES = {
    200: {
        "description": "PDF document",
        "content": {
            "application/pdf": {
                "schema": {
                    "type": "string",
                    "format": "binary"
                }
            }
        }
    }
}


def _pdf_response(
    pdf_bytes: bytes,
    filename: str,
    *,
    inline: bool = False
) -> Response:

    disposition = (
        "inline" if inline else "attachment"
    )

    return Response(
        content=pdf_bytes,

        media_type="application/pdf",

        headers={
            "Content-Disposition": (
                f'{disposition}; filename="{filename}"'
            ),
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff"
        }
    )

@router.get(
    "",
    response_model=list[DocumentListItem]
)
def retrieve_documents_list(
    cin: str | None = None,
    current_doctor: DoctorProfile = Depends(
        get_current_doctor
    )
) -> list[DocumentListItem]:

    return list_documents(
        current_doctor=current_doctor,
        cin=cin
    )


@router.get(
    "/detail/{document_id}",
    response_model=DocumentDetailView
)
def retrieve_document_detail_view(
    document_id: int = Path(..., gt=0),
    current_doctor: DoctorProfile = Depends(
        get_current_doctor
    )
) -> DocumentDetailView:

    return get_document_detail_view(
        document_id=document_id,
        current_doctor=current_doctor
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

@router.post(
    "/preview",
    response_class=Response,
    responses=PDF_RESPONSES
)
def preview_document(
    data: DocumentCreate,

    current_doctor: DoctorProfile = Depends(
        get_current_doctor
    )
) -> Response:

    snapshot = create_preview_snapshot(
        data=data,
        current_doctor=current_doctor
    )

    pdf_bytes = render_document_pdf(
        snapshot,
        draft=True
    )

    return _pdf_response(
        pdf_bytes,
        filename="sweeteyes-brouillon.pdf",
        inline=True
    )

@router.get(
    "/{document_id}/pdf",
    response_class=Response,
    responses=PDF_RESPONSES
)
def download_document_pdf(
    document_id: int = Path(..., gt=0),

    current_doctor: DoctorProfile = Depends(
        get_current_doctor
    )
) -> Response:

    document = get_document_by_id(
        document_id=document_id,
        current_doctor=current_doctor
    )

    if document.status == "cancelled":

        raise HTTPException(
            status_code=409,
            detail="Cancelled document cannot be downloaded"
        )

    pdf_bytes = render_document_pdf(
        document.snapshot
    )

    return _pdf_response(
        pdf_bytes,
        filename=f"sweeteyes-document-{document_id}.pdf"
    )