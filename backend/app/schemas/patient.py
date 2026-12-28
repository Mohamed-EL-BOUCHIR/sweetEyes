from datetime import datetime

from pydantic import BaseModel, Field
from pydantic import BaseModel, Field, field_validator


class PatientResponse(BaseModel):
    id: int
    cin: str
    full_name: str


class PatientDirectoryItem(BaseModel):
    id: int
    cin: str
    full_name: str
    total_analyses: int = Field(default=0, ge=0)
    pending_analyses: int = Field(default=0, ge=0)
    total_documents: int = Field(default=0, ge=0)
    last_activity_at: datetime | None = None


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



class PatientCreate(BaseModel):
    cin: str = Field(min_length=1, max_length=32)
    full_name: str = Field(min_length=1, max_length=200)

    @field_validator("cin", mode="before")
    @classmethod
    def normalize_cin(cls, value):

        if not isinstance(value, str):
            raise ValueError("CIN must be a string")

        value = value.strip().upper()

        if not value.isascii() or not value.isalnum():
            raise ValueError("Invalid CIN format")

        return value

    @field_validator("full_name", mode="before")
    @classmethod
    def normalize_name(cls, value):

        if not isinstance(value, str):
            raise ValueError("Name must be a string")

        return " ".join(value.split())
