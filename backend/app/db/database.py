import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone

from app.core.config import (
    DEMO_DOCTOR_EMAIL,
    DEMO_DOCTOR_NAME,
    DEMO_DOCTOR_PASSWORD,
    DEMO_DOCTOR_SPECIALTY,
    get_database_path,
)
from app.core.security import hash_password


def utc_now_iso() -> str:
    """Return the current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection:
    """Open a SQLite connection with row access by column name and foreign keys enabled."""
    db_path = get_database_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session():
    """Context manager that commits on success, rolls back on error, and closes the connection."""
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def _migrate_prescriptions(
    conn: sqlite3.Connection
) -> None:

    columns = {
        row[1]
        for row in conn.execute(
            "PRAGMA table_info(prescriptions)"
        )
    }

    if "document_type" not in columns:

        conn.execute(
            """
            ALTER TABLE prescriptions
            ADD COLUMN document_type TEXT NOT NULL
            DEFAULT 'prescription'
            CHECK (
                document_type IN (
                    'prescription',
                    'report'
                )
            )
            """
        )

    if "snapshot_json" not in columns:

        conn.execute(
            """
            ALTER TABLE prescriptions
            ADD COLUMN snapshot_json TEXT NULL
            """
        )

def init_db() -> None:
    """Create the doctor accounts and session tables if they do not exist and seed the demo doctor."""
    with db_session() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS doctors (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                full_name TEXT NOT NULL,
                specialty TEXT NOT NULL DEFAULT 'Ophthalmology',
                role TEXT NOT NULL DEFAULT 'doctor',
                password_hash TEXT NOT NULL,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                token_hash TEXT UNIQUE NOT NULL,
                doctor_id INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                revoked_at TEXT NULL,
                FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
            );
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_sessions_doctor_id ON sessions(doctor_id);"
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS patients (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                cin TEXT UNIQUE NOT NULL,
                full_name TEXT NOT NULL,
                created_by_doctor_id INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (created_by_doctor_id) REFERENCES doctors(id)
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS analyses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                patient_id INTEGER NOT NULL,
                doctor_id INTEGER NOT NULL,
                analyzed_at TEXT NOT NULL,
                predicted_grade INTEGER NOT NULL CHECK (predicted_grade BETWEEN 0 AND 4),
                confidence REAL NOT NULL CHECK (confidence BETWEEN 0.0 AND 1.0),
                scores_json TEXT NULL,
                model_version TEXT NOT NULL,
                validated_grade INTEGER NULL CHECK (validated_grade BETWEEN 0 AND 4),
                validated_at TEXT NULL,
                notes TEXT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
                FOREIGN KEY (doctor_id) REFERENCES doctors(id)
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS prescriptions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                reference TEXT UNIQUE NOT NULL,
                patient_id INTEGER NOT NULL,
                doctor_id INTEGER NOT NULL,
                analysis_id INTEGER NULL,
                document_type TEXT NOT NULL DEFAULT 'prescription'
                    CHECK (document_type IN ('prescription', 'report')),
                snapshot_json TEXT NULL,
                diagnosis_note TEXT NULL,
                recommendations TEXT NULL,
                follow_up_date TEXT NULL,
                status TEXT NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active', 'completed', 'cancelled')),
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
                FOREIGN KEY (doctor_id) REFERENCES doctors(id),
                FOREIGN KEY (analysis_id) REFERENCES analyses(id) ON DELETE SET NULL
            );
            """
        )
        _migrate_prescriptions(conn)
        
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS prescription_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                prescription_id INTEGER NOT NULL,
                item_name TEXT NOT NULL,
                dosage TEXT NULL,
                frequency TEXT NULL,
                duration TEXT NULL,
                instructions TEXT NULL,
                FOREIGN KEY (prescription_id) REFERENCES prescriptions(id) ON DELETE CASCADE
            );
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_patients_cin ON patients(cin);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_analyses_patient_id ON analyses(patient_id);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_analyses_doctor_id ON analyses(doctor_id);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_prescriptions_patient_id ON prescriptions(patient_id);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_prescriptions_doctor_id ON prescriptions(doctor_id);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_prescriptions_analysis_id ON prescriptions(analysis_id);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_prescription_items_prescription_id ON prescription_items(prescription_id);"
        )

    seed_demo_doctor()
    seed_test_data()


