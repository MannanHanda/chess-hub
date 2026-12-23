-- Every moment in time is UTC milliseconds since 1970 (what Date.now() gives).

CREATE TABLE linked_accounts (
  id             INTEGER PRIMARY KEY,
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source         TEXT NOT NULL,
  username       TEXT NOT NULL COLLATE NOCASE,
  verified_at    INTEGER,             -- set only when the player proves it is theirs
  last_synced_at INTEGER,
  data_version   INTEGER NOT NULL DEFAULT 0,  -- goes up whenever this account's games change
  UNIQUE (user_id, source, username)
);

CREATE TABLE games (
  id                INTEGER PRIMARY KEY,
  user_id           INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id        INTEGER NOT NULL REFERENCES linked_accounts(id) ON DELETE CASCADE,
  source            TEXT NOT NULL,
  source_game_id    TEXT NOT NULL,
  url               TEXT,
  started_at        INTEGER,
  played_at         INTEGER NOT NULL,  -- when the game ended
  time_class        TEXT NOT NULL,
  base_seconds      INTEGER,           -- null for daily games
  increment_seconds INTEGER,
  rated             INTEGER NOT NULL,
  variant           TEXT NOT NULL,     -- 'standard' or the site's own variant name
  initial_fen       TEXT,              -- null for the normal starting position
  my_colour         TEXT NOT NULL,
  my_rating         INTEGER,           -- AFTER the game, on both sites
  opp_name          TEXT NOT NULL,
  opp_rating        INTEGER,
  result            TEXT,              -- null if the site used a code we don't know
  ending            TEXT NOT NULL,
  opening_name      TEXT,
  eco               TEXT,
  ply_count         INTEGER NOT NULL,
  pgn               TEXT NOT NULL,     -- the original, so anything can be worked out again
  UNIQUE (account_id, source_game_id)  -- importing twice cannot make duplicates
);
CREATE INDEX games_newest_first ON games (user_id, played_at DESC, id DESC);

CREATE TABLE game_moves (
  game_id  INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  ply      INTEGER NOT NULL,
  san      TEXT NOT NULL,
  clock_ms INTEGER,
  spent_ms INTEGER,
  PRIMARY KEY (game_id, ply)
) WITHOUT ROWID;                       -- one game's moves sit together on disk

-- How far each piece of an import has got. For Chess.com a resource is one monthly
-- archive address. For Lichess it is one direction of reading.
CREATE TABLE sync_state (
  account_id INTEGER NOT NULL REFERENCES linked_accounts(id) ON DELETE CASCADE,
  resource   TEXT NOT NULL,
  etag       TEXT,
  cursor     INTEGER,
  complete   INTEGER NOT NULL DEFAULT 0,
  game_count INTEGER,                  -- games the site listed, to check none were lost
  fetched_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, resource)
) WITHOUT ROWID;

-- The import queue. It is in the database so a restart carries on where it left off.
CREATE TABLE sync_jobs (
  id         INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES linked_accounts(id) ON DELETE CASCADE,
  source     TEXT NOT NULL,
  full       INTEGER NOT NULL DEFAULT 0,   -- 1 = read everything again
  status     TEXT NOT NULL DEFAULT 'queued',
  done       INTEGER NOT NULL DEFAULT 0,
  total      INTEGER,
  unit       TEXT NOT NULL DEFAULT 'games',
  added      INTEGER NOT NULL DEFAULT 0,
  error      TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX one_active_job_per_account ON sync_jobs (account_id) WHERE status IN ('queued', 'running');
CREATE INDEX jobs_waiting ON sync_jobs (source, status, id);
