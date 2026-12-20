from fastapi import HTTPException

from app.db.database import db_session, utc_now_iso
from app.schemas.auth import DoctorProfile
from app.schemas.analysis import (
    AnalysisResponse,
    AnalysisListItem,
    AnalysisListResponse,
    AnalysisDetailResponse,
    PrescriptionSummary,
    AnalysisValidationRequest
)
from app.schemas.prediction import PredictionResponse
from app.schemas.patient import PatientResponse

from datetime import date
from typing import Literal

import json


MODEL_VERSION = "efficientnetb0_finetuned_patched.keras"


def _require_patient_access(
    conn,
    patient_id: int,
    current_doctor: DoctorProfile
):

    if current_doctor.role == "admin":

        patient = conn.execute(
            """
            SELECT id
            FROM patients
            WHERE id = ?
            """,
            (patient_id,)
        ).fetchone()

    elif current_doctor.role == "doctor":

        patient = conn.execute(
            """
            SELECT p.id
            FROM patients p
            WHERE p.id = ?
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
                patient_id,
                current_doctor.id,
                current_doctor.id
            )
        ).fetchone()

    else:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    if patient is None:
        raise HTTPException(
            status_code=404,
            detail="Patient not found"
        )


def verify_patient_access(
    patient_id: int,
    current_doctor: DoctorProfile
) -> None:

    with db_session() as conn:

        _require_patient_access(
            conn,
            patient_id,
            current_doctor
        )


def save_analysis(
    patient_id: int,
    prediction: PredictionResponse,
    current_doctor: DoctorProfile
) -> AnalysisResponse:

    now = utc_now_iso()

    with db_session() as conn:

        conn.execute("BEGIN IMMEDIATE")

        _require_patient_access(
            conn,
            patient_id,
            current_doctor
        )

        cursor = conn.execute(
            """
            INSERT INTO analyses (
                patient_id,
                doctor_id,
                analyzed_at,
                predicted_grade,
                confidence,
                model_version,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                patient_id,
                current_doctor.id,
                now,
                prediction.grade,
                prediction.confidence,
                MODEL_VERSION,
                now
            )
        )

        analysis = conn.execute(
            """
            SELECT
                id,
                patient_id,
                analyzed_at,
                predicted_grade,
                confidence,
                validated_grade,
                validated_at,
                model_version,
                notes
            FROM analyses
            WHERE id = ?
            """,
            (cursor.lastrowid,)
        ).fetchone()

        return AnalysisResponse(**dict(analysis))


def list_analyses(
    current_doctor: DoctorProfile,
    cin: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    predicted_grade: int | None = None,
    validated_grade: int | None = None,
    validation_status: Literal["pending", "validated"] | None = None,
    limit: int = 20,
    offset: int = 0
) -> AnalysisListResponse:

    conditions = ["1 = 1"]
    params = []

    # Access control

    if current_doctor.role == "doctor":

        conditions.append("a.doctor_id = ?")
        params.append(current_doctor.id)

    elif current_doctor.role != "admin":

        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    # Patient CIN filter

    if cin is not None:

        normalized_cin = cin.strip().upper()

        if (
            not normalized_cin
            or not normalized_cin.isascii()
            or not normalized_cin.isalnum()
            or len(normalized_cin) > 32
        ):
            raise HTTPException(
                status_code=422,
                detail="Invalid CIN format"
            )

        conditions.append("p.cin = ?")
        params.append(normalized_cin)

    # Date range validation

    if date_from and date_to and date_from > date_to:

        raise HTTPException(
            status_code=422,
            detail="Invalid date range"
        )

    if date_from is not None:

        conditions.append("substr(a.analyzed_at, 1, 10) >= ?")
        params.append(date_from.isoformat())

    if date_to is not None:

        conditions.append("substr(a.analyzed_at, 1, 10) <= ?")
        params.append(date_to.isoformat())

    # Grade filters

    if predicted_grade is not None:

        conditions.append("a.predicted_grade = ?")
        params.append(predicted_grade)

    if validated_grade is not None:

        conditions.append("a.validated_grade = ?")
        params.append(validated_grade)

    # Validation status filter

    if validation_status == "pending":

        conditions.append("a.validated_grade IS NULL")

    elif validation_status == "validated":

        conditions.append("a.validated_grade IS NOT NULL")

    # Build the shared query

    where_clause = " AND ".join(conditions)

    base_query = f"""
        FROM analyses a
        JOIN patients p ON p.id = a.patient_id
        WHERE {where_clause}
    """

    with db_session() as conn:

        conn.execute("BEGIN")

        total = conn.execute(
            f"SELECT COUNT(*) {base_query}",
            params
        ).fetchone()[0]

        rows = conn.execute(
            f"""
            SELECT
                a.id,
                a.patient_id,
                a.analyzed_at,
                a.predicted_grade,
                a.confidence,
                a.validated_grade,
                a.validated_at,
                a.model_version,
                a.notes,
                p.cin AS patient_cin,
                p.full_name AS patient_name

            {base_query}

            ORDER BY a.analyzed_at DESC, a.id DESC

            LIMIT ? OFFSET ?
            """,
            [*params, limit, offset]
        ).fetchall()

        analyses = []

        for row in rows:

            data = dict(row)

            patient = PatientResponse(
                id=data["patient_id"],
                cin=data.pop("patient_cin"),
                full_name=data.pop("patient_name")
            )

            analyses.append(
                AnalysisListItem(
                    **data,
                    patient=patient
                )
            )

        return AnalysisListResponse(
            total=total,
            limit=limit,
            offset=offset,
            analyses=analyses
        )


