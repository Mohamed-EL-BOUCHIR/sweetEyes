from fastapi import HTTPException

from app.db.database import db_session
from app.schemas.auth import DoctorProfile

from app.schemas.dashboard import (
    DashboardStatsResponse,
    GradeDistributionItem
)


def get_dashboard_stats(
    current_doctor: DoctorProfile
) -> DashboardStatsResponse:

    if (
        current_doctor.role != "doctor"
        or not current_doctor.is_active
    ):

        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    with db_session() as conn:

        rows = conn.execute(
            """
            SELECT
                predicted_grade,
                COUNT(*) AS analysis_count,
                COUNT(validated_grade) AS validated_count

            FROM analyses

            WHERE doctor_id = ?

            GROUP BY predicted_grade
            """,
            (current_doctor.id,)
        ).fetchall()

    distribution = [0] * 5

    validated_analyses = 0

    for row in rows:

        grade = row["predicted_grade"]

        distribution[grade] = row["analysis_count"]

        validated_analyses += row["validated_count"]

    total_analyses = sum(distribution)

    pending_analyses = (
        total_analyses - validated_analyses
    )

    return DashboardStatsResponse(
        total_analyses=total_analyses,

        validated_analyses=validated_analyses,

        pending_analyses=pending_analyses,

        grade_distribution=[
            GradeDistributionItem(
                grade=grade,
                count=count
            )
            for grade, count in enumerate(distribution)
        ]
    )
