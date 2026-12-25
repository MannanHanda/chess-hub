import type { AfterResult } from "./habits.ts";
import type { ClockBand } from "./time.ts";
import type { OpeningRow } from "./openings.ts";
import { groupBy, score, SMALL_SAMPLE, tally, type StatGame, type Tally } from "./types.ts";

export interface ComparedGroup {
  label: string;
  /** From 0 to 1: a score, or a share of the games. */
  share: number;
  games: number;
  /** What is being counted, if not simply games. */
  of?: "loss" | "win";
}

export interface Finding {
  kind: "opening" | "after-result" | "clock" | "flagging" | "colour" | "time-of-day";
  title: string;
  /** The whole finding as a sentence. */
  text: string;
  /** The two groups behind it, the interesting one first. */
  compare: [ComparedGroup, ComparedGroup];
  /** How unlikely this is to be luck: the gap divided by its usual random wobble. */
  strength: number;
}

const percent = (share: number) => `${Math.round(share * 100)}%`;
const count = (games: number) => `${games.toLocaleString("en-GB")} game${games === 1 ? "" : "s"}`;

/** The average squared distance of a single game's score from the group's score. */
function spread(group: Tally): number {
  const mean = score(group)!;
  return (group.wins * (1 - mean) ** 2 + group.draws * (0.5 - mean) ** 2 + group.losses * mean ** 2) / group.games;
}

/**
 * How many "standard errors" apart two groups' scores are. About 2 is where luck gets unlikely.
 * We ask "if there were no real difference, how far apart would luck put them?", so the wobble
 * comes from both groups put together. Measuring each group's own instead makes a small one look
 * far too sure of itself: 20 losses in a row would count as having no luck in it at all.
 */
export function gapStrength(a: Tally, b: Tally): number {
  if (a.games < SMALL_SAMPLE || b.games < SMALL_SAMPLE) return 0;
  const both = { games: a.games + b.games, wins: a.wins + b.wins, draws: a.draws + b.draws, losses: a.losses + b.losses };
  const wobble = Math.sqrt(spread(both) * (1 / a.games + 1 / b.games));
  return wobble === 0 ? 0 : Math.abs(score(a)! - score(b)!) / wobble;
}

const without = (all: Tally, part: Tally): Tally => ({
  games: all.games - part.games, wins: all.wins - part.wins, draws: all.draws - part.draws, losses: all.losses - part.losses,
});

const partsOfDay = [
  { name: "between midnight and 6am", from: 0, to: 6 },
  { name: "in the morning", from: 6, to: 12 },
  { name: "in the afternoon", from: 12, to: 18 },
  { name: "in the evening", from: 18, to: 24 },
];

interface Inputs { games: readonly StatGame[]; openings: OpeningRow[]; after: AfterResult; clock: ClockBand[] }

/**
 * Picks up to three findings by plain rules. Each kind offers its strongest candidate, and
 * only gaps that luck rarely makes are kept. Openings and times of day try many groups, and
 * the best of many looks strong by luck alone, so they have to clear a higher bar.
 */
