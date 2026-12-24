import type { TimeClass } from "../games.ts";
import { partsOfDay } from "./habits.ts";
import type { OpeningRow } from "./openings.ts";
import { groupBy, SMALL_SAMPLE, tally, type StatGame } from "./types.ts";

/** Something is "yours" when it is at least half of your games. Below that, the card says you do a bit of everything. */
const MOSTLY = 0.5;

/** How someone plays, as counts. It describes and never judges: there is no "good" or "bad" style here. */
export interface PlayingStyle {
  games: number;
  /** The speed played most. */
  speed: { timeClass: TimeClass; games: number; share: number } | null;
  /** The part of the day played in most. Daily games are left out, because they last for days. */
  part: { part: (typeof partsOfDay)[number]["part"]; games: number; share: number; of: number } | null;
  /** The opening played most with each colour. "of" is how many games had a named opening with that colour. */
  white: (OpeningRow & { of: number }) | null;
  black: (OpeningRow & { of: number }) | null;
  /** How wins came about. "other" is everything else, such as an opponent leaving. */
  wins: { games: number; checkmate: number; resignation: number; time: number; other: number };
}

export function playingStyle(games: readonly StatGame[], openings: readonly OpeningRow[]): PlayingStyle {
  const most = <Key>(groups: Map<Key, StatGame[]>) => [...groups].sort((a, b) => b[1].length - a[1].length)[0];
  const speed = most(groupBy(games, (game) => game.timeClass));
  const live = games.filter((game) => game.timeClass !== "daily");
  const part = most(groupBy(live, (game) => partsOfDay.find(({ from, to }) => game.localHour >= from && game.localHour < to)!.part));
  const favourite = (colour: "white" | "black") => {
    const rows = openings.filter((row) => row.colour === colour); // already most played first
    return rows[0] ? { ...rows[0], of: rows.reduce((sum, row) => sum + row.games, 0) } : null;
  };
  const won = games.filter((game) => game.result === "win");
  const by = (ending: StatGame["ending"]) => won.filter((game) => game.ending === ending).length;
  const [checkmate, resignation, time] = [by("checkmate"), by("resignation"), by("time")];
  return {
    games: tally(games).games,
    speed: speed ? { timeClass: speed[0], games: speed[1].length, share: speed[1].length / games.length } : null,
    part: part ? { part: part[0], games: part[1].length, share: part[1].length / live.length, of: live.length } : null,
    white: favourite("white"), black: favourite("black"),
    wins: { games: won.length, checkmate, resignation, time, other: won.length - checkmate - resignation - time },
  };
}

const partWords = { "midnight to 6am": "Late-night", morning: "Morning", afternoon: "Afternoon", evening: "Evening" } as const;

/** The big words on the card, such as "Evening blitz player". Made by rule from the counts above. */
export function styleTitle({ games, speed, part }: PlayingStyle): string {
  if (!speed || games < SMALL_SAMPLE) return "Just getting started";
  const pace = speed.share >= MOSTLY ? speed.timeClass : "all-speeds";
  if (pace === "daily") return "Daily player";
  const title = `${part && part.share >= MOSTLY ? `${partWords[part.part]} ` : ""}${pace} player`;
  return title[0]!.toUpperCase() + title.slice(1);
}
