-- Real places to play. Shared by everyone, so there is no user_id.
-- A draft is only seen by the owner. Nothing goes live until someone has confirmed it.
CREATE TABLE places (
  id           INTEGER PRIMARY KEY,
  name         TEXT NOT NULL,
  kind         TEXT NOT NULL,
  lat          REAL NOT NULL,
  lng          REAL NOT NULL,
  address      TEXT NOT NULL,
  website      TEXT NOT NULL DEFAULT '',
  suits        TEXT NOT NULL DEFAULT '',
  notes        TEXT NOT NULL DEFAULT '',
  beginners    INTEGER,            -- 1, 0, or empty when we don't know
  boards       INTEGER,
  style        TEXT,               -- casual, competitive, both, or empty when we don't know
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'live', 'closed')),
  source       TEXT NOT NULL,      -- where the details came from
  last_checked TEXT,               -- the day a person last confirmed it
  CHECK (status <> 'live' OR last_checked IS NOT NULL)
);

-- Weekly nights. Times are Glasgow clock times such as 19:15. 1 is Monday and 7 is Sunday.
CREATE TABLE place_sessions (
  id             INTEGER PRIMARY KEY,
  place_id       INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  weekday        INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  start_time     TEXT NOT NULL,
  end_time       TEXT,
  cost           TEXT NOT NULL DEFAULT '',
  level          TEXT NOT NULL DEFAULT '',
  term_time_only INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX place_sessions_by_place ON place_sessions (place_id);

-- Days a place is shut, both ends included. It opens again the day after to_day.
CREATE TABLE place_closures (
  id       INTEGER PRIMARY KEY,
  place_id INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  from_day TEXT NOT NULL,
  to_day   TEXT NOT NULL,
  reason   TEXT NOT NULL DEFAULT '',
  CHECK (from_day <= to_day)
);
CREATE INDEX place_closures_by_place ON place_closures (place_id);

-- "Suggest a place" (no place_id) and "This is wrong". They wait here for a person to read.
CREATE TABLE place_reports (
  id         INTEGER PRIMARY KEY,
  place_id   INTEGER REFERENCES places(id) ON DELETE CASCADE,
  message    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'done')),
  created_at INTEGER NOT NULL
);
CREATE INDEX place_reports_by_status ON place_reports (status, created_at);
