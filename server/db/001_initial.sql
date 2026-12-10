CREATE TABLE IF NOT EXISTS users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    email text NOT NULL UNIQUE,
    password_hash text NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash text PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_user_expiry ON sessions (user_id, expires_at);

CREATE TABLE IF NOT EXISTS readings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reading_date date NOT NULL,
    slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 4),
    value smallint NOT NULL CHECK (value BETWEEN 40 AND 600),
    CONSTRAINT readings_user_date_slot_key UNIQUE (user_id, reading_date, slot)
);
