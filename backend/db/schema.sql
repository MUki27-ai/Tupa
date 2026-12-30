-- ============================================================
-- Plataforma Web para la Optimización de la Gestión del TUPA
-- Esquema de base de datos PostgreSQL — versión 3 (Entrega 03)
-- Normalizado hasta 3FN. 15 tablas.
-- ============================================================

DROP TABLE IF EXISTS notifications, notification_preferences, issued_documents,
  request_movements, request_documents, payments, bank_operations, requests,
  holidays, procedure_routes, requirements, procedures, users, offices CASCADE;
DROP SEQUENCE IF EXISTS request_code_seq;

-- ---------- Catálogos ----------
CREATE TABLE offices (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(150) NOT NULL UNIQUE,
    short_name  VARCHAR(40)  NOT NULL,
    email       VARCHAR(150),
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id            SERIAL PRIMARY KEY,
    code          VARCHAR(20) UNIQUE,                 -- código de estudiante (NULL para personal)
    dni           CHAR(8) UNIQUE,
    full_name     VARCHAR(150) NOT NULL,
    email         VARCHAR(150) NOT NULL UNIQUE,
    phone         VARCHAR(15),                        -- para avisos por WhatsApp (opcional)
    school        VARCHAR(150),                       -- escuela profesional
    password_hash VARCHAR(255) NOT NULL,              -- bcrypt
    role          VARCHAR(20) NOT NULL CHECK (role IN ('student','office','admin')),
    office_id     INTEGER REFERENCES offices(id),
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (role <> 'office' OR office_id IS NOT NULL)
);

