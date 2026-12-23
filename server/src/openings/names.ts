import { readFileSync } from "node:fs";
import { pieceCount } from "@chess-hub/shared/replay";

/** Raise this when openings.json or the rule below changes: every game is then named again. */
export const OPENINGS_VERSION = 1;

export interface OpeningName { eco: string; name: string }
export type OpeningLookup = Record<string, [eco: string, name: string]>;

/** A position without its move counters, so the same position always gives the same key. */
export function positionKey(fen: string): string {
  return fen.split(" ").slice(0, 4).join(" ");
}

/**
 * Steps back from the end of the game until a position has a name. Working from
 * positions rather than moves means an opening reached in a different order still counts.
 */
export function nameOpening(fens: readonly string[], lookup: OpeningLookup): OpeningName | null {
  for (let index = fens.length - 1; index >= 0; index--) {
    const found = lookup[positionKey(fens[index]!)];
    if (found) return { eco: found[0], name: found[1] };
  }
  return null;
}

let fewest: number | undefined;
/** No named position has fewer pieces than this, so a replay can stop once there are fewer. */
export function fewestPieces(): number {
  fewest ??= Math.min(...Object.keys(openingLookup()).map(pieceCount));
  return fewest;
}

let loaded: OpeningLookup | undefined;
export function openingLookup(): OpeningLookup {
  loaded ??= (JSON.parse(readFileSync(new URL("./openings.json", import.meta.url), "utf8")) as { positions: OpeningLookup }).positions;
  return loaded;
}
