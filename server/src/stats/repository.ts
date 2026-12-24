import { localClock, type GameFilter, type StatGame } from "@chess-hub/shared";
import type { Db } from "../db/connect.ts";
import { filterSql } from "../games/repository.ts";
import type { User } from "../http/user.ts";

type Row = Omit<StatGame, "rated" | "localHour" | "localMonth" | "spentMs"> & { rated: number; spent: string | null };

/** Games the stats can use. Variants and games without a result are stored but don't count. */
const countable = "g.variant = 'standard' AND g.result IS NOT NULL";

export function createStatsRepository(db: Db) {
  // Own moves are odd plies as White and even plies as Black, so own move 20 is ply 39 or 40.
  const history = db.prepare(`
    SELECT g.id, g.account_id AS accountId, g.source, g.time_class AS timeClass, g.started_at AS startedAt,
      g.played_at AS playedAt, g.rated, g.my_colour AS colour, g.result, g.ending, g.my_rating AS rating, g.opp_rating AS oppRating, g.opp_name AS opponent,
      g.opening_name AS opening, g.base_seconds AS baseSeconds,
      (SELECT m.clock_ms FROM game_moves m WHERE m.game_id = g.id AND m.ply = 39 + (g.my_colour = 'black')) AS clockAt20Ms,
      CASE WHEN g.time_class = 'daily' THEN NULL ELSE
        (SELECT group_concat(COALESCE(m.spent_ms, ''), ',' ORDER BY m.ply) FROM game_moves m
         WHERE m.game_id = g.id AND m.ply % 2 = (g.my_colour = 'white')) END AS spent
    FROM games g WHERE g.user_id = ? AND ${countable}`);
  const version = db.prepare("SELECT group_concat(id || ':' || data_version) AS version FROM linked_accounts WHERE user_id = ?");

  return {
    history(user: User): StatGame[] {
      const local = localClock(user.timezone);
      return (history.all(user.id) as Row[]).map(({ spent, ...row }) => {
        const { hour, month } = local(row.startedAt ?? row.playedAt);
        return {
          ...row, rated: row.rated === 1, localHour: hour, localMonth: month,
          spentMs: spent === null ? [] : spent.split(",").map((value) => (value === "" ? null : Number(value))),
        };
      });
    },
    /** Which games a filter picks. Uses the same SQL as the game list, so they always agree. */
    choose(user: User, filter: GameFilter): { chosen: Set<number>; skipped: number } {
      const { where, values } = filterSql(user, filter);
      const ids = db.prepare(`SELECT g.id FROM games g WHERE ${where} AND ${countable}`).pluck().all(values) as number[];
      const skipped = db.prepare(`SELECT COUNT(*) FROM games g WHERE ${where} AND NOT (${countable})`).pluck().get(values) as number;
      return { chosen: new Set(ids), skipped };
    },
    /** Changes whenever this user's games do. */
    version: (user: User) => (version.get(user.id) as { version: string | null }).version ?? "",
  };
}
export type StatsRepository = ReturnType<typeof createStatsRepository>;
