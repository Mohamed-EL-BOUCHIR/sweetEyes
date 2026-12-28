from datetime import date, datetime
from typing import Literal, Annotated
from app.schemas.patient import PatientResponse

from pydantic import (
    BaseModel,
    Field,
    ConfigDict,
    model_validator
)


class PrescriptionItemCreate(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    item_name: str = Field(
        min_length=1,
        max_length=200
    )

    dosage: str | None = Field(
        default=None,
        max_length=100
    )

    frequency: str | None = Field(
        default=None,
        max_length=100
    )

    duration: str | None = Field(
        default=None,
        max_length=100
    )

    instructions: str | None = Field(
        default=None,
        max_length=1000
    )


class DocumentCreate(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    analysis_id: int = Field(
        gt=0,
        strict=True
    )

    document_type: Literal["report", "prescription"]

    diagnosis_note: str | None = Field(
        default=None,
        max_length=2000
    )

    recommendations: str | None = Field(
        default=None,
        max_length=2000
    )

    follow_up_date: date | None = None

    items: list[PrescriptionItemCreate] = Field(
        default_factory=list,
        max_length=50
    )

    @model_validator(mode="after")
    def validate_document_type(self):

        if self.document_type == "prescription" and not self.items:
            raise ValueError(
                "A prescription must contain at least one item"
            )

        if self.document_type == "report" and self.items:
            raise ValueError(
                "A medical report cannot contain prescription items"
            )

        return self
    
class DocumentDoctorSnapshot(BaseModel):

    id: int
    full_name: str
    specialty: str    

class DocumentAnalysisSnapshot(BaseModel):

    id: int

    analyzed_at: datetime

    predicted_grade: int = Field(
        ge=0,
        le=4
    )

    confidence: float = Field(
        ge=0.0,
        le=1.0
    )

    validated_grade: int = Field(
        ge=0,
        le=4
    )

    validated_at: datetime

    model_version: str

    scores: list[
        Annotated[float, Field(ge=0.0, le=1.0)]
    ] | None = Field(
        default=None,
        min_length=5,
        max_length=5
    )

class DocumentSnapshot(BaseModel):

    schema_version: Literal[1] = 1

    reference: str

    document_type: Literal["report", "prescription"]

    issued_at: datetime

    patient: PatientResponse

    doctor: DocumentDoctorSnapshot

    analysis: DocumentAnalysisSnapshot

    diagnosis_note: str | None = None

    recommendations: str | None = None

    follow_up_date: date | None = None

    items: list[PrescriptionItemCreate] = Field(
        default_factory=list
    )

class DocumentResponse(BaseModel):

    id: int

    status: Literal[
        "active",
        "completed",
        "cancelled"
    ]

    snapshot: DocumentSnapshot


class DocumentListItem(BaseModel):
    id: int
    reference: str
    document_type: Literal["report", "prescription"]
    status: Literal["active", "completed", "cancelled"]
    created_at: datetime
    patient: PatientResponse
    doctor_name: str
    doctor_specialty: str
    analysis_id: int | None = None
    predicted_grade: int | None = None
    validated_grade: int | None = None
    diagnosis_note: str | None = None
    items_count: int = 0
    has_snapshot: bool = False


class DocumentDetailView(BaseModel):
    id: int
    reference: str
    document_type: Literal["report", "prescription"]
    status: Literal["active", "completed", "cancelled"]
    issued_at: datetime
    patient: PatientResponse
    doctor: DocumentDoctorSnapshot
    analysis_id: int | None = None
    analyzed_at: datetime | None = None
    predicted_grade: int | None = None
    validated_grade: int | None = None
    diagnosis_note: str | None = None
    recommendations: str | None = None
    follow_up_date: date | None = None
    items: list[PrescriptionItemCreate] = Field(default_factory=list)
    has_snapshot: bool = False