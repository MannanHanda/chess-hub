import { KNOWN_DEPTH, type Colour, type Result } from "@chess-hub/shared";
import type { Db } from "../db/connect.ts";
import { positionKey } from "./names.ts";

/** One early position of a game, and what was played from it. */
export interface Reached { position: number; ply: number; move: string | null }

/**
 * Turns a position into a whole number, always the same one ("cyrb53"). A number takes a fifth
 * of the room the written position would, and is quicker to look up. It uses 53 bits, the most a
 * JavaScript number holds exactly. Among a million positions, the chance that any two share
 * one is about 1 in 18,000.
 */
export function fingerprint(fen: string): number {
  const key = positionKey(fen);
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let index = 0; index < key.length; index++) {
    const code = key.charCodeAt(index);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

/**
 * The positions of a game worth remembering. A position that comes back counts once, from its
 * first time. If you change this or the fingerprint, add a migration that empties game_positions
 * and raise OPENINGS_VERSION, so every game is gone through again.
 */
export function earlyPositions(fens: readonly string[], sans: readonly string[]): Reached[] {
  const seen = new Set<number>();
  const reached: Reached[] = [];
  for (let ply = 0; ply < fens.length && ply <= KNOWN_DEPTH; ply++) {
    const position = fingerprint(fens[ply]!);
    if (seen.has(position)) continue;
    seen.add(position);
    reached.push({ position, ply, move: sans[ply] ?? null });
  }
  return reached;
}

const points = { win: 2, draw: 1, loss: 0 } as const;

/** Writes a game's positions down. Safe to do twice. Games without a result are left out, as they are from every stat. */
export function createPositionWriter(db: Db) {
  const add = db.prepare("INSERT OR IGNORE INTO game_positions (account_id, position, game_id, ply, move, as_white, points) VALUES (?, ?, ?, ?, ?, ?, ?)");
  return (game: { id: number | bigint; accountId: number; myColour: Colour; result: Result | null }, reached: readonly Reached[]) => {
    if (!game.result) return;
    for (const { position, ply, move } of reached) add.run(game.accountId, position, game.id, ply, move, game.myColour === "white" ? 1 : 0, points[game.result]);
  };
}
