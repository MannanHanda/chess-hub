-- Moments the player missed, to try again. Both tables follow their game, so removing an account removes them too.
CREATE TABLE puzzles (
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id      INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  position     INTEGER NOT NULL,            -- how many moves had been played
  puzzle_json  TEXT NOT NULL,               -- built by the server from its own copy of the game
  found_in_row INTEGER NOT NULL DEFAULT 0,  -- how many times running it was found without help
  tried_at     INTEGER,
  due_at       INTEGER DEFAULT 0,           -- 0 is new. Null means known well, so it never comes back
  UNIQUE (game_id, position)                -- two open tabs can't make two copies
);
CREATE INDEX puzzles_due ON puzzles (user_id, due_at);

-- Games already searched, so that no phone searches one twice.
CREATE TABLE puzzle_checks (
  game_id INTEGER PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE
);
