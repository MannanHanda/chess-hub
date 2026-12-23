export interface PgnMove { san: string; clockMs: number | null }

const token = /\{([^}]*)\}|([()])|(\$\d+)|(\d+\.(?:\.\.)?)|(1-0|0-1|1\/2-1\/2|\*)|([^\s{}()]+)/g;
const clock = /\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/;

export function pgnHeader(pgn: string, name: string): string | null {
  return new RegExp(`^\\[${name} "([^"]*)"\\]`, "m").exec(pgn)?.[1] ?? null;
}

/**
 * Reads the moves and clock times out of a PGN, the standard text format for a game.
 * It doesn't check the moves are legal, so odd games are kept rather than lost.
 */
export function readMoves(pgn: string): PgnMove[] {
  const text = pgn.replace(/^\[[^\n]*\]\s*$/gm, "");
  const moves: PgnMove[] = [];
  let depth = 0; // inside brackets are side lines, not the game
  for (const [, comment, bracket, , , , san] of text.matchAll(token)) {
    if (bracket) depth += bracket === "(" ? 1 : -1;
    if (depth > 0) continue;
    if (san) moves.push({ san, clockMs: null });
    const reading = comment ? clock.exec(comment) : null;
    const move = moves.at(-1);
    if (reading && move) {
      const [, hours, minutes, seconds] = reading;
      move.clockMs = Math.round((Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)) * 1000);
    }
  }
  return moves;
}