DEFAULT_SEED_ACCOUNTS = [
    (
        "dr.souabni@sweeteyes.local",
        "Dr. Mohamed SOUABNI",
        "Ophthalmology",
        "doctor",
        "SouabniEyes2026!",
    ),
    (
        "dr.elbouchir@sweeteyes.local",
        "Dr. Mohamed EL BOUCHIR",
        "Chief of Ophthalmology",
        "admin",
        "ElBouchirEyes2026!",
    ),
    (
        "dr.berghabi@sweeteyes.local",
        "Dr. Yahya BERGHABI",
        "Retina Specialist",
        "doctor",
        "BerghabiEyes2026!",
    ),
    (
        "dr.jabrane@sweeteyes.local",
        "Dr. Amine JABRANE",
        "Endocrinology",
        "doctor",
        "JabraneEyes2026!",
    ),
]


def seed_demo_doctor() -> None:
    """Insert the fictitious demonstration and team doctor accounts if they do not exist."""
    accounts = list(DEFAULT_SEED_ACCOUNTS)
    demo_email = DEMO_DOCTOR_EMAIL.strip().lower()
    if all(email.strip().lower() != demo_email for email, *_ in accounts):
        accounts.append(
            (
                demo_email,
                DEMO_DOCTOR_NAME,
                DEMO_DOCTOR_SPECIALTY,
                "doctor",
                DEMO_DOCTOR_PASSWORD,
            )
        )

    with db_session() as conn:
        for email, full_name, specialty, role, password in accounts:
            normalized_email = email.strip().lower()
            existing = conn.execute(
                "SELECT id FROM doctors WHERE email = ?;",
                (normalized_email,),
            ).fetchone()
            if existing is None:
                conn.execute(
                    """
                    INSERT INTO doctors (email, full_name, specialty, role, password_hash, is_active, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        normalized_email,
                        full_name,
                        specialty,
                        role,
                        hash_password(password),
                        1,
                        utc_now_iso(),
                    ),
                )


FICTITIOUS_PATIENTS = [
    ("M130456789", "Salma BENALI", "dr.souabni@sweeteyes.local"),
    ("K145678901", "Youssef EL AMRANI", "dr.souabni@sweeteyes.local"),
    ("R123456780", "Khadija TAZI", "dr.berghabi@sweeteyes.local"),
]

FICTITIOUS_ANALYSES = [
    {
        "cin": "M130456789",
        "doctor_email": "dr.souabni@sweeteyes.local",
        "predicted_grade": 2,
        "confidence": 0.914,
        "scores": {"0": 0.012, "1": 0.041, "2": 0.914, "3": 0.025, "4": 0.008},
        "model_version": "efficientnetb0_finetuned_patched.keras",
        "validated_grade": 2,
        "notes": "Microaneurysms and mild exudates noted (fictitious test record).",
    },
    {
        "cin": "K145678901",
        "doctor_email": "dr.souabni@sweeteyes.local",
        "predicted_grade": 0,
        "confidence": 0.968,
        "scores": {"0": 0.968, "1": 0.022, "2": 0.007, "3": 0.002, "4": 0.001},
        "model_version": "efficientnetb0_finetuned_patched.keras",
        "validated_grade": 0,
        "notes": "No diabetic retinopathy signs observed (fictitious test record).",
    },
    {
        "cin": "R123456780",
        "doctor_email": "dr.berghabi@sweeteyes.local",
        "predicted_grade": 3,
        "confidence": 0.872,
        "scores": {"0": 0.005, "1": 0.019, "2": 0.081, "3": 0.872, "4": 0.023},
        "model_version": "efficientnetb0_finetuned_patched.keras",
        "validated_grade": 3,
        "notes": "Severe NPDR suspected, follow-up OCT requested (fictitious test record).",
    },
]

FICTITIOUS_PRESCRIPTIONS = [
    {
        "reference": "ORD-2026-00001",
        "cin": "M130456789",
        "doctor_email": "dr.souabni@sweeteyes.local",
        "diagnosis_note": "Stade 2 - Retinopathie diabetique moderee",
        "recommendations": "Consulter en cas de baisse brutale de l'acuite visuelle.",
        "follow_up_date": "2027-03-18",
        "status": "active",
        "items": [
            ("Larmes artificielles (sans conservateur)", "0.15%", "3 fois par jour", "30 jours", "1 goutte dans chaque oeil"),
            ("Examen OCT maculaire", "N/A", "1 fois", "Sous 4 semaines", "A realiser avant la prochaine consultation"),
            ("Bilan glycemique (HbA1c)", "N/A", "1 fois", "Sous 2 semaines", "Suivi conjoint avec l'endocrinologue"),
        ],
    },
    {
        "reference": "ORD-2026-00002",
        "cin": "R123456780",
        "doctor_email": "dr.berghabi@sweeteyes.local",
        "diagnosis_note": "Stade 3 - Retinopathie diabetique non proliferante severe",
        "recommendations": "Controle rapproche et avis specialise retine.",
        "follow_up_date": "2027-01-20",
        "status": "active",
        "items": [
            ("Angiographie fluoresceinique", "N/A", "1 fois", "Sous 2 semaines", "Bilan retinien complet"),
            ("Controle tension arterielle et HbA1c", "N/A", "Mensuel", "3 mois", "Suivi endocrinologique"),
        ],
    },
]


def seed_test_data() -> None:
    """Insert fictitious patients, analyses, and prescriptions if they do not exist."""
    now = utc_now_iso()

    with db_session() as conn:
        doctor_ids = {
            row["email"]: row["id"]
            for row in conn.execute("SELECT id, email FROM doctors;").fetchall()
        }

        patient_ids = {}
        for cin, full_name, doctor_email in FICTITIOUS_PATIENTS:
            normalized_cin = cin.strip().upper()
            existing = conn.execute(
                "SELECT id FROM patients WHERE cin = ?;",
                (normalized_cin,),
            ).fetchone()
            if existing is None:
                cur = conn.execute(
                    """
                    INSERT INTO patients (cin, full_name, created_by_doctor_id, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?);
                    """,
                    (normalized_cin, full_name, doctor_ids[doctor_email], now, now),
                )
                patient_ids[normalized_cin] = cur.lastrowid
            else:
                patient_ids[normalized_cin] = existing["id"]

        analysis_ids_by_cin = {}
        for entry in FICTITIOUS_ANALYSES:
            cin = entry["cin"].strip().upper()
            patient_id = patient_ids[cin]
            existing = conn.execute(
                "SELECT id FROM analyses WHERE patient_id = ? AND notes = ?;",
                (patient_id, entry["notes"]),
            ).fetchone()
            if existing is None:
                cur = conn.execute(
                    """
                    INSERT INTO analyses (
                        patient_id, doctor_id, analyzed_at,
                        predicted_grade, confidence, scores_json,
                        model_version, validated_grade, validated_at,
                        notes, created_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        patient_id,
                        doctor_ids[entry["doctor_email"]],
                        now,
                        entry["predicted_grade"],
                        entry["confidence"],
                        json.dumps(entry["scores"]),
                        entry["model_version"],
                        entry["validated_grade"],
                        now if entry["validated_grade"] is not None else None,
                        entry["notes"],
                        now,
                    ),
                )
                analysis_ids_by_cin[cin] = cur.lastrowid
            else:
                analysis_ids_by_cin[cin] = existing["id"]

        for rx in FICTITIOUS_PRESCRIPTIONS:
            existing = conn.execute(
                "SELECT id FROM prescriptions WHERE reference = ?;",
                (rx["reference"],),
            ).fetchone()
            if existing is not None:
                continue

            cin = rx["cin"].strip().upper()
            cur = conn.execute(
                """
                INSERT INTO prescriptions (
                    reference, patient_id, doctor_id, analysis_id,
                    diagnosis_note, recommendations, follow_up_date,
                    status, created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                """,
                (
                    rx["reference"],
                    patient_ids[cin],
                    doctor_ids[rx["doctor_email"]],
                    analysis_ids_by_cin.get(cin),
                    rx["diagnosis_note"],
                    rx["recommendations"],
                    rx["follow_up_date"],
                    rx["status"],
                    now,
                    now,
                ),
            )
            prescription_id = cur.lastrowid
            for item_name, dosage, frequency, duration, instructions in rx["items"]:
                conn.execute(
                    """
                    INSERT INTO prescription_items (
                        prescription_id, item_name, dosage, frequency, duration, instructions
                    )
                    VALUES (?, ?, ?, ?, ?, ?);
                    """,
                    (prescription_id, item_name, dosage, frequency, duration, instructions),
                )
