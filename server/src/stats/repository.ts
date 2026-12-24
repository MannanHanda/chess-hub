import { localClock, type GameFilter, type StatGame } from "@chess-hub/shared";
import type { Db } from "../db/connect.ts";
import { filterSql } from "../games/repository.ts";
import type { User } from "../http/user.ts";

type Row = Omit<StatGame, "rated" | "localHour" | "localMonth" | "spentMs"> & { rated: number; spent: string | null };

/** Games the stats can use. Variants and games without a result are stored but don't count. */
const countable = "g.variant = 'standard' AND g.result IS NOT NULL";

export function createStatsRepository(db: Db) {
  const history = db.prepare(`
    SELECT g.id, g.account_id AS accountId, g.source, g.time_class AS timeClass, g.started_at AS startedAt,
      g.played_at AS playedAt, g.rated, g.my_colour AS colour, g.result, g.ending, g.my_rating AS rating, g.opp_rating AS oppRating, g.opp_name AS opponent,
      g.opening_name AS opening, g.base_seconds AS baseSeconds,
      g.my_clock_at_20 AS clockAt20Ms, g.my_spent AS spent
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
      // One pass for both answers. "raw" gives plain lists, which are quicker to make than objects.
      const rows = db.prepare(`SELECT g.id, ${countable} FROM games g WHERE ${where}`).raw().iterate(values) as Iterable<[id: number, counts: number]>;
      const chosen = new Set<number>();
      let skipped = 0;
      for (const [id, counts] of rows) if (counts) chosen.add(id); else skipped++;
      return { chosen, skipped };
    },
    /** Changes whenever this user's games do. */
    version: (user: User) => (version.get(user.id) as { version: string | null }).version ?? "",
  };
}
export type StatsRepository = ReturnType<typeof createStatsRepository>;
