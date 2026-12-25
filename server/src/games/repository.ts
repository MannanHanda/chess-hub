import {
  findOpenings, nextDay, startOfDay,
  type FoundOpening, type SearchAnswer, type Wall, type WallGame, type GameDetail, type GameFilter, type GameMove, type GamePage, type GameSummary,
} from "@chess-hub/shared";
import type { Db } from "../db/connect.ts";
import type { User } from "../http/user.ts";
import type { AccountRow } from "../accounts/repository.ts";
import { OPENINGS_VERSION } from "../openings/names.ts";
import { createPositionWriter } from "../openings/positions.ts";
import type { ReplayedGame } from "../openings/service.ts";
import type { ImportedGame } from "../sources/types.ts";

const SEARCH_LIMIT = 6;
type SummaryRow = Omit<GameSummary, "rated"> & { rated: number };

const summaryColumns = `
  g.id, g.source, g.url, g.played_at AS playedAt, g.time_class AS timeClass, g.base_seconds AS baseSeconds,
  g.increment_seconds AS incrementSeconds, g.rated, g.variant, g.my_colour AS myColour, a.username AS myName,
  g.my_rating AS myRating, g.opp_name AS oppName, g.opp_rating AS oppRating, g.result, g.ending,
  g.opening_name AS openingName, g.eco, g.ply_count AS plyCount`;

/** Turns a filter into SQL. The only place that does, so every page agrees. */
export function filterSql(user: User, filter: GameFilter) {
  const where = ["g.user_id = @userId"];
  const values: Record<string, unknown> = { userId: user.id };
  const add = (sql: string, name: string, value: unknown) => {
    where.push(sql);
    values[name] = value;
  };
  if (filter.source) add("g.source = @source", "source", filter.source);
  if (filter.timeClass) add("g.time_class = @timeClass", "timeClass", filter.timeClass);
  if (filter.colour) add("g.my_colour = @colour", "colour", filter.colour);
  // "Caro-Kann Defense" also finds "Caro-Kann Defense: Advance Variation".
  if (filter.opening) {
    add("(g.opening_name = @opening OR substr(g.opening_name, 1, length(@opening) + 1) = @opening || ':')", "opening", filter.opening);
  }
  if (filter.opponent) add("g.opp_name = @opponent COLLATE NOCASE", "opponent", filter.opponent);
  if (filter.from) add("g.played_at >= @from", "from", startOfDay(filter.from, user.timezone));
  if (filter.to) add("g.played_at < @to", "to", startOfDay(nextDay(filter.to), user.timezone));
  if (filter.rated) where.push("g.rated = 1");
  if (filter.result) add("g.result = @result", "result", filter.result);
  if (filter.ending) add("g.ending = @ending", "ending", filter.ending);
  if (filter.hour) {
    // local_hour is our own function (see db/connect.ts): SQLite doesn't know about time zones.
    add("local_hour(COALESCE(g.started_at, g.played_at), @timezone) = @hour", "hour", Number(filter.hour));
    values.timezone = user.timezone;
  }
  return { where: where.join(" AND "), values };
}

const bothRated = "AND g.opp_rating IS NOT NULL AND g.my_rating IS NOT NULL";
const sorts = {
  newest: { only: "", order: "g.played_at DESC" },
  oldest: { only: "", order: "g.played_at ASC" },
  shortest: { only: "AND g.ply_count > 0", order: "g.ply_count ASC" },
  longest: { only: "", order: "g.ply_count DESC" },
  // The gap between two ratings on one site, so the sites' scales are never compared.
  weakest_opponent: { only: bothRated, order: "g.opp_rating - g.my_rating ASC" },
  strongest_opponent: { only: bothRated, order: "g.opp_rating - g.my_rating DESC" },
} as const;
export const gameSorts = Object.keys(sorts) as [keyof typeof sorts, ...(keyof typeof sorts)[]];
export interface GameSearch { sort: keyof typeof sorts; limit: number }

/** My own times, kept beside the game so the stats needn't read its moves. The same as in migration 013. */
function myTimes({ myColour, timeClass }: Pick<ImportedGame, "myColour" | "timeClass">, moves: GameMove[]) {
  const mine = moves.filter((move) => (move.ply % 2 === 1) === (myColour === "white"));
  return { mySpent: timeClass === "daily" || mine.length === 0 ? null : mine.map((move) => move.spentMs ?? "").join(","), myClockAt20: mine[19]?.clockMs ?? null };
}

