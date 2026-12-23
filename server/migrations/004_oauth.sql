-- A "Log in with Lichess" that has started but not come back yet. Kept for ten minutes.
CREATE TABLE oauth_attempts (
  state      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  verifier   TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
