import { gapStrength } from "./findings.ts";
import { groupBy, score, SMALL_SAMPLE, type Tally } from "./types.ts";

export interface MoveResults extends Tally { position: number; move: string; gameId: number; ply: number }

/** A position where the player has properly tried more than one move. */
export interface Choice {
  position: number;
  /** A game that got here, and after how many moves. */
  gameId: number;
  ply: number;
  /** Games in which one of the moves below was played. */
  games: number;
  /** The move played most. */
  usual: Tally & { move: string };
  /** The move whose results differ most from it, allowing for luck. */
  other: Tally & { move: string };
  /** How far apart the two are, in units of the usual random wobble. */
  strength: number;
  /** How many gaps this big luck alone would make in the whole list, on average. 0.2 means one list in five. */
  byLuck: number;
  /** Bigger than luck can easily explain, allowing for how many pairs were compared. */
  standsOut: boolean;
}
export interface Choices { compared: number; list: Choice[] }

/** With this many expected from luck alone, or fewer, a gap is worth a look: at worst one list in four has a false one. */
const LUCK_ALLOWED = 0.25;

/**
 * The share of the time luck alone makes a gap this strong or stronger, in either direction.
 * It is the area under both ends of the bell curve (the formula is Numerical Recipes' "erfcc",
 * right to about seven digits).
 */
export function luckShare(strength: number): number {
  const z = Math.abs(strength) / Math.SQRT2;
  const t = 1 / (1 + z / 2);
  const terms = [-1.26551223, 1.00002368, 0.37409196, 0.09678418, -0.18628806, 0.27886807, -1.13520398, 1.48851587, -0.82215223, 0.17087277];
  return t * Math.exp(-z * z + terms.reduceRight((sum, term) => sum * t + term, 0));
}

/**
 * Finds the positions where a player has a habit and an alternative, and compares how they did.
 * Someone with fifty such positions will always have a few big gaps by luck alone, so the bar
 * rises with the number of pairs compared.
 */
export function choices(rows: readonly MoveResults[]): Choices {
  const pairs: Omit<Choice, "byLuck" | "standsOut">[] = [];
  let compared = 0;
  for (const [position, moves] of groupBy(rows, (row) => row.position)) {
    const tried = moves.filter((move) => move.games >= SMALL_SAMPLE).sort((a, b) => b.games - a.games || a.move.localeCompare(b.move));
    const usual = tried[0];
    if (!usual || tried.length < 2) continue;
    compared += tried.length - 1;
    const strengths = tried.slice(1).map((other) => ({ other, strength: gapStrength(usual, other) }));
    const { other, strength } = strengths.reduce((best, one) => (one.strength > best.strength ? one : best));
    const plain = ({ move, games, wins, draws, losses }: MoveResults) => ({ move, games, wins, draws, losses });
    pairs.push({ position, gameId: usual.gameId, ply: usual.ply, games: tried.reduce((sum, move) => sum + move.games, 0), usual: plain(usual), other: plain(other), strength });
  }
  const list = pairs.map((pair) => {
    const byLuck = compared * luckShare(pair.strength);
    return { ...pair, byLuck, standsOut: byLuck <= LUCK_ALLOWED };
  });
  return { compared, list: list.sort((a, b) => b.strength - a.strength || b.games - a.games) };
}

/** Which of the two did better, if either. */
export const betterOf = ({ usual, other }: Pick<Choice, "usual" | "other">) => (score(other)! > score(usual)! ? other : usual);
