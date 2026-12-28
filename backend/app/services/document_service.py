import sqlite3
import json

from datetime import datetime
from uuid import uuid4
from pydantic import ValidationError

from app.db.database import (
    db_session,
    utc_now_iso
)

from app.schemas.document import (
    DocumentCreate,
    DocumentDetailView,
    DocumentDoctorSnapshot,
    DocumentListItem,
    DocumentSnapshot,
    DocumentResponse,
    PrescriptionItemCreate,
)
from app.schemas.patient import PatientResponse

from fastapi import HTTPException

from app.schemas.auth import DoctorProfile
from app.core.classification_scores import parse_stored_scores

def _get_validated_analysis(
    conn: sqlite3.Connection,
    analysis_id: int,
    current_doctor: DoctorProfile
) -> sqlite3.Row:

    if current_doctor.role != "doctor" or not current_doctor.is_active:

        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    analysis = conn.execute(
        """
        SELECT
            a.id AS analysis_id,
            a.patient_id,
            a.doctor_id,
            a.analyzed_at,
            a.predicted_grade,
            a.confidence,
            a.validated_grade,
            a.validated_at,
            a.model_version,
            a.scores_json,

            p.cin AS patient_cin,
            p.full_name AS patient_name,

            d.full_name AS doctor_name,
            d.specialty AS doctor_specialty,
            d.role AS doctor_role,
            d.is_active AS doctor_is_active

        FROM analyses a

        JOIN patients p ON p.id = a.patient_id

        JOIN doctors d ON d.id = a.doctor_id

        WHERE a.id = ?
        AND a.doctor_id = ?
        """,
        (
            analysis_id,
            current_doctor.id
        )
    ).fetchone()

    if analysis is None:

        raise HTTPException(
            status_code=404,
            detail="Analysis not found"
        )

    if analysis["doctor_role"] != "doctor" or not analysis["doctor_is_active"]:

        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    if (
        analysis["validated_grade"] is None
        or analysis["validated_at"] is None
    ):

        raise HTTPException(
            status_code=409,
            detail="Analysis must be medically validated"
        )

    return analysis

def _parse_scores(
    raw_scores: str | None
) -> list[float] | None:

    try:
        return parse_stored_scores(raw_scores)

    except (ValueError, TypeError):

        raise HTTPException(
            status_code=500,
            detail="Stored analysis scores are invalid"
        ) from None

def _build_document_snapshot(
    analysis: sqlite3.Row,
    data: DocumentCreate,
    *,
    draft: bool = False
) -> DocumentSnapshot:

    issued_at = datetime.fromisoformat(
        utc_now_iso()
    )

    prefix = (
        "ORD"
        if data.document_type == "prescription"
        else "RPT"
    )

    reference = (
        "BROUILLON"
        if draft
        else f"{prefix}-{issued_at.year}-{uuid4().hex.upper()}"
        )

    scores = _parse_scores(
        analysis["scores_json"]
    )

    try:

        return DocumentSnapshot(
            reference=reference,
            document_type=data.document_type,
            issued_at=issued_at,

            patient={
                "id": analysis["patient_id"],
                "cin": analysis["patient_cin"],
                "full_name": analysis["patient_name"]
            },

            doctor={
                "id": analysis["doctor_id"],
                "full_name": analysis["doctor_name"],
                "specialty": analysis["doctor_specialty"]
            },

            analysis={
                "id": analysis["analysis_id"],
                "analyzed_at": analysis["analyzed_at"],
                "predicted_grade": analysis["predicted_grade"],
                "confidence": analysis["confidence"],
                "validated_grade": analysis["validated_grade"],
                "validated_at": analysis["validated_at"],
                "model_version": analysis["model_version"],
                "scores": scores
            },

            diagnosis_note=data.diagnosis_note,
            recommendations=data.recommendations,
            follow_up_date=data.follow_up_date,
            items=data.items
        )

    except ValidationError:

        raise HTTPException(
            status_code=500,
            detail="Stored document information is invalid"
        ) from None

