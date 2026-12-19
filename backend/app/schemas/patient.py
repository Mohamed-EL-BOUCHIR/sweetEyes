from datetime import datetime

from pydantic import BaseModel, Field


class PatientResponse(BaseModel):
    id: int
    cne: str
    full_name: str


class AnalysisHistoryItem(BaseModel):
    id: int
    analyzed_at: datetime

    predicted_grade: int = Field(ge=0, le=4)
    confidence: float = Field(ge=0.0, le=1.0)

    validated_grade: int | None = Field(
        default=None,
        ge=0,
        le=4
    )

    validated_at: datetime | None = None
    model_version: str
    notes: str | None = None


class PatientHistoryResponse(BaseModel):
    patient: PatientResponse
    total_analyses: int = Field(ge=0)
    analyses: list[AnalysisHistoryItem]
