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
                cne TEXT UNIQUE NOT NULL,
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
            "CREATE INDEX IF NOT EXISTS idx_patients_cne ON patients(cne);"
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