def create_document(
    data: DocumentCreate,
    current_doctor: DoctorProfile
) -> DocumentResponse:

    with db_session() as conn:

        conn.execute("BEGIN IMMEDIATE")

        analysis = _get_validated_analysis(
            conn,
            data.analysis_id,
            current_doctor
        )

        snapshot = _build_document_snapshot(
            analysis,
            data
        )

        now = snapshot.issued_at.isoformat()

        follow_up_date = (
            snapshot.follow_up_date.isoformat()
            if snapshot.follow_up_date is not None
            else None
        )

        cursor = conn.execute(
            """
            INSERT INTO prescriptions (
                reference,
                patient_id,
                doctor_id,
                analysis_id,
                document_type,
                snapshot_json,
                diagnosis_note,
                recommendations,
                follow_up_date,
                status,
                created_at,
                updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                snapshot.reference,
                snapshot.patient.id,
                snapshot.doctor.id,
                snapshot.analysis.id,
                snapshot.document_type,
                snapshot.model_dump_json(),
                snapshot.diagnosis_note,
                snapshot.recommendations,
                follow_up_date,
                "active",
                now,
                now
            )
        )

        document_id = cursor.lastrowid

        if snapshot.items:

            conn.executemany(
                """
                INSERT INTO prescription_items (
                    prescription_id,
                    item_name,
                    dosage,
                    frequency,
                    duration,
                    instructions
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        document_id,
                        item.item_name,
                        item.dosage,
                        item.frequency,
                        item.duration,
                        item.instructions
                    )
                    for item in snapshot.items
                ]
            )

        return DocumentResponse(
            id=document_id,
            status="active",
            snapshot=snapshot
        )

def get_document_by_id(
    document_id: int,
    current_doctor: DoctorProfile
) -> DocumentResponse:

    if current_doctor.role != "doctor" or not current_doctor.is_active:

        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    with db_session() as conn:

        document = conn.execute(
            """
            SELECT
                p.id,
                p.reference,
                p.patient_id,
                p.doctor_id,
                p.analysis_id,
                p.document_type,
                p.snapshot_json,
                p.status,

                d.role AS doctor_role,
                d.is_active AS doctor_is_active

            FROM prescriptions p

            JOIN doctors d ON d.id = p.doctor_id

            WHERE p.id = ?
            AND p.doctor_id = ?
            """,
            (
                document_id,
                current_doctor.id
            )
        ).fetchone()

        if document is None:

            raise HTTPException(
                status_code=404,
                detail="Document not found"
            )

        if (
            document["doctor_role"] != "doctor"
            or not document["doctor_is_active"]
        ):

            raise HTTPException(
                status_code=403,
                detail="Access denied"
            )

        if document["snapshot_json"] is None:

            raise HTTPException(
                status_code=409,
                detail="Document has no issuance snapshot"
            )

        try:

            snapshot = DocumentSnapshot.model_validate_json(
                document["snapshot_json"]
            )

            if (
                snapshot.reference != document["reference"]
                or snapshot.patient.id != document["patient_id"]
                or snapshot.doctor.id != document["doctor_id"]
                or snapshot.document_type != document["document_type"]
                or (
                    document["analysis_id"] is not None
                    and snapshot.analysis.id != document["analysis_id"]
                )
            ):

                raise ValueError(
                    "Document snapshot does not match metadata"
                )

            return DocumentResponse(
                id=document["id"],
                status=document["status"],
                snapshot=snapshot
            )

        except (ValidationError, ValueError, TypeError):

            raise HTTPException(
                status_code=500,
                detail="Stored document information is invalid"
            ) from None

def create_preview_snapshot(
    data: DocumentCreate,
    current_doctor: DoctorProfile
) -> DocumentSnapshot:

    with db_session() as conn:

        conn.execute("PRAGMA query_only = ON")

        analysis = _get_validated_analysis(
            conn,
            data.analysis_id,
            current_doctor
        )

        return _build_document_snapshot(
            analysis,
            data,
            draft=True
        )


def list_documents(
    current_doctor: DoctorProfile,
    cin: str | None = None
) -> list[DocumentListItem]:

    if current_doctor.role not in {"doctor", "admin"} or not current_doctor.is_active:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    conditions = ["1 = 1"]
    params: list[object] = []

    if current_doctor.role == "doctor":
        conditions.append("pr.doctor_id = ?")
        params.append(current_doctor.id)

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

    where_sql = " AND ".join(conditions)

    with db_session() as conn:
        rows = conn.execute(
            f"""
            SELECT
                pr.id,
                pr.reference,
                pr.document_type,
                pr.status,
                pr.created_at,
                pr.analysis_id,
                pr.diagnosis_note,
                pr.snapshot_json IS NOT NULL AS has_snapshot,
                p.id AS patient_id,
                p.cin AS patient_cin,
                p.full_name AS patient_name,
                d.full_name AS doctor_name,
                d.specialty AS doctor_specialty,
                a.predicted_grade,
                a.validated_grade,
                (
                    SELECT COUNT(*)
                    FROM prescription_items pi
                    WHERE pi.prescription_id = pr.id
                ) AS items_count
            FROM prescriptions pr
            JOIN patients p ON p.id = pr.patient_id
            JOIN doctors d ON d.id = pr.doctor_id
            LEFT JOIN analyses a ON a.id = pr.analysis_id
            WHERE {where_sql}
            ORDER BY pr.created_at DESC, pr.id DESC
            """,
            params
        ).fetchall()

        results: list[DocumentListItem] = []
        for row in rows:
            results.append(
                DocumentListItem(
                    id=row["id"],
                    reference=row["reference"],
                    document_type=row["document_type"],
                    status=row["status"],
                    created_at=row["created_at"],
                    patient=PatientResponse(
                        id=row["patient_id"],
                        cin=row["patient_cin"],
                        full_name=row["patient_name"],
                    ),
                    doctor_name=row["doctor_name"],
                    doctor_specialty=row["doctor_specialty"],
                    analysis_id=row["analysis_id"],
                    predicted_grade=row["predicted_grade"],
                    validated_grade=row["validated_grade"],
                    diagnosis_note=row["diagnosis_note"],
                    items_count=row["items_count"],
                    has_snapshot=bool(row["has_snapshot"]),
                )
            )
        return results


