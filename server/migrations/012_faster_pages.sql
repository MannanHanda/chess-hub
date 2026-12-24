-- Every page waits for the account list, which counts variant games. Without this it read every game to find a handful.
CREATE INDEX games_variants ON games (account_id) WHERE variant <> 'standard';

-- The wall of games needs only these columns, so with the result added it never opens the games themselves.
DROP INDEX games_newest_first;
CREATE INDEX games_newest_first ON games (user_id, played_at DESC, id DESC, result);
