-- One row per question. It is written before the AI is called, so the daily limit can't be
-- passed by asking twice at once. "rejected" keeps a sentence that failed the number check.
CREATE TABLE ai_usage (
  id            INTEGER PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  model         TEXT NOT NULL,
  input_tokens  INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  outcome       TEXT NOT NULL DEFAULT 'started',
  rejected      TEXT,
  created_at    INTEGER NOT NULL
);
CREATE INDEX ai_usage_by_day ON ai_usage (user_id, created_at);

-- A saved page of pieces. It keeps how to make each piece, not the numbers, so it stays current.
CREATE TABLE dashboards (
  id          INTEGER PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  pieces_json TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX dashboards_by_user ON dashboards (user_id, created_at);

-- Videos found by searching YouTube. The hand-picked ones live in the code.
-- YouTube says stored results must be refreshed or deleted within 30 days.
CREATE TABLE video_searches (
  query      TEXT PRIMARY KEY,
  results    TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
