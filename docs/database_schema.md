# SweetEyes Database Schema & Access Control

This document describes the SQLite database schema (`backend/data/sweeteyes.db`), connection layer, initialization mechanism, and access-control rules implemented in `backend/app/db/database.py`.

## Connection Layer & Initialization

- **Engine:** SQLite (`sqlite3`) with `row_factory = sqlite3.Row` for dictionary-style column access.
- **Foreign Keys:** Enabled on every connection via `PRAGMA foreign_keys = ON;`.
- **Transactions:** Managed by the `db_session()` context manager, which commits on success, rolls back on exception, and always closes the connection.
- **Initialization / Migration:** `init_db()` creates missing
  tables and indexes. The application also implements a migration
  for the `document_type` and `snapshot_json` columns of the
  `prescriptions` table.

  Automatic migration from the former `patients.cne` column to
  `patients.cin` is not currently implemented. Existing databases
  using the old schema require a migration or a separate database.

  Initialization also seeds demonstration accounts and fictitious
  test records.
- **Timestamps:** All timestamps are stored as UTC ISO-8601 strings via `utc_now_iso()`.

## Tables & Relationships

### 1. `doctors` (existing, verified for prescriptions)
Stores authenticated practitioners. Compatible with prescription generation because each prescription references `doctors(id)` to pull the issuing doctor's `full_name`, `specialty`, and `email`.

| Column | Type | Constraints |
|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `email` | TEXT | UNIQUE NOT NULL |
| `full_name` | TEXT | NOT NULL |
| `specialty` | TEXT | NOT NULL DEFAULT `'Ophthalmology'` |
| `role` | TEXT | NOT NULL DEFAULT `'doctor'` |
| `password_hash` | TEXT | NOT NULL |
| `is_active` | INTEGER | NOT NULL DEFAULT 1 |
| `created_at` | TEXT | NOT NULL |

### 2. `sessions` (existing)
Stores active/revoked authentication tokens linked to `doctors(id)` (`ON DELETE CASCADE`).

### 3. `patients`
One record per unique normalized CIN.

| Column | Type | Constraints |
|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `cin` | TEXT | UNIQUE NOT NULL |
| `full_name` | TEXT | NOT NULL |
| `created_by_doctor_id` | INTEGER | NOT NULL, FK -> `doctors(id)` |
| `created_at` | TEXT | NOT NULL |
| `updated_at` | TEXT | NOT NULL |

### 4. `analyses` (examinations)
Stores the AI prediction trace and optional doctor-validated grade. **No images or image paths are stored by default.**

| Column | Type | Constraints |
|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `patient_id` | INTEGER | NOT NULL, FK -> `patients(id)` ON DELETE CASCADE |
| `doctor_id` | INTEGER | NOT NULL, FK -> `doctors(id)` |
| `analyzed_at` | TEXT | NOT NULL |
| `predicted_grade` | INTEGER | NOT NULL, CHECK (0..4) |
| `confidence` | REAL | NOT NULL, CHECK (0.0..1.0) |
| `scores_json` | TEXT | NULL (optional per-class probabilities) |
| `model_version` | TEXT | NOT NULL |
| `validated_grade` | INTEGER | NULL, CHECK (0..4) |
| `validated_at` | TEXT | NULL |
| `notes` | TEXT | NULL |
| `created_at` | TEXT | NOT NULL |

### 5. `prescriptions`
Prescription header linked to a patient, a doctor, and optionally an analysis. On the rendered prescription, display only the doctor info (from `doctors`) and the final validated result (`analyses.validated_grade`), not the raw AI prediction or confidence score.

| Column | Type | Constraints |
|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `reference` | TEXT | UNIQUE NOT NULL (e.g. `ORD-2026-00042`) |
| `patient_id` | INTEGER | NOT NULL, FK -> `patients(id)` ON DELETE CASCADE |
| `doctor_id` | INTEGER | NOT NULL, FK -> `doctors(id)` |
| `analysis_id` | INTEGER | NULL, FK -> `analyses(id)` ON DELETE SET NULL |
| `diagnosis_note` | TEXT | NULL |
| `recommendations` | TEXT | NULL |
| `follow_up_date` | TEXT | NULL |
| `status` | TEXT | NOT NULL DEFAULT `'active'`, CHECK (`'active'`, `'completed'`, `'cancelled'`) |
| `created_at` | TEXT | NOT NULL |
| `updated_at` | TEXT | NOT NULL |

