CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  paid_until INTEGER NOT NULL DEFAULT 0, -- ms epoch, set by the Polar webhook
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  exp INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
-- admin-given free Pro, keyed by email so it works before the person has an account
CREATE TABLE IF NOT EXISTS grants (
  email TEXT PRIMARY KEY,
  until INTEGER NOT NULL
);
