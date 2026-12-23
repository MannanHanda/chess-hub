import { groupBy, inOrder, ratingPool, score, tally, type StatGame, type Tally } from "./types.ts";

export interface HourRow extends Tally { hour: number; score: number | null }

/** Results by the hour the game was played, in the player's own time zone. */
export function resultsByHour(games: readonly StatGame[]): HourRow[] {
  const hours = groupBy(games, (game) => game.localHour);
  return Array.from({ length: 24 }, (_, hour) => {
    const count = tally(hours.get(hour) ?? []);
    return { hour, ...count, score: score(count) };
  });
}

export interface AfterResult { afterLoss: Tally & { score: number | null }; afterWin: Tally & { score: number | null } }

const SOON_MS = 10 * 60_000;

/**
 * Results in the very next game after a loss, and after a win. It counts only if it is the
 * same time control and starts within ten minutes of the last one ending.
 * Needs the whole history, so that a game knows what came just before it.
 */
export function afterResult(history: readonly StatGame[], chosen: ReadonlySet<number>): AfterResult {
  const after = { win: [] as StatGame[], loss: [] as StatGame[] };
  for (const pool of groupBy(history, ratingPool).values()) {
    const games = inOrder(pool);
    for (let index = 1; index < games.length; index++) {
      const previous = games[index - 1]!;
      const game = games[index]!;
      if (!chosen.has(game.id) || game.startedAt === null || previous.result === "draw") continue;
      const gap = game.startedAt - previous.playedAt;
      if (gap >= 0 && gap <= SOON_MS) after[previous.result].push(game);
    }
  }
  const summary = (games: StatGame[]) => {
    const count = tally(games);
    return { ...count, score: score(count) };
  };
  return { afterLoss: summary(after.loss), afterWin: summary(after.win) };
}

export const partsOfDay = [
  { part: "midnight to 6am", from: 0, to: 6 }, { part: "morning", from: 6, to: 12 },
  { part: "afternoon", from: 12, to: 18 }, { part: "evening", from: 18, to: 24 },
] as const;

/** The same results as resultsByHour, gathered into four parts of the day. */
export function resultsByPartOfDay(byHour: readonly HourRow[]) {
  return partsOfDay.map(({ part, from, to }) => {
    const count = { games: 0, wins: 0, draws: 0, losses: 0 };
    for (const row of byHour) {
      if (row.hour < from || row.hour >= to) continue;
      count.games += row.games; count.wins += row.wins; count.draws += row.draws; count.losses += row.losses;
    }
    return { part, ...count, score: score(count) };
  });
}
