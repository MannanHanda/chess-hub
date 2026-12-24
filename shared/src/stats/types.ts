import type { Colour, Ending, Result, Source, TimeClass } from "../games.ts";

/** Everything the stats need to know about one game. Standard chess with a known result only. */
export interface StatGame {
  id: number;
  accountId: number;
  source: Source;
  timeClass: TimeClass;
  startedAt: number | null;
  playedAt: number;
  /** The player's own hour (0 to 23) and month ("2026-12"), in their time zone. */
  localHour: number;
  localMonth: string;
  rated: boolean;
  colour: Colour;
  result: Result;
  ending: Ending;
  /** After the game. */
  rating: number | null;
  oppRating: number | null;
  opponent: string;
  opening: string | null;
  baseSeconds: number | null;
  /** Time spent on each of the player's own moves, in order. Null where a clock reading is missing. */
  spentMs: (number | null)[];
  /** The player's own clock after their 20th move. Null if they didn't play one. */
  clockAt20Ms: number | null;
}

/** Below this many games a percentage says very little, and the page must say so. */
export const SMALL_SAMPLE = 20;

export interface Tally { games: number; wins: number; draws: number; losses: number }

export function tally(games: readonly Pick<StatGame, "result">[]): Tally {
  const count = { games: games.length, wins: 0, draws: 0, losses: 0 };
  for (const { result } of games) {
    if (result === "win") count.wins++;
    else if (result === "draw") count.draws++;
    else count.losses++;
  }
  return count;
}

/** (wins + half of draws) / games, from 0 to 1. Null for no games, because 0 would be a claim. */
export function score(count: Tally): number | null {
  return count.games === 0 ? null : (count.wins + count.draws / 2) / count.games;
}

export function groupBy<Item, Key>(items: readonly Item[], keyOf: (item: Item) => Key): Map<Key, Item[]> {
  const groups = new Map<Key, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

export const inOrder = (games: readonly StatGame[]) =>
  games.toSorted((a, b) => a.playedAt - b.playedAt || a.id - b.id);

/** Ratings only compare within one account and one time control. */
export const ratingPool = (game: StatGame) => `${game.accountId}/${game.timeClass}`;