CREATE TABLE procedures (
    id              SERIAL PRIMARY KEY,
    code            VARCHAR(20) NOT NULL UNIQUE,      -- código TUPA
    name            VARCHAR(200) NOT NULL,
    description     TEXT,
    category        VARCHAR(60) NOT NULL,
    cost            NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (cost >= 0),
    duration_days   INTEGER NOT NULL CHECK (duration_days > 0),   -- plazo legal en días hábiles
    approval_type   VARCHAR(20) NOT NULL DEFAULT 'prior_evaluation'
                    CHECK (approval_type IN ('automatic','prior_evaluation')),
    legal_basis     VARCHAR(300),
    tupa_version    VARCHAR(30) NOT NULL DEFAULT '2025',
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE requirements (
    id            SERIAL PRIMARY KEY,
    procedure_id  INTEGER NOT NULL REFERENCES procedures(id) ON DELETE CASCADE,
    position      SMALLINT NOT NULL,
    description   VARCHAR(300) NOT NULL,
    kind          VARCHAR(20) NOT NULL DEFAULT 'document'
                  CHECK (kind IN ('document','payment','auto_check')),
    is_required   BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (procedure_id, position)
);

-- Ruta prevista de oficinas por procedimiento (grafo dirigido)
CREATE TABLE procedure_routes (
    procedure_id   INTEGER NOT NULL REFERENCES procedures(id) ON DELETE CASCADE,
    step           SMALLINT NOT NULL,
    office_id      INTEGER NOT NULL REFERENCES offices(id),
    PRIMARY KEY (procedure_id, step)
);

CREATE TABLE holidays (
    holiday_date  DATE PRIMARY KEY,
    description   VARCHAR(120) NOT NULL
);

-- ---------- Expedientes ----------
CREATE SEQUENCE request_code_seq START 4800;

CREATE TABLE requests (
    id                SERIAL PRIMARY KEY,
    code              VARCHAR(30) NOT NULL UNIQUE,          -- EXP-2026-004812
    user_id           INTEGER NOT NULL REFERENCES users(id),
    procedure_id      INTEGER NOT NULL REFERENCES procedures(id),
    current_office_id INTEGER NOT NULL REFERENCES offices(id),
    state             VARCHAR(20) NOT NULL DEFAULT 'registered'
                      CHECK (state IN ('registered','under_review','observed','derived',
                                       'approved','rejected','issued')),
    reason            TEXT,
    observation       TEXT,                                 -- última observación pendiente
    started_at        DATE,                                 -- inicio del plazo (pago confirmado)
    due_date          DATE,                                 -- vencimiento del plazo legal
    paused_since      DATE,                                 -- inicio de la pausa por observación
    paused_days       INTEGER NOT NULL DEFAULT 0,
    finished_at       TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Recaudación simulada: operaciones registradas por el banco o la caja
CREATE TABLE bank_operations (
    operation_number VARCHAR(30) PRIMARY KEY,
    payment_code     VARCHAR(20) NOT NULL,
    amount           NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
    channel          VARCHAR(30) NOT NULL DEFAULT 'Pasarela en línea',
    paid_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE payments (
    id               SERIAL PRIMARY KEY,
    request_id       INTEGER NOT NULL UNIQUE REFERENCES requests(id) ON DELETE CASCADE,
    payment_code     VARCHAR(20) NOT NULL UNIQUE,
    operation_number VARCHAR(30) UNIQUE REFERENCES bank_operations(operation_number),
    amount           NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
    status           VARCHAR(15) NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending','confirmed','expired')),
    expires_at       TIMESTAMPTZ NOT NULL,
    confirmed_at     TIMESTAMPTZ
);

CREATE TABLE request_documents (
    id              SERIAL PRIMARY KEY,
    request_id      INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    requirement_id  INTEGER REFERENCES requirements(id),
    file_name       VARCHAR(200) NOT NULL,
    stored_name     VARCHAR(200) NOT NULL,
    mime_type       VARCHAR(60) NOT NULL CHECK (mime_type IN ('application/pdf','image/jpeg','image/png')),
    file_size       INTEGER NOT NULL CHECK (file_size <= 5242880),   -- 5 MB
    uploaded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Bitácora: cada cambio de estado u oficina (historial auditable)
CREATE TABLE request_movements (
    id             SERIAL PRIMARY KEY,
    request_id     INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    action         VARCHAR(30) NOT NULL,
    from_state     VARCHAR(20),
    to_state       VARCHAR(20) NOT NULL,
    from_office_id INTEGER REFERENCES offices(id),
    to_office_id   INTEGER REFERENCES offices(id),
    actor_id       INTEGER REFERENCES users(id),
    comment        TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE issued_documents (
    id                SERIAL PRIMARY KEY,
    request_id        INTEGER NOT NULL UNIQUE REFERENCES requests(id),
    verification_code VARCHAR(30) NOT NULL UNIQUE,
    sha256            CHAR(64) NOT NULL,
    signature         CHAR(64) NOT NULL,
    holder_name       VARCHAR(150) NOT NULL,
    holder_id         VARCHAR(20) NOT NULL,
    procedure_name    VARCHAR(200) NOT NULL,
    issued_by         INTEGER REFERENCES users(id),
    issued_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------- Notificaciones ----------
CREATE TABLE notification_preferences (
    user_id             INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email_enabled       BOOLEAN NOT NULL DEFAULT TRUE,
    whatsapp_enabled    BOOLEAN NOT NULL DEFAULT FALSE,
    whatsapp_consent_at TIMESTAMPTZ,
    CHECK (NOT whatsapp_enabled OR whatsapp_consent_at IS NOT NULL)
);

CREATE TABLE notifications (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_id  INTEGER REFERENCES requests(id) ON DELETE CASCADE,
    channel     VARCHAR(10) NOT NULL CHECK (channel IN ('in_app','email','whatsapp')),
    title       VARCHAR(200) NOT NULL,
    message     TEXT NOT NULL,
    status      VARCHAR(10) NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','simulated','failed')),
    error       TEXT,
    is_read     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    sent_at     TIMESTAMPTZ
);

-- ---------- Índices para consultas frecuentes ----------
CREATE INDEX idx_requests_user          ON requests(user_id, created_at DESC);
CREATE INDEX idx_requests_office_due    ON requests(current_office_id, due_date)
    WHERE state NOT IN ('approved','rejected','issued');
CREATE INDEX idx_requests_state         ON requests(state);
CREATE INDEX idx_movements_request      ON request_movements(request_id, created_at);
CREATE INDEX idx_notifications_user     ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX idx_procedures_active_cat  ON procedures(is_active, category);
CREATE INDEX idx_requirements_procedure ON requirements(procedure_id);
CREATE INDEX idx_documents_request      ON request_documents(request_id);
