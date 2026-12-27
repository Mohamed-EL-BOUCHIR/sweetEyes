from pydantic import BaseModel, Field


class GradeDistributionItem(BaseModel):

    grade: int = Field(ge=0, le=4)

    count: int = Field(ge=0)


class DashboardStatsResponse(BaseModel):

    total_analyses: int = Field(ge=0)

    validated_analyses: int = Field(ge=0)

    pending_analyses: int = Field(ge=0)

    grade_distribution: list[GradeDistributionItem] = Field(
        min_length=5,
        max_length=5
    )
