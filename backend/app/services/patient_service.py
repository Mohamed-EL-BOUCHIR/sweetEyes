from fastapi import HTTPException

from app.db.database import db_session
from app.schemas.auth import DoctorProfile
from app.schemas.patient import (
    PatientResponse,
    AnalysisHistoryItem,
    PatientHistoryResponse,
)


def get_patient_history(
    cne: str,
    current_doctor: DoctorProfile
) -> PatientHistoryResponse:

    normalized_cne = cne.strip().upper()

    if (
        not normalized_cne
        or not normalized_cne.isascii()
        or not normalized_cne.isalnum()
        or len(normalized_cne) > 32
    ):
        raise HTTPException(
            status_code=422,
            detail="Invalid CNE format"
        )

    if current_doctor.role not in {"doctor", "admin"}:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    with db_session() as conn:

        if current_doctor.role == "admin":

            patient = conn.execute(
                """
                SELECT id, cne, full_name
                FROM patients
                WHERE cne = ?
                """,
                (normalized_cne,)
            ).fetchone()

        else:

            patient = conn.execute(
                """
                SELECT p.id, p.cne, p.full_name
                FROM patients p
                WHERE p.cne = ?
                AND (
                    p.created_by_doctor_id = ?
                    OR EXISTS (
                        SELECT 1
                        FROM analyses a
                        WHERE a.patient_id = p.id
                        AND a.doctor_id = ?
                    )
                )
                """,
                (
                    normalized_cne,
                    current_doctor.id,
                    current_doctor.id
                )
            ).fetchone()

        if patient is None:
            raise HTTPException(
                status_code=404,
                detail="Patient not found"
            )

        query = """
            SELECT
                id,
                analyzed_at,
                predicted_grade,
                confidence,
                validated_grade,
                validated_at,
                model_version,
                notes
            FROM analyses
            WHERE patient_id = ?
        """

        params = [patient["id"]]

        if current_doctor.role == "doctor":
            query += " AND doctor_id = ?"
            params.append(current_doctor.id)

        query += " ORDER BY analyzed_at DESC, id DESC"

        rows = conn.execute(query, params).fetchall()

        analyses = [
            AnalysisHistoryItem(**dict(row))
            for row in rows
        ]

        return PatientHistoryResponse(
            patient=PatientResponse(**dict(patient)),
            total_analyses=len(analyses),
            analyses=analyses
        )