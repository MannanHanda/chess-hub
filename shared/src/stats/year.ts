import { localClock, startOfDay } from "../dates.ts";
import type { Source } from "../games.ts";
import { ratingProgress, type RatingProgress } from "./ratings.ts";
import { bestWins } from "./recap.ts";
import { groupBy, inOrder, score, SMALL_SAMPLE, tally, type StatGame, type Tally } from "./types.ts";

/** Fewer meetings than this is chance, not a rival. */
const RIVAL_GAMES = 3;

export interface YearRating extends RatingProgress {
  /** This year's best is higher than anything before it. False when there was too little before it to say. */
  record: boolean;
}

export interface YearStory {
  year: number;
  overall: Tally & { score: number | null };
  /** Time on the player's own clock, in games that had one and recorded it. */
  thinking: { ms: number; moves: number; games: number; msPerMove: number } | null;
  /** Days with at least one game, in order. */
  days: { day: string; games: number }[];
  busiestDay: { day: string; games: number };
  /** Games started in each hour of the player's day, 0 to 23. Daily games are left out, because they last for days. */
  hours: number[];
  /** The most wins in a row, over every site and time control. */
  winningRun: { games: number; from: number; to: number } | null;
  /** Most played first. Each is one site and one time control, never mixed. */
  ratings: YearRating[];
  /** The strongest opponent beaten on each site. */
  bestWins: number[];
  /** The opponent met most often. */
  rival: (Tally & { source: Source; name: string }) | null;
}

/** The year to look back on: this one in December, last year in January, and none the rest of the time. */
export function yearToLookBackOn(day: string): number | null {
  const [year, month] = day.split("-").map(Number) as [number, number];
  return month === 12 ? year : month === 1 ? year - 1 : null;
}

/** One calendar year on the player's own clock. Null when they played nothing. */
export function yearStory(history: readonly StatGame[], year: number, timeZone: string): YearStory | null {
  const start = startOfDay(`${year}-01-01`, timeZone);
  const end = startOfDay(`${year + 1}-01-01`, timeZone);
  const games = inOrder(history.filter((game) => game.playedAt >= start && game.playedAt < end));
  if (games.length === 0) return null;

  const clock = localClock(timeZone);
  const days = [...groupBy(games, (game) => clock(game.playedAt).day)].map(([day, played]) => ({ day, games: played.length }));
  const hours = Array<number>(24).fill(0);
  const thinking = { ms: 0, moves: 0, games: 0 };
  for (const game of games) {
    if (game.timeClass === "daily") continue;
    hours[game.localHour]!++;
    const spent = game.spentMs.filter((ms) => ms !== null);
    if (spent.length === 0) continue;
    thinking.games++;
    thinking.moves += spent.length;
    thinking.ms += spent.reduce((sum, ms) => sum + ms, 0);
  }

  // Only counted, never judged: this is a year to look back on.
  let winningRun: YearStory["winningRun"] = null;
  let run: StatGame[] = [];
  for (const game of games) {
    run = game.result === "win" ? [...run, game] : [];
    if (run.length > (winningRun?.games ?? 1)) winningRun = { games: run.length, from: run[0]!.playedAt, to: game.playedAt };
  }

  const ratings = ratingProgress(history, new Set(games.map((game) => game.id)), start).map((rating): YearRating => {
    const before = history.filter((game) => game.rated && game.rating !== null && game.playedAt < start && game.accountId === rating.accountId && game.timeClass === rating.timeClass);
    return { ...rating, record: before.length >= SMALL_SAMPLE && before.every((game) => game.rating! < rating.peak.rating) };
  }).sort((a, b) => b.games - a.games);

  const met = [...groupBy(games, (game) => `${game.source}/${game.opponent.toLowerCase()}`).values()]
    .sort((a, b) => b.length - a.length || b.at(-1)!.playedAt - a.at(-1)!.playedAt)[0]!;
  const rival = met.length < RIVAL_GAMES ? null : { ...tally(met), source: met[0]!.source, name: met.at(-1)!.opponent };

  const wins = [...groupBy(bestWins(games), (game) => game.source).values()].map(([best]) => best!.id);
  const overall = tally(games);
  return {
    year, overall: { ...overall, score: score(overall) }, thinking: thinking.games > 0 ? { ...thinking, msPerMove: thinking.ms / thinking.moves } : null,
    days, busiestDay: days.reduce((most, day) => (day.games > most.games ? day : most)), hours, winningRun, ratings, bestWins: wins, rival,
  };
}
