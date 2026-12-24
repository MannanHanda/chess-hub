-- Finding an opponent by part of their name reads every name. This holds just the names and results,
-- so the search never opens the games themselves, which are large.
CREATE INDEX games_by_opponent ON games (user_id, source, opp_name COLLATE NOCASE, result);
