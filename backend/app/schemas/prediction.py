import math
from typing import Annotated

from pydantic import BaseModel, Field, model_validator


Score = Annotated[
    float,
    Field(
        ge=0.0,
        le=1.0,
        strict=True,
        allow_inf_nan=False
    )
]


class PredictionResponse(BaseModel):

    grade: int = Field(ge=0, le=4)

    confidence: float = Field(ge=0.0, le=1.0)

    scores: list[Score] | None = Field(
        default=None,
        min_length=5,
        max_length=5
    )

    @model_validator(mode="after")
    def validate_score_consistency(self):

        if self.scores is None:
            return self

        if not math.isclose(
            sum(self.scores),
            1.0,
            rel_tol=1e-5,
            abs_tol=1e-6
        ):
            raise ValueError("Classification scores must sum to 1")

        if self.grade != self.scores.index(max(self.scores)):
            raise ValueError("Predicted grade does not match scores")

        if not math.isclose(
            self.confidence,
            self.scores[self.grade],
            rel_tol=1e-5,
            abs_tol=1e-6
        ):
            raise ValueError("Confidence does not match predicted grade score")

        return self