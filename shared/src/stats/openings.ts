import type { Colour, Source } from "../games.ts";
import { groupBy, score, tally, type StatGame, type Tally } from "./types.ts";

export interface OpeningRow extends Tally {
  name: string;
  colour: Colour;
  score: number;
  /** Rating points gained or lost, kept apart by site because the scales differ. */
  ratingChange: Partial<Record<Source, number>>;
}

/** "Caro-Kann Defense: Advance Variation" belongs to "Caro-Kann Defense". */
export const openingFamily = (name: string) => name.split(":")[0]!;

/** Results by opening and colour, most played first. */
export function openingTable(games: readonly StatGame[], changes: ReadonlyMap<number, number>, detail: "family" | "line"): OpeningRow[] {
  const named = games.filter((game) => game.opening !== null);
  const nameOf = (game: StatGame) => (detail === "family" ? openingFamily(game.opening!) : game.opening!);
  return [...groupBy(named, (game) => `${game.colour}/${nameOf(game)}`).values()]
    .map((group) => {
      const count = tally(group);
      const ratingChange: Partial<Record<Source, number>> = {};
      for (const game of group) {
        const change = changes.get(game.id);
        if (change !== undefined) ratingChange[game.source] = (ratingChange[game.source] ?? 0) + change;
      }
      return { name: nameOf(group[0]!), colour: group[0]!.colour, ...count, score: score(count)!, ratingChange };
    })
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
}
