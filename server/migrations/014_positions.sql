-- Every early position each account has reached, so any board can say "you've been here before".
-- It is sorted by position, so all the games that reached one sit together on disk.
CREATE TABLE game_positions (
  account_id INTEGER NOT NULL REFERENCES linked_accounts(id) ON DELETE CASCADE,
  position   INTEGER NOT NULL,  -- a fingerprint of the position, from openings/positions.ts
  game_id    INTEGER NOT NULL,  -- no foreign key: checking one would need a second index as big as this table
  ply        INTEGER NOT NULL,  -- how many moves had been played, counting each side's separately
  move       TEXT,              -- what was played next. Null if the game ended here
  as_white   INTEGER NOT NULL,  -- this and the next are copied from the game, so most questions never open it
  points     INTEGER NOT NULL,  -- 2 for a win, 1 for a draw, 0 for a loss
  PRIMARY KEY (account_id, position, game_id)
) WITHOUT ROWID;
