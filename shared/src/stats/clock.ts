import type { GameMove } from "../games.ts";

/**
 * Time spent on a move: the previous clock, minus this clock, plus the increment.
 * The increment is added back because the site adds it to the clock after the move,
 * which hides that much thinking. Never below zero (sites correct for lag).
 */
export function timeSpent(previousMs: number, nowMs: number, incrementMs: number): number {
  return Math.max(0, Math.round(previousMs - nowMs + incrementMs));
}

/**
 * Adds plies and time spent to a list of moves with clock readings.
 * Each side has its own clock, so a move is compared with the same side's last move.
 */
export function withTimeSpent(
  moves: { san: string; clockMs: number | null }[],
  options: { baseMs: number | null; incrementMs: number; blackStarts: boolean },
): GameMove[] {
  const firstPly = options.blackStarts ? 2 : 1;
  const last: (number | null)[] = [options.baseMs, options.baseMs];
  return moves.map(({ san, clockMs }, index) => {
    const ply = firstPly + index;
    const previous = last[ply % 2] ?? null;
    last[ply % 2] = clockMs;
    const spentMs =
      options.baseMs === null || previous === null || clockMs === null
        ? null
        : timeSpent(previous, clockMs, options.incrementMs);
    return { ply, san, clockMs, spentMs };
  });
}
