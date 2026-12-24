import { Chess } from "chess.js";

export interface Replay {
  /** The position after each move. The first entry is the start, so it is one longer than the moves. */
  fens: string[];
  /** The squares each move went from and to. */
  squares: { from: string; to: string }[];
  /** True if a move wasn't legal, as happens in variants. Everything before it is still here. */
  cutShort: boolean;
  /** How the final position is a draw by itself, if it is. */
  draw: "repetition" | "insufficient" | "fifty_move" | null;
}

/** How many pieces a position has. This can only go down as a game goes on. */
export const pieceCount = (fen: string) => fen.split(" ", 1)[0]!.replace(/[^a-z]/gi, "").length;

/**
 * Plays through a game's moves from the start. Never throws.
 * "fewestPieces" stops early once fewer are left, for callers who only need the opening.
 */
export function replay(moves: readonly string[], initialFen: string | null, fewestPieces = 0): Replay {
  const result: Replay = { fens: [], squares: [], cutShort: false, draw: null };
  let chess: Chess;
  try {
    chess = initialFen ? new Chess(initialFen) : new Chess();
  } catch {
    return { ...result, cutShort: moves.length > 0 };
  }
  result.fens.push(chess.fen());
  for (const san of moves) {
    try {
      const { from, to } = chess.move(san);
      result.fens.push(chess.fen());
      result.squares.push({ from, to });
      if (fewestPieces > 0 && pieceCount(result.fens.at(-1)!) < fewestPieces) return result;
    } catch {
      result.cutShort = true;
      break;
    }
  }
  if (chess.isThreefoldRepetition()) result.draw = "repetition";
  else if (chess.isInsufficientMaterial()) result.draw = "insufficient";
  else if (chess.isDrawByFiftyMoves()) result.draw = "fifty_move";
  return result;
}

/** Turns the engine's "e2e4 e7e5" into normal move names, stopping at anything that isn't a legal move. */
export function sanLine(fen: string, moves: readonly string[]): string[] {
  const chess = new Chess(fen);
  const names: string[] = [];
  try {
    for (const move of moves) names.push(chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }).san);
  } catch { /* keep what was legal */ }
  return names;
}
