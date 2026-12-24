-- The same index as before with the result added, so counting wins by opening never opens the games themselves.
DROP INDEX games_by_opening;
CREATE INDEX games_by_opening ON games (user_id, opening_name, my_colour, result);
