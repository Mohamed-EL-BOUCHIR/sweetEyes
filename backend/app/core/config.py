import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = BASE_DIR / "data" / "sweeteyes.db"


def get_database_path() -> Path:
    """Return the configured SQLite database path."""
    override = os.getenv("SWEETEYES_DB_PATH")
    if override:
        return Path(override)
    return DEFAULT_DB_PATH


def get_session_ttl_minutes() -> int:
    """Return the session lifetime in minutes."""
    raw = os.getenv("SWEETEYES_SESSION_TTL_MINUTES", "60")
    try:
        ttl = int(raw)
        return ttl if ttl > 0 else 60
    except ValueError:
        return 60


DEMO_DOCTOR_EMAIL = os.getenv("SWEETEYES_DEMO_EMAIL", "dr.elbouchir@sweeteyes.local")
DEMO_DOCTOR_PASSWORD = os.getenv("SWEETEYES_DEMO_PASSWORD", "ElBouchirEyes2026!")
DEMO_DOCTOR_NAME = os.getenv("SWEETEYES_DEMO_NAME", "Dr. Mohamed EL BOUCHIR")
DEMO_DOCTOR_SPECIALTY = os.getenv("SWEETEYES_DEMO_SPECIALTY", "Chief of Ophthalmology")
