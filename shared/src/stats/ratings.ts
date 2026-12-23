import type { Source, TimeClass } from "../games.ts";
import { groupBy, inOrder, ratingPool, type StatGame } from "./types.ts";

type Rated = StatGame & { rating: number };
const isRated = (game: StatGame): game is Rated => game.rated && game.rating !== null;

/**
 * Rating change from each game: its rating minus the previous rated game's, in the same
 * account and time control. The first rated game has nothing before it, so it has no change.
 * Always pass the whole history, or the first game of a period would lose its change.
 */
export function ratingChanges(history: readonly StatGame[]): Map<number, number> {
  const changes = new Map<number, number>();
  for (const pool of groupBy(history.filter(isRated), ratingPool).values()) {
    const games = inOrder(pool) as Rated[];
    for (let index = 1; index < games.length; index++) {
      changes.set(games[index]!.id, games[index]!.rating - games[index - 1]!.rating);
    }
  }
  return changes;
}

export interface RatingPoint { at: number; rating: number }

export interface RatingProgress {
  accountId: number;
  source: Source;
  timeClass: TimeClass;
  games: number;
  first: RatingPoint;
  last: RatingPoint;
  /** Between the first and last rated games shown. */
  change: number;
  /**
   * From the last rated game before the period. When there isn't one, the first game in
   * the period is used instead and "from" says so.
   */
  periodChange: { value: number; from: "before" | "first" };
  peak: RatingPoint;
  bestMonth: { month: string; change: number } | null;
  /** The last rating of each day, which is plenty for a chart. */
  points: RatingPoint[];
}

const DAY_MS = 86_400_000;
const point = (game: Rated): RatingPoint => ({ at: game.playedAt, rating: game.rating });

/** How each rating moved over the chosen games. One entry per account and time control. */
export function ratingProgress(history: readonly StatGame[], chosen: ReadonlySet<number>, periodStart: number | null): RatingProgress[] {
  const changes = ratingChanges(history);
  const result: RatingProgress[] = [];
  for (const pool of groupBy(history.filter(isRated), ratingPool).values()) {
    const all = inOrder(pool) as Rated[];
    const games = all.filter((game) => chosen.has(game.id));
    const first = games[0];
    const last = games.at(-1);
    if (!first || !last) continue;

    const before = periodStart === null ? undefined : all.findLast((game) => game.playedAt < periodStart);
    const months = [...groupBy(games, (game) => game.localMonth)].map(([month, played]) => ({
      month, change: played.reduce((sum, game) => sum + (changes.get(game.id) ?? 0), 0),
    }));
    const byDay = groupBy(games, (game) => Math.floor(game.playedAt / DAY_MS));
    result.push({
      accountId: first.accountId, source: first.source, timeClass: first.timeClass, games: games.length,
      first: point(first), last: point(last), change: last.rating - first.rating,
      periodChange: before
        ? { value: last.rating - before.rating, from: "before" }
        : { value: last.rating - first.rating, from: "first" },
      peak: point(games.reduce((best, game) => (game.rating > best.rating ? game : best))),
      bestMonth: months.length < 2 ? null : months.reduce((best, month) => (month.change > best.change ? month : best)),
      points: [...byDay.values()].map((day) => point(day.at(-1)!)),
    });
  }
  // Most played time control first, with the sites next to each other inside it.
  const total = (timeClass: TimeClass) =>
    result.filter((row) => row.timeClass === timeClass).reduce((sum, row) => sum + row.games, 0);
  return result.sort((a, b) =>
    total(b.timeClass) - total(a.timeClass) || a.timeClass.localeCompare(b.timeClass) || a.source.localeCompare(b.source) || b.games - a.games);
}
