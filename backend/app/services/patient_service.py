from fastapi import HTTPException

from app.db.database import db_session, utc_now_iso
from app.schemas.auth import DoctorProfile
from app.schemas.patient import (
    PatientCreate,
    PatientDirectoryItem,
    PatientResponse,
    AnalysisHistoryItem,
    PatientHistoryResponse,
)


def list_patients(
    current_doctor: DoctorProfile
) -> list[PatientDirectoryItem]:

    if current_doctor.role not in {"doctor", "admin"}:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    with db_session() as conn:
        if current_doctor.role == "admin":
            rows = conn.execute(
                """
                SELECT
                    p.id,
                    p.cin,
                    p.full_name,
                    (
                        SELECT COUNT(*)
                        FROM analyses a
                        WHERE a.patient_id = p.id
                    ) AS total_analyses,
                    (
                        SELECT COUNT(*)
                        FROM analyses a
                        WHERE a.patient_id = p.id
                        AND a.validated_grade IS NULL
                    ) AS pending_analyses,
                    (
                        SELECT COUNT(*)
                        FROM prescriptions pr
                        WHERE pr.patient_id = p.id
                    ) AS total_documents,
                    COALESCE(
                        (
                            SELECT MAX(a.analyzed_at)
                            FROM analyses a
                            WHERE a.patient_id = p.id
                        ),
                        p.updated_at,
                        p.created_at
                    ) AS last_activity_at
                FROM patients p
                ORDER BY last_activity_at DESC, p.id DESC
                """
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT
                    p.id,
                    p.cin,
                    p.full_name,
                    (
                        SELECT COUNT(*)
                        FROM analyses a
                        WHERE a.patient_id = p.id
                        AND a.doctor_id = ?
                    ) AS total_analyses,
                    (
                        SELECT COUNT(*)
                        FROM analyses a
                        WHERE a.patient_id = p.id
                        AND a.doctor_id = ?
                        AND a.validated_grade IS NULL
                    ) AS pending_analyses,
                    (
                        SELECT COUNT(*)
                        FROM prescriptions pr
                        WHERE pr.patient_id = p.id
                        AND pr.doctor_id = ?
                    ) AS total_documents,
                    COALESCE(
                        (
                            SELECT MAX(a.analyzed_at)
                            FROM analyses a
                            WHERE a.patient_id = p.id
                            AND a.doctor_id = ?
                        ),
                        p.updated_at,
                        p.created_at
                    ) AS last_activity_at
                FROM patients p
                WHERE p.created_by_doctor_id = ?
                OR EXISTS (
                    SELECT 1
                    FROM analyses a
                    WHERE a.patient_id = p.id
                    AND a.doctor_id = ?
                )
                ORDER BY last_activity_at DESC, p.id DESC
                """,
                (
                    current_doctor.id,
                    current_doctor.id,
                    current_doctor.id,
                    current_doctor.id,
                    current_doctor.id,
                    current_doctor.id,
                )
            ).fetchall()

        return [
            PatientDirectoryItem(**dict(row))
            for row in rows
        ]


def get_patient_history(
    cin: str,
    current_doctor: DoctorProfile
) -> PatientHistoryResponse:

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

    if current_doctor.role not in {"doctor", "admin"}:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    with db_session() as conn:

        if current_doctor.role == "admin":

            patient = conn.execute(
                """
                SELECT id, cin, full_name
                FROM patients
                WHERE cin = ?
                """,
                (normalized_cin,)
            ).fetchone()

        else:

            patient = conn.execute(
                """
                SELECT p.id, p.cin, p.full_name
                FROM patients p
                WHERE p.cin = ?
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
                    normalized_cin,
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

def _find_authorized_patient(conn, cin, current_doctor):

    if current_doctor.role == "admin":

        return conn.execute(
            """
            SELECT id, cin, full_name
            FROM patients
            WHERE cin = ?
            """,
            (cin,)
        ).fetchone()

    if current_doctor.role != "doctor":
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    return conn.execute(
        """
        SELECT p.id, p.cin, p.full_name
        FROM patients p
        WHERE p.cin = ?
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
            cin,
            current_doctor.id,
            current_doctor.id
        )
    ).fetchone()


def get_patient_by_cin(
    cin: str,
    current_doctor: DoctorProfile
) -> PatientResponse:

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

    with db_session() as conn:

        patient = _find_authorized_patient(
            conn,
            normalized_cin,
            current_doctor
        )

        if patient is None:
            raise HTTPException(
                status_code=404,
                detail="Patient not found"
            )

        return PatientResponse(**dict(patient))


def register_patient(
    data: PatientCreate,
    current_doctor: DoctorProfile
) -> tuple[PatientResponse, bool]:

    if current_doctor.role not in {"doctor", "admin"}:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    now = utc_now_iso()

    with db_session() as conn:

        cursor = conn.execute(
            """
            INSERT INTO patients (
                cin,
                full_name,
                created_by_doctor_id,
                created_at,
                updated_at
            )
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(cin) DO NOTHING
            """,
            (
                data.cin,
                data.full_name,
                current_doctor.id,
                now,
                now
            )
        )

        created = cursor.rowcount == 1

        patient = _find_authorized_patient(
            conn,
            data.cin,
            current_doctor
        )

        if patient is None:
            raise HTTPException(
                status_code=409,
                detail="Patient registration could not be completed"
            )

        existing_name = " ".join(
            patient["full_name"].split()
        ).casefold()

        if existing_name != data.full_name.casefold():
            raise HTTPException(
                status_code=409,
                detail="Patient name does not match existing record"
            )

        return PatientResponse(**dict(patient)), created