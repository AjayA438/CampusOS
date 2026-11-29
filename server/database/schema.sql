-- ============================================================================
-- Campus OS API — PostgreSQL schema (PG 13+)
--
-- Applied by:  node database/setup.js        (or: psql "$DATABASE_URL" -f database/schema.sql)
-- Seeded by:   node database/seed.js          (demo accounts + classes)
--
-- Replaces the old SQLite-era schema (PRAGMA / TEXT ids / INTEGER booleans)
-- with real Postgres types that match the SQL the application actually runs.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- USERS
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name         TEXT NOT NULL,
    email             TEXT NOT NULL UNIQUE,
    password_hash     TEXT,
    student_number    TEXT UNIQUE,
    role              TEXT NOT NULL DEFAULT 'student'
                      CHECK (role IN ('student', 'faculty', 'admin', 'super_admin')),
    is_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    avatar_url        TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- EMAIL OTPs (registration + password reset)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS email_otps (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    otp_hash   TEXT NOT NULL,
    purpose    TEXT NOT NULL CHECK (purpose IN ('registration', 'password_reset')),
    attempts   INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_otps_user
    ON email_otps (user_id, purpose, verified_at);

-- ---------------------------------------------------------------------------
-- SECTIONS (a.k.a. classes in the app UI)
--   join_code  — student self-enrollment code, e.g. 'K7QF2M'
--   days       — weekdays the class meets: 1 = Mon … 7 = Sun
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sections (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name          TEXT NOT NULL,
    program       TEXT,
    year_level    INTEGER,
    academic_year TEXT,
    room          TEXT,
    days          INTEGER[] NOT NULL DEFAULT '{}',
    join_code     TEXT UNIQUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- SECTION MEMBERS (student enrollment)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS section_members (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    section_id  UUID NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
    status      TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'dropped')),
    joined_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    dropped_at  TIMESTAMPTZ,
    dropped_by  UUID REFERENCES users(id),
    drop_reason TEXT,
    UNIQUE (user_id, section_id)
);

CREATE INDEX IF NOT EXISTS idx_section_members_section
    ON section_members (section_id, status);

-- ---------------------------------------------------------------------------
-- TEACHER SECTIONS (faculty ↔ class assignment)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS teacher_sections (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    section_id  UUID NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (teacher_id, section_id)
);

-- ---------------------------------------------------------------------------
-- SUBJECTS / TEACHER SUBJECTS
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS subjects (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name       TEXT NOT NULL,
    code       TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS teacher_subjects (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject_id  UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    section_id  UUID NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (teacher_id, subject_id, section_id)
);

-- ---------------------------------------------------------------------------
-- CLASS SCHEDULES (per-subject time slots)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS class_schedules (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id  UUID NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
    subject_id  UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    teacher_id  UUID REFERENCES users(id) ON DELETE SET NULL,
    day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    start_time  TEXT NOT NULL,
    end_time    TEXT NOT NULL,
    room        TEXT,
    instructor  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_class_schedules_section
    ON class_schedules (section_id);

-- ---------------------------------------------------------------------------
-- PERSONAL TASKS (owned by one user)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tasks (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject_id   UUID REFERENCES subjects(id) ON DELETE SET NULL,
    title        TEXT NOT NULL,
    description  TEXT,
    due_at       TEXT,
    priority     TEXT NOT NULL DEFAULT 'medium'
                 CHECK (priority IN ('low', 'medium', 'high')),
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks (user_id);

-- ---------------------------------------------------------------------------
-- SECTION (CLASS) TASKS — posted by faculty to a class
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS section_tasks (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id UUID NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
    subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    description TEXT,
    due_at     TEXT,
    priority   TEXT NOT NULL DEFAULT 'medium'
               CHECK (priority IN ('low', 'medium', 'high')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_section_tasks_section
    ON section_tasks (section_id);

-- ---------------------------------------------------------------------------
-- SECTION TASK COMPLETIONS (per student, per class task)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS section_task_completions (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id      UUID NOT NULL REFERENCES section_tasks(id) ON DELETE CASCADE,
    student_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at TIMESTAMPTZ,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (task_id, student_id)
);

-- ---------------------------------------------------------------------------
-- PERSONAL TASK COMPLETIONS (owner ticking off their own task)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS personal_task_completions (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id      UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    student_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at TIMESTAMPTZ,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (task_id, student_id)
);

-- ---------------------------------------------------------------------------
-- NOTES (personal, per user)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notes (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notes_user ON notes (user_id);

-- ---------------------------------------------------------------------------
-- ANNOUNCEMENTS (faculty post to a class)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS announcements (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id UUID NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_announcements_section
    ON announcements (section_id);

-- ---------------------------------------------------------------------------
-- OFFLINE SYNC — queued device operations (idempotent by operation id)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sync_operations (
    id            UUID PRIMARY KEY,
    user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id     TEXT NOT NULL,
    operation     TEXT NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
    table_name    TEXT NOT NULL,
    record_id     TEXT NOT NULL,
    payload       JSONB NOT NULL,
    status        TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'processing', 'synced', 'failed', 'conflict')),
    retry_count   INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sync_operations_user_status
    ON sync_operations (user_id, status);

CREATE TABLE IF NOT EXISTS user_devices (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id      TEXT NOT NULL,
    device_name    TEXT,
    platform       TEXT,
    last_seen_at   TIMESTAMPTZ,
    last_synced_at TIMESTAMPTZ,
    UNIQUE (user_id, device_id)
);

-- Legacy offline queue tables (kept for compatibility).
CREATE TABLE IF NOT EXISTS sync_queue (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    operation     TEXT NOT NULL,
    table_name    TEXT NOT NULL,
    record_id     TEXT NOT NULL,
    payload       TEXT NOT NULL,
    status        TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'processing', 'synced', 'failed')),
    retry_count   INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    synced_at     TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sync_metadata (
    table_name     TEXT PRIMARY KEY,
    last_synced_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sync_queue_status
    ON sync_queue (status, created_at);