export function findings({ games, openings, after, clock }: Inputs): Finding[] {
  const all = tally(games);
  const candidates: Finding[] = [];
  const offer = (finding: Finding, needed: number) => {
    if (finding.strength >= needed) candidates.push(finding);
  };

  const colours = groupBy(games, (game) => game.colour);
  const white = tally(colours.get("white") ?? []);
  const black = tally(colours.get("black") ?? []);

  for (const row of openings) {
    const colour = row.colour === "white" ? "White" : "Black";
    const rest = without(row.colour === "white" ? white : black, row);
    if (rest.games < SMALL_SAMPLE) continue;
    offer({
      kind: "opening", strength: gapStrength(row, rest), title: `${row.name} as ${colour}`,
      compare: [{ label: "Score in this opening", share: row.score, games: row.games }, { label: `Other games as ${colour}`, share: score(rest)!, games: rest.games }],
      text: `As ${colour} you score ${percent(row.score)} in the ${row.name} (${count(row.games)}), and ${percent(score(rest)!)} in your other games as ${colour} (${count(rest.games)}).`,
    }, 3);
  }

  const { afterLoss, afterWin } = after;
  if (afterLoss.score !== null && afterWin.score !== null) {
    offer({
      kind: "after-result", strength: gapStrength(afterLoss, afterWin), title: "Straight after a loss",
      compare: [{ label: "Score after a loss", share: afterLoss.score, games: afterLoss.games }, { label: "Score after a win", share: afterWin.score, games: afterWin.games }],
      text: `You score ${afterLoss.score < afterWin.score ? "lower" : "higher"} straight after a loss: ${percent(afterLoss.score)} (${count(afterLoss.games)}), against ${percent(afterWin.score)} straight after a win (${count(afterWin.games)}).`,
    }, 2);
  }

  const low = clock[0];
  if (low && low.score !== null) {
    const rest = clock.slice(1).reduce<Tally>((sum, band) => ({
      games: sum.games + band.games, wins: sum.wins + band.wins, draws: sum.draws + band.draws, losses: sum.losses + band.losses,
    }), { games: 0, wins: 0, draws: 0, losses: 0 });
    if (rest.games > 0) {
      offer({
        kind: "clock", strength: gapStrength(low, rest), title: "Short of time after move 20",
        compare: [{ label: "Score with under 10% left", share: low.score, games: low.games }, { label: "Score with more", share: score(rest)!, games: rest.games }],
        text: `With under 10% of your time left after move 20 you score ${percent(low.score)} (${count(low.games)}). With more time than that you score ${percent(score(rest)!)} (${count(rest.games)}).`,
      }, 2);
    }
  }

  // Do you lose on time more than the people you beat do?
  const timed = games.filter((game) => game.timeClass !== "daily");
  const lost = timed.filter((game) => game.result === "loss");
  const won = timed.filter((game) => game.result === "win");
  if (lost.length >= SMALL_SAMPLE && won.length >= SMALL_SAMPLE) {
    const mine = lost.filter((game) => game.ending === "time").length / lost.length;
    const theirs = won.filter((game) => game.ending === "time").length / won.length;
    const wobble = Math.sqrt((mine * (1 - mine)) / lost.length + (theirs * (1 - theirs)) / won.length);
    offer({
      kind: "flagging", strength: wobble === 0 ? 0 : Math.abs(mine - theirs) / wobble, title: "Losing on time",
      compare: [{ label: "Of your losses", share: mine, games: lost.length, of: "loss" }, { label: "Of your opponents' losses", share: theirs, games: won.length, of: "win" }],
      text: `${percent(mine)} of your losses are on time (${count(lost.length)}). Your opponents lose on time in ${percent(theirs)} of your wins (${count(won.length)}).`,
    }, 2);
  }

  if (white.games > 0 && black.games > 0) {
    offer({
      kind: "colour", strength: gapStrength(white, black), title: "White or Black",
      compare: [{ label: "Score as White", share: score(white)!, games: white.games }, { label: "Score as Black", share: score(black)!, games: black.games }],
      text: `You score ${percent(score(white)!)} as White (${count(white.games)}) and ${percent(score(black)!)} as Black (${count(black.games)}).`,
    }, 2);
  }

  for (const part of partsOfDay) {
    const during = tally(games.filter((game) => game.localHour >= part.from && game.localHour < part.to));
    const rest = without(all, during);
    if (during.games === 0 || rest.games === 0) continue;
    offer({
      kind: "time-of-day", strength: gapStrength(during, rest), title: `Playing ${part.name}`,
      compare: [{ label: "Score then", share: score(during)!, games: during.games }, { label: "Rest of the day", share: score(rest)!, games: rest.games }],
      text: `You score ${percent(score(during)!)} ${part.name} (${count(during.games)}), and ${percent(score(rest)!)} the rest of the day (${count(rest.games)}).`,
    }, 2.5);
  }

  const bestOfKind = [...groupBy(candidates, (finding) => finding.kind).values()]
    .map((group) => group.reduce((best, finding) => (finding.strength > best.strength ? finding : best)));
  return bestOfKind.sort((a, b) => b.strength - a.strength).slice(0, 3);
}
