-- The original text of a game is two thirds of the file and is hardly ever read, but every
-- count had to step over it. It gets a table of its own, squashed to about 40%.
-- squash() and unsquash() are our own functions, in db/connect.ts.
CREATE TABLE game_texts (
  game_id INTEGER PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  pgn     BLOB NOT NULL
);
INSERT INTO game_texts (game_id, pgn) SELECT id, squash(pgn) FROM games;
ALTER TABLE games DROP COLUMN pgn;

-- What the stats need from the moves, so they don't have to read 65 rows a game.
ALTER TABLE games ADD COLUMN my_spent TEXT;          -- milliseconds on each of my moves: "1200,,900". Null for daily games
ALTER TABLE games ADD COLUMN my_clock_at_20 INTEGER; -- my clock after my 20th move
-- Own moves are odd plies as White and even plies as Black, so own move 20 is ply 39 or 40.
UPDATE games SET
  my_spent = CASE WHEN time_class = 'daily' THEN NULL ELSE
    (SELECT group_concat(COALESCE(m.spent_ms, ''), ',' ORDER BY m.ply) FROM game_moves m
     WHERE m.game_id = games.id AND m.ply % 2 = (games.my_colour = 'white')) END,
  my_clock_at_20 = (SELECT m.clock_ms FROM game_moves m WHERE m.game_id = games.id AND m.ply = 39 + (games.my_colour = 'black'));

-- Where the pieces stood at the end, and the last move: "8/8/4k3/... e7e6". Filled in after the
-- server starts, because it means playing every game through. Null until then.
ALTER TABLE games ADD COLUMN end_position TEXT;

-- THEN SHRINK THE FILE (migrate.ts looks for this line)
