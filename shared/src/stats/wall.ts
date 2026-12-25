import { startOfDay } from "../dates.ts";
import type { Wall } from "../home.ts";
import type { Tally } from "./types.ts";

export interface WallYear extends Pick<Tally, "games" | "wins" | "draws" | "losses"> {
  year: number;
  /** Where this year's games start in the wall, and where the next year's do. */
  from: number;
  to: number;
}

/** The first game at or after a moment. The wall is in order, so halving the gap finds it in a few steps. */
function firstFrom(at: readonly number[], seconds: number): number {
  let low = 0;
  let high = at.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (at[middle]! < seconds) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The wall cut into calendar years, leaving out years with no games. Uses the wall's own time zone, so it always agrees with the stats. */
export function wallYears(wall: Wall): WallYear[] {
  if (wall.at.length === 0) return [];
  const { timeZone } = wall;
  const yearOf = (seconds: number) => Number(new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric" }).format(seconds * 1000));
  const years: WallYear[] = [];
  for (let year = yearOf(wall.at[0]!), last = yearOf(wall.at.at(-1)!); year <= last; year++) {
    const from = firstFrom(wall.at, startOfDay(`${year}-01-01`, timeZone) / 1000);
    const to = firstFrom(wall.at, startOfDay(`${year + 1}-01-01`, timeZone) / 1000);
    if (from === to) continue;
    const letters = wall.results.slice(from, to);
    const count = (letter: string) => letters.split(letter).length - 1;
    years.push({ year, from, to, games: to - from, wins: count("w"), draws: count("d"), losses: count("l") });
  }
  return years;
}
