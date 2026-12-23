import type { Ending } from "../games.ts";
import { groupBy, type StatGame } from "./types.ts";

export interface LossSplit { losses: number; endings: { ending: Ending; games: number; share: number }[] }

/** How the player's losses ended, most common first. */
export function lossSplit(games: readonly StatGame[]): LossSplit {
  const losses = games.filter((game) => game.result === "loss");
  const endings = [...groupBy(losses, (game) => game.ending)]
    .map(([ending, group]) => ({ ending, games: group.length, share: group.length / losses.length }))
    .sort((a, b) => b.games - a.games);
  return { losses: losses.length, endings };
}
