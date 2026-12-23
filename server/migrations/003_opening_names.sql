-- Which version of our opening names a game was given. Older ones are named again.
ALTER TABLE games ADD COLUMN opening_version INTEGER NOT NULL DEFAULT 0;
CREATE INDEX games_to_name ON games (opening_version);
CREATE INDEX games_by_opening ON games (user_id, opening_name, my_colour);
