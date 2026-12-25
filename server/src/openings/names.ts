import { readFileSync } from "node:fs";

/** Raise this when openings.json, the rule below or what we keep of a game's positions changes: every game is then played through again. */
export const OPENINGS_VERSION = 3;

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

let loaded: OpeningLookup | undefined;
export function openingLookup(): OpeningLookup {
  loaded ??= (JSON.parse(readFileSync(new URL("./openings.json", import.meta.url), "utf8")) as { positions: OpeningLookup }).positions;
  return loaded;
}