def get_analysis_by_id(
    analysis_id: int,
    current_doctor: DoctorProfile
) -> AnalysisDetailResponse:

    query = """
        SELECT
            a.id,
            a.patient_id,
            a.analyzed_at,
            a.predicted_grade,
            a.confidence,
            a.validated_grade,
            a.validated_at,
            a.model_version,
            a.notes,
            a.scores_json,
            p.cin AS patient_cin,
            p.full_name AS patient_name

        FROM analyses a

        JOIN patients p ON p.id = a.patient_id

        WHERE a.id = ?
    """

    params = [analysis_id]

    if current_doctor.role == "doctor":

        query += " AND a.doctor_id = ?"
        params.append(current_doctor.id)

    elif current_doctor.role != "admin":

        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    with db_session() as conn:

        conn.execute("BEGIN")

        analysis = conn.execute(
            query,
            params
        ).fetchone()

        if analysis is None:
            raise HTTPException(
                status_code=404,
                detail="Analysis not found"
            )

        data = dict(analysis)

        patient = PatientResponse(
            id=data["patient_id"],
            cin=data.pop("patient_cin"),
            full_name=data.pop("patient_name")
        )

        raw_scores = data.pop("scores_json")

        scores = None
        if raw_scores is not None:

            try:
                scores = json.loads(raw_scores)

                if (
                    not isinstance(scores, list)
                    or len(scores) != 5
                    or any(
                        type(score) not in (int, float)
                        or not 0 <= score <= 1
                        for score in scores
                    )
                ):
                    raise ValueError("Invalid classification scores")

            except (ValueError, TypeError):

                raise HTTPException(
                    status_code=500,
                    detail="Stored analysis scores are invalid"
                )

        prescription_query = """
            SELECT
                id,
                reference,
                document_type,
                status,
                created_at,
                snapshot_json IS NOT NULL AS has_snapshot

            FROM prescriptions

            WHERE analysis_id = ?
            AND patient_id = ?
        """

        prescription_params = [
            analysis_id,
            patient.id
        ]

        if current_doctor.role == "doctor":

            prescription_query += " AND doctor_id = ?"

            prescription_params.append(
                current_doctor.id
            )

        prescription_query += " ORDER BY created_at DESC, id DESC"

        prescription_rows = conn.execute(
            prescription_query,
            prescription_params
        ).fetchall()

        prescriptions = [
            PrescriptionSummary(**dict(row))
            for row in prescription_rows
        ]

        return AnalysisDetailResponse(
            **data,
            patient=patient,
            scores=scores,
            prescriptions=prescriptions
        )
def validate_analysis(
    analysis_id: int,
    data: AnalysisValidationRequest,
    current_doctor: DoctorProfile
) -> AnalysisResponse:

    if current_doctor.role != "doctor" or not current_doctor.is_active:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    with db_session() as conn:

        conn.execute("BEGIN IMMEDIATE")

        analysis = conn.execute(
            """
            SELECT id, notes
            FROM analyses
            WHERE id = ?
            AND doctor_id = ?
            """,
            (analysis_id, current_doctor.id)
        ).fetchone()

        if analysis is None:
            raise HTTPException(
                status_code=404,
                detail="Analysis not found"
            )

        prescription = conn.execute(
            """
            SELECT 1
            FROM prescriptions
            WHERE analysis_id = ?
            LIMIT 1
            """,
            (analysis_id,)
        ).fetchone()

        if prescription is not None:
            raise HTTPException(
                status_code=409,
                detail="Analysis already linked to a prescription"
            )

        notes = (
            data.notes
            if "notes" in data.model_fields_set
            else analysis["notes"]
        )

        conn.execute(
            """
            UPDATE analyses
            SET validated_grade = ?,
                validated_at = ?,
                notes = ?
            WHERE id = ?
            AND doctor_id = ?
            """,
            (
                data.validated_grade,
                utc_now_iso(),
                notes,
                analysis_id,
                current_doctor.id
            )
        )

        updated_analysis = conn.execute(
            """
            SELECT
                id,
                patient_id,
                analyzed_at,
                predicted_grade,
                confidence,
                validated_grade,
                validated_at,
                model_version,
                notes
            FROM analyses
            WHERE id = ?
            AND doctor_id = ?
            """,
            (analysis_id, current_doctor.id)
        ).fetchone()

        return AnalysisResponse(**dict(updated_analysis))    