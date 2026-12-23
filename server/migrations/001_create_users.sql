CREATE TABLE users (
  id           INTEGER PRIMARY KEY,
  email        TEXT UNIQUE,               -- empty until sign-in arrives in Phase 7
  display_name TEXT NOT NULL,
  timezone     TEXT NOT NULL DEFAULT 'Europe/London',
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
