import { findings, type Finding } from "./findings.ts";
import { afterResult, resultsByHour, type AfterResult, type HourRow } from "./habits.ts";
import { lossSplit, type LossSplit } from "./losses.ts";
import { openingTable, type OpeningRow } from "./openings.ts";
import { ratingChanges, ratingProgress, type RatingProgress } from "./ratings.ts";
import { playingStyle, type PlayingStyle } from "./style.ts";
import { resultsByClock, timeUse, type ClockBand, type TimeUse } from "./time.ts";
import { score, tally, type StatGame, type Tally } from "./types.ts";

export interface StatsReport {
  overall: Tally & { score: number | null };
  /** Games left out because they are variants, or the site gave no result. */
  skipped: number;
  findings: Finding[];
  ratings: RatingProgress[];
  /** The most played only. "total" says how many there are altogether. */
  openings: Record<"families" | "lines", { rows: OpeningRow[]; total: number }>;
  losses: LossSplit;
  time: { use: TimeUse[]; byClock: ClockBand[] };
  habits: { byHour: HourRow[]; after: AfterResult };
  style: PlayingStyle;
}

interface Inputs {
  /** Every game the player has, so that "the game before this one" always means what it says. */
  history: readonly StatGame[];
  /** The ids of the games the filter picked. */
  chosen: ReadonlySet<number>;
  /** When the filter's date range starts, if it has one. */
  periodStart: number | null;
  skipped: number;
}

const OPENING_ROWS = 200;
const mostPlayed = (rows: OpeningRow[]) => ({ rows: rows.slice(0, OPENING_ROWS), total: rows.length });

/** The whole stats page in one answer. Pure: it reads nothing but its inputs. */
export function buildReport({ history, chosen, periodStart, skipped }: Inputs): StatsReport {
  const games = history.filter((game) => chosen.has(game.id));
  const changes = ratingChanges(history);
  const overall = tally(games);
  const families = openingTable(games, changes, "family");
  const byClock = resultsByClock(games);
  const after = afterResult(history, chosen);
  return {
    overall: { ...overall, score: score(overall) },
    skipped,
    findings: findings({ games, openings: families, after, clock: byClock }),
    ratings: ratingProgress(history, chosen, periodStart, changes),
    openings: { families: mostPlayed(families), lines: mostPlayed(openingTable(games, changes, "line")) },
    losses: lossSplit(games),
    time: { use: timeUse(games), byClock },
    habits: { byHour: resultsByHour(games), after },
    style: playingStyle(games, families),
  };
}