def get_document_detail_view(
    document_id: int,
    current_doctor: DoctorProfile
) -> DocumentDetailView:

    if current_doctor.role not in {"doctor", "admin"} or not current_doctor.is_active:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    conditions = ["pr.id = ?"]
    params: list[object] = [document_id]

    if current_doctor.role == "doctor":
        conditions.append("pr.doctor_id = ?")
        params.append(current_doctor.id)

    where_sql = " AND ".join(conditions)

    with db_session() as conn:
        row = conn.execute(
            f"""
            SELECT
                pr.id,
                pr.reference,
                pr.document_type,
                pr.status,
                pr.snapshot_json,
                pr.diagnosis_note,
                pr.recommendations,
                pr.follow_up_date,
                pr.created_at,
                pr.analysis_id,
                p.id AS patient_id,
                p.cin AS patient_cin,
                p.full_name AS patient_name,
                d.id AS doctor_id,
                d.full_name AS doctor_name,
                d.specialty AS doctor_specialty,
                a.analyzed_at,
                a.predicted_grade,
                a.validated_grade
            FROM prescriptions pr
            JOIN patients p ON p.id = pr.patient_id
            JOIN doctors d ON d.id = pr.doctor_id
            LEFT JOIN analyses a ON a.id = pr.analysis_id
            WHERE {where_sql}
            """,
            params
        ).fetchone()

        if row is None:
            raise HTTPException(
                status_code=404,
                detail="Document not found"
            )

        if row["snapshot_json"] is not None:
            try:
                snap = DocumentSnapshot.model_validate_json(row["snapshot_json"])
                return DocumentDetailView(
                    id=row["id"],
                    reference=snap.reference,
                    document_type=snap.document_type,
                    status=row["status"],
                    issued_at=snap.issued_at,
                    patient=snap.patient,
                    doctor=snap.doctor,
                    analysis_id=snap.analysis.id,
                    analyzed_at=snap.analysis.analyzed_at,
                    predicted_grade=snap.analysis.predicted_grade,
                    validated_grade=snap.analysis.validated_grade,
                    diagnosis_note=snap.diagnosis_note,
                    recommendations=snap.recommendations,
                    follow_up_date=snap.follow_up_date,
                    items=snap.items,
                    has_snapshot=True,
                )
            except (ValidationError, ValueError, TypeError):
                pass

        item_rows = conn.execute(
            """
            SELECT
                item_name,
                dosage,
                frequency,
                duration,
                instructions
            FROM prescription_items
            WHERE prescription_id = ?
            ORDER BY id
            """,
            (row["id"],)
        ).fetchall()

        items = [
            PrescriptionItemCreate(**dict(item_row))
            for item_row in item_rows
        ]

        return DocumentDetailView(
            id=row["id"],
            reference=row["reference"],
            document_type=row["document_type"],
            status=row["status"],
            issued_at=row["created_at"],
            patient=PatientResponse(
                id=row["patient_id"],
                cin=row["patient_cin"],
                full_name=row["patient_name"],
            ),
            doctor=DocumentDoctorSnapshot(
                id=row["doctor_id"],
                full_name=row["doctor_name"],
                specialty=row["doctor_specialty"],
            ),
            analysis_id=row["analysis_id"],
            analyzed_at=row["analyzed_at"],
            predicted_grade=row["predicted_grade"],
            validated_grade=row["validated_grade"],
            diagnosis_note=row["diagnosis_note"],
            recommendations=row["recommendations"],
            follow_up_date=row["follow_up_date"],
            items=items,
            has_snapshot=False,
        )

