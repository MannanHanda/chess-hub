import type { TimeClass } from "../games.ts";
import { groupBy, score, tally, type StatGame, type Tally } from "./types.ts";

export const moveBlocks = ["1 to 10", "11 to 20", "21 to 30", "31 to 40", "41 and over"] as const;
/** Average time is drawn up to this move. Few games go further. */
const LAST_MOVE = 60;

/** Daily games have no running clock, so they are left out of every time stat. */
export const isTimed = (game: StatGame) => game.timeClass !== "daily" && game.baseSeconds !== null;

export interface TimeUse {
  timeClass: TimeClass;
  games: number;
  /** Share of all thinking time spent in each block of ten moves. Adds up to 1. */
  blocks: { block: (typeof moveBlocks)[number]; share: number }[];
  /** Average seconds on the player's own move 1, 2, 3 and so on. */
  byMove: { move: number; seconds: number; games: number }[];
}

export function timeUse(games: readonly StatGame[]): TimeUse[] {
  const timed = games.filter((game) => isTimed(game) && game.spentMs.some((spent) => spent !== null));
  return [...groupBy(timed, (game) => game.timeClass)].map(([timeClass, group]) => {
    const blocks = [0, 0, 0, 0, 0];
    const sums = Array.from({ length: LAST_MOVE }, () => ({ total: 0, games: 0 }));
    for (const game of group) {
      game.spentMs.forEach((spent, index) => {
        if (spent === null) return;
        blocks[Math.min(4, Math.floor(index / 10))]! += spent;
        const move = sums[index];
        if (move) {
          move.total += spent;
          move.games++;
        }
      });
    }
    const all = blocks.reduce((sum, block) => sum + block, 0);
    return {
      timeClass,
      games: group.length,
      blocks: blocks.map((spent, index) => ({ block: moveBlocks[index]!, share: all === 0 ? 0 : spent / all })),
      byMove: sums.flatMap(({ total, games: count }, index) =>
        count === 0 ? [] : [{ move: index + 1, seconds: total / count / 1000, games: count }]),
    };
  }).sort((a, b) => b.games - a.games);
}

export const clockBands = ["Under 10%", "10 to 25%", "25 to 50%", "Over 50%"] as const;
export interface ClockBand extends Tally { band: (typeof clockBands)[number]; score: number | null }

/** The share of the starting time left after the player's 20th move. Can pass 1 with an increment. */
export const leftAt20 = (game: StatGame) =>
  !isTimed(game) || game.clockAt20Ms === null ? null : game.clockAt20Ms / (game.baseSeconds! * 1000);

/** Results by how much time was left after move 20. "Under 10%" is what we call low on time. */
export function resultsByClock(games: readonly StatGame[]): ClockBand[] {
  const groups = groupBy(games.filter((game) => leftAt20(game) !== null), (game): number => {
    const left = leftAt20(game)!;
    return left < 0.1 ? 0 : left < 0.25 ? 1 : left <= 0.5 ? 2 : 3;
  });
  return clockBands.map((band, index) => {
    const count = tally(groups.get(index) ?? []);
    return { band, ...count, score: score(count) };
  });
}