export function createGameRepository(db: Db) {
  const insertGame = db.prepare(`
    INSERT INTO games (user_id, account_id, source, source_game_id, url, started_at, played_at, time_class,
      base_seconds, increment_seconds, rated, variant, initial_fen, my_colour, my_rating, opp_name, opp_rating,
      result, ending, opening_name, eco, opening_version, ply_count, end_position, my_spent, my_clock_at_20)
    VALUES (@userId, @accountId, @source, @sourceGameId, @url, @startedAt, @playedAt, @timeClass,
      @baseSeconds, @incrementSeconds, @rated, @variant, @initialFen, @myColour, @myRating, @oppName, @oppRating,
      @result, @ending, @openingName, @eco, @openingVersion, @plyCount, @endPosition, @mySpent, @myClockAt20)
    ON CONFLICT (account_id, source_game_id) DO NOTHING`);
  const remember = createPositionWriter(db);
  const insertText = db.prepare("INSERT INTO game_texts (game_id, pgn) VALUES (?, squash(?))");
  const insertMove = db.prepare("INSERT INTO game_moves (game_id, ply, san, clock_ms, spent_ms) VALUES (?, ?, ?, ?, ?)");
  const findOne = db.prepare(`
    SELECT ${summaryColumns}, g.initial_fen AS initialFen
    FROM games g JOIN linked_accounts a ON a.id = g.account_id WHERE g.id = ? AND g.user_id = ?`);
  const findMoves = db.prepare("SELECT ply, san, clock_ms AS clockMs, spent_ms AS spentMs FROM game_moves WHERE game_id = ? ORDER BY ply");

  const someGames = db.prepare(`
    SELECT g.id, g.source, g.time_class AS timeClass, g.base_seconds AS baseSeconds, g.increment_seconds AS incrementSeconds, g.my_colour AS myColour,
      g.opp_name AS oppName, g.opp_rating AS oppRating, g.result, g.ending, g.opening_name AS openingName, g.ply_count AS plyCount, COALESCE(g.end_position, '') AS end
    FROM json_each(@ids) wanted CROSS JOIN games g ON g.id = wanted.value WHERE g.user_id = @userId ORDER BY wanted.key`);
  const everyGame = db.prepare("SELECT id, result, played_at / 1000 AS at FROM games WHERE user_id = ? ORDER BY played_at, id");
  const tally = "COUNT(*) AS games, COALESCE(SUM(result = 'win'), 0) AS wins, COALESCE(SUM(result = 'draw'), 0) AS draws, COALESCE(SUM(result = 'loss'), 0) AS losses";
  // Names that start with what was typed come first, then whoever was played most.
  const findOpponents = db.prepare(`
    SELECT source, MAX(opp_name) AS name, ${tally} FROM games
    WHERE user_id = @userId AND instr(lower(opp_name), lower(@typed)) > 0
    GROUP BY source, opp_name COLLATE NOCASE
    ORDER BY lower(opp_name) = lower(@typed) DESC, instr(lower(opp_name), lower(@typed)) = 1 DESC, games DESC, name LIMIT @limit`);
  const everyOpening = db.prepare(`SELECT opening_name AS name, ${tally} FROM games WHERE user_id = ? AND opening_name IS NOT NULL GROUP BY opening_name`);
  const known = db.prepare("SELECT 1 FROM games WHERE account_id = ? AND source_game_id = ?");

  return {
    /** Leaves out games we already have, so no work is wasted on them. */
    onlyNew: (account: AccountRow, games: ImportedGame[]) =>
      games.filter((game) => !known.get(account.id, game.sourceGameId)),

    /** Saves games that aren't there yet and says how many were new. Call inside a transaction. */
    saveNew(account: AccountRow, games: ReplayedGame[]): number {
      let added = 0;
      for (const { moves, pgn, positions, ...game } of games) {
        const saved = insertGame.run({
          ...game, userId: account.userId, accountId: account.id, source: account.source,
          rated: game.rated ? 1 : 0, plyCount: moves.length, openingVersion: OPENINGS_VERSION, ...myTimes(game, moves),
        });
        if (saved.changes === 0) continue;
        added++;
        insertText.run(saved.lastInsertRowid, pgn);
        remember({ id: saved.lastInsertRowid, accountId: account.id, myColour: game.myColour, result: game.result }, positions);
        for (const move of moves) insertMove.run(saved.lastInsertRowid, move.ply, move.san, move.clockMs, move.spentMs);
      }
      return added;
    },

    /**
     * One page, newest first. The cursor marks the last game seen, so page 200 costs the
     * same as page 1 and a game arriving mid-scroll can't cause repeats.
     */
    page(user: User, filter: GameFilter, cursor: string | undefined, size = 50): GamePage {
      const { where, values } = filterSql(user, filter);
      const [playedAt, id] = (cursor ?? "").split("_").map(Number);
      const after = cursor ? "AND (g.played_at, g.id) < (@cursorAt, @cursorId)" : "";
      const rows = db.prepare(`
        SELECT ${summaryColumns} FROM games g JOIN linked_accounts a ON a.id = g.account_id
        WHERE ${where} ${after} ORDER BY g.played_at DESC, g.id DESC LIMIT @limit`,
      ).all({ ...values, limit: size + 1, ...(cursor && { cursorAt: playedAt, cursorId: id }) }) as SummaryRow[];
      const { total } = db.prepare(`SELECT COUNT(*) AS total FROM games g WHERE ${where}`).get(values) as { total: number };
      const games = rows.slice(0, size).map((row) => ({ ...row, rated: row.rated === 1 }));
      const last = games.at(-1);
      return { games, total, nextCursor: rows.length > size && last ? `${last.playedAt}_${last.id}` : null };
    },

    /** The top few games in a chosen order, for the chat. */
    top(user: User, filter: GameFilter, { sort, limit }: GameSearch): { games: GameSummary[]; total: number } {
      const { where, values } = filterSql(user, filter);
      const rows = db.prepare(`
        SELECT ${summaryColumns} FROM games g JOIN linked_accounts a ON a.id = g.account_id
        WHERE ${where} ${sorts[sort].only} ORDER BY ${sorts[sort].order}, g.played_at DESC, g.id DESC LIMIT @limit`,
      ).all({ ...values, limit }) as SummaryRow[];
      const total = db.prepare(`SELECT COUNT(*) FROM games g WHERE ${where}`).pluck().get(values) as number;
      return { games: rows.map((row) => ({ ...row, rated: row.rated === 1 })), total };
    },

    /** Opponents and openings that fit what is being typed. Counts match the game list's, variants included. */
    search(user: User, typed: string): SearchAnswer {
      const opponents = findOpponents.all({ userId: user.id, typed, limit: SEARCH_LIMIT }) as SearchAnswer["opponents"];
      return { opponents, openings: findOpenings(typed, everyOpening.all(user.id) as FoundOpening[], SEARCH_LIMIT) };
    },

    /** A few games by number, in the order asked for. */
    summaries: (user: User, ids: number[]): GameSummary[] => ids.flatMap((id) => {
      const row = findOne.get(id, user.id) as (SummaryRow & { initialFen: string | null }) | undefined;
      if (!row) return [];
      const { initialFen: _fen, ...summary } = row;
      return [{ ...summary, rated: row.rated === 1 }];
    }),

    /** One part of the wall, in the order asked for. */
    closeUp: (user: User, ids: number[]) => someGames.all({ ids: JSON.stringify(ids), userId: user.id }) as WallGame[],

    /** Every game, variants included, as small as we can make it. */
    wall(user: User): Wall {
      const rows = everyGame.all(user.id) as { id: number; result: string | null; at: number }[];
      return { ids: rows.map((row) => row.id), results: rows.map((row) => row.result?.[0] ?? "-").join(""), at: rows.map((row) => row.at), timeZone: user.timezone };
    },

    find(user: User, id: number): GameDetail | undefined {
      const row = findOne.get(id, user.id) as (SummaryRow & { initialFen: string | null }) | undefined;
      return row && { ...row, rated: row.rated === 1, moves: findMoves.all(id) as GameMove[] };
    },
  };
}
export type GameRepository = ReturnType<typeof createGameRepository>;
