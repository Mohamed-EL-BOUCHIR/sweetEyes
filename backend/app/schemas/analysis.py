from pydantic import BaseModel, Field, ConfigDict

from app.schemas.patient import (
    AnalysisHistoryItem,
    PatientResponse
)

from datetime import datetime
from typing import Literal

class AnalysisResponse(AnalysisHistoryItem):
    patient_id: int

class AnalysisCreateResponse(AnalysisResponse):
    scores: list[float] | None = Field(
        default=None,
        min_length=5,
        max_length=5
    )    


class AnalysisListItem(AnalysisResponse):
    patient: PatientResponse


class AnalysisListResponse(BaseModel):
    total: int = Field(ge=0)
    limit: int = Field(ge=1, le=100)
    offset: int = Field(ge=0)

    analyses: list[AnalysisListItem]


class PrescriptionSummary(BaseModel):
    id: int
    reference: str
    document_type: Literal["report", "prescription"]
    status: str
    created_at: datetime
    has_snapshot: bool


class AnalysisDetailResponse(AnalysisListItem):
    scores: list[float] | None = None
    prescriptions: list[PrescriptionSummary]

class AnalysisValidationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    validated_grade: int = Field(
        ge=0,
        le=4,
        strict=True
    )

    notes: str | None = Field(
        default=None,
        max_length=2000
    )