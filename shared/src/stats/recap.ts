import type { Result, Source, TimeClass } from "../games.ts";
import { groupBy, inOrder, ratingPool, SMALL_SAMPLE, tally, type StatGame, type Tally } from "./types.ts";

/** Someone back after a year has thousands of new games. The latest hundred is plenty to look at. */
const RESULTS_SHOWN = 100;

export interface RatingMove {
  source: Source;
  timeClass: TimeClass;
  games: number;
  /** The rating going in. Null when these were the first rated games there. */
  before: number | null;
  after: number;
  /** A new highest rating reached in these games, the old one, and the game that did it. Null if there wasn't one. */
  peak: { rating: number; before: number; gameId: number } | null;
}

export interface Recap extends Tally {
  from: number;
  to: number;
  /** The latest hundred, oldest first. */
  results: { id: number; result: Result }[];
  ratings: RatingMove[];
}

/** What happened in every game that ended after a moment. Null when nothing did. */
export function recap(history: readonly StatGame[], since: number): Recap | null {
  const games = inOrder(history.filter((game) => game.playedAt > since));
  const [first] = games;
  if (!first) return null;

  const rated = history.filter((game) => game.rated && game.rating !== null);
  const ratings = [...groupBy(rated, ratingPool).values()].flatMap((pool): RatingMove[] => {
    const ordered = inOrder(pool);
    const before = ordered.filter((game) => game.playedAt <= since);
    const during = ordered.slice(before.length);
    const last = during.at(-1);
    if (!last) return [];
    const highest = (list: StatGame[]) => list.reduce((top, game) => (game.rating! > top.rating! ? game : top));
    const top = highest(during);
    const oldTop = before.length >= SMALL_SAMPLE ? highest(before).rating! : null;
    // A new account beats its own best every few games, so a peak only counts once there is some history.
    const peak = oldTop !== null && top.rating! > oldTop ? { rating: top.rating!, before: oldTop, gameId: top.id } : null;
    return [{ source: last.source, timeClass: last.timeClass, games: during.length, before: before.at(-1)?.rating ?? null, after: last.rating!, peak }];
  }).sort((a, b) => b.games - a.games);

  return { ...tally(games), from: first.playedAt, to: games.at(-1)!.playedAt, results: games.slice(-RESULTS_SHOWN).map(({ id, result }) => ({ id, result })), ratings };
}

/**
 * The highest rated opponent beaten in each time control on each site. Kept apart because a 2000 in one is
 * not a 2000 in another. Rated games only, and not games the opponent walked away from.
 */
export function bestWins(history: readonly StatGame[]): StatGame[] {
  const wins = history.filter((game) => game.result === "win" && game.rated && game.oppRating !== null && game.ending !== "abandoned");
  return [...groupBy(wins, (game) => `${game.source}/${game.timeClass}`).values()]
    .map((group) => group.reduce((best, game) => (game.oppRating! > best.oppRating! || (game.oppRating === best.oppRating && game.playedAt > best.playedAt) ? game : best)))
    .sort((a, b) => a.source.localeCompare(b.source) || b.oppRating! - a.oppRating!);
}
