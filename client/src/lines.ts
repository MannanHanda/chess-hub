import type { Colour } from "@chess-hub/shared";
import { Chess } from "chess.js";

/** ["e4", "c5", "Nf3"] becomes "1 e4 c5 2 Nf3". */
export const writtenLine = (moves: readonly string[]) => moves.map((san, index) => (index % 2 === 0 ? `${index / 2 + 1} ${san}` : san)).join(" ");

/** One move with its number: "3 Bb5" for White, "3… a6" for Black. "ply" counts each side's moves separately, from 1. */
export const writtenMove = (san: string, ply: number) => `${Math.ceil(ply / 2)}${ply % 2 === 1 ? "" : "…"} ${san}`;

export const toMove = (movesPlayed: number): Colour => (movesPlayed % 2 === 0 ? "white" : "black");

/** Plays as much of a line as is legal. An address can be typed by hand, so it may hold anything. */
export function playLine(line: readonly string[]): { chess: Chess; legal: string[]; lastMove: { from: string; to: string } | undefined } {
  const chess = new Chess();
  const legal: string[] = [];
  let lastMove: { from: string; to: string } | undefined;
  for (const san of line) {
    try {
      const { from, to } = chess.move(san);
      legal.push(san);
      lastMove = { from, to };
    } catch { break; }
  }
  return { chess, legal, lastMove };
}

/** Where "forward" goes: back along the way we came, or else whatever was played most. */
export function nextMove(line: readonly string[], furthest: readonly string[], mostPlayed: string | undefined): string | undefined {
  const onTheWay = line.length < furthest.length && line.every((san, index) => furthest[index] === san);
  return onTheWay ? furthest[line.length] : mostPlayed;
}