### 6. `prescription_items`
Allows multiple medications, exams, or follow-ups per prescription.

| Column | Type | Constraints |
|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `prescription_id` | INTEGER | NOT NULL, FK -> `prescriptions(id)` ON DELETE CASCADE |
| `item_name` | TEXT | NOT NULL |
| `dosage` | TEXT | NULL |
| `frequency` | TEXT | NULL |
| `duration` | TEXT | NULL |
| `instructions` | TEXT | NULL |

## Indexes

- `idx_sessions_token_hash`, `idx_sessions_doctor_id`
- `idx_patients_cin`
- `idx_analyses_patient_id`, `idx_analyses_doctor_id`
- `idx_prescriptions_patient_id`, `idx_prescriptions_doctor_id`, `idx_prescriptions_analysis_id`
- `idx_prescription_items_prescription_id`

## Ownership & Access-Control Rules

SQLite does not provide row-level security, so the backend API must enforce these rules on every request:

1. **Authentication:** Require a valid, non-expired, non-revoked session token resolved to `doctor_id` and `role`.
2. **CIN uniqueness & lookup:** Normalize `cin` (`strip().upper()`) and validate format before lookup/insert. Reuse the existing `patients.id` when a CIN already exists.
3. **Name mismatch detection:** Compare submitted `full_name` with `patients.full_name` and return a warning if they differ.
4. **Scoping:**
   - Users with `role = 'doctor'` can only read/modify records linked to their `doctor_id` (or patients where `created_by_doctor_id = doctor_id`).
   - Users with `role = 'admin'` may access all records if required for supervision.
   - Return `403` / `404` for unauthorized access attempts.
5. **Privacy:** Use fictitious identities or authorized datasets for university testing. Do not store retinal images by default.

## Entity-Relationship Diagram

```mermaid
erDiagram
    DOCTORS ||--o{ SESSIONS : authenticates
    DOCTORS ||--o{ PATIENTS : registers
    DOCTORS ||--o{ ANALYSES : performs
    PATIENTS ||--o{ ANALYSES : undergoes
    DOCTORS ||--o{ PRESCRIPTIONS : issues
    PATIENTS ||--o{ PRESCRIPTIONS : receives
    ANALYSES |o--o{ PRESCRIPTIONS : references
    PRESCRIPTIONS ||--o{ PRESCRIPTION_ITEMS : contains

    DOCTORS {
        INTEGER id PK
        TEXT email UK
        TEXT full_name
        TEXT specialty
        TEXT role
        TEXT password_hash
        INTEGER is_active
        TEXT created_at
    }

    SESSIONS {
        INTEGER id PK
        TEXT token_hash UK
        INTEGER doctor_id FK
        TEXT created_at
        TEXT expires_at
        TEXT revoked_at
    }

    PATIENTS {
        INTEGER id PK
        TEXT cin UK
        TEXT full_name
        INTEGER created_by_doctor_id FK
        TEXT created_at
        TEXT updated_at
    }

    ANALYSES {
        INTEGER id PK
        INTEGER patient_id FK
        INTEGER doctor_id FK
        TEXT analyzed_at
        INTEGER predicted_grade
        REAL confidence
        TEXT scores_json
        TEXT model_version
        INTEGER validated_grade
        TEXT validated_at
        TEXT notes
        TEXT created_at
    }

    PRESCRIPTIONS {
        INTEGER id PK
        TEXT reference UK
        INTEGER patient_id FK
        INTEGER doctor_id FK
        INTEGER analysis_id FK
        TEXT document_type
        TEXT snapshot_json
        TEXT diagnosis_note
        TEXT recommendations
        TEXT follow_up_date
        TEXT status
        TEXT created_at
        TEXT updated_at
    }

    PRESCRIPTION_ITEMS {
        INTEGER id PK
        INTEGER prescription_id FK
        TEXT item_name
        TEXT dosage
        TEXT frequency
        TEXT duration
        TEXT instructions
    }
```

The diagram represents the six SQLite tables implemented in
SweetEyes at commit `4ad1264`.
