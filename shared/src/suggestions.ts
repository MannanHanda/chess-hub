import type { StatsReport } from "./stats/index.ts";

/** Four questions worth asking, chosen from what this player's own games show. */
export function suggestQuestions(report: StatsReport): string[] {
  const { findings, openings, ratings, losses, habits } = report;
  if (report.overall.games === 0) return [];
  const fromFinding = {
    opening: null, clock: "What happens when I'm short of time?", "after-result": "Am I worse after a loss?",
    flagging: "Why do I keep losing on time?", colour: "Am I better as White or Black?", "time-of-day": "What time of day do I play best?",
  } as const;
  const main = ratings.toSorted((a, b) => b.games - a.games)[0];
  const opening = openings.families.rows[0];
  const ideas = [
    ...findings.map((finding) => fromFinding[finding.kind]),
    opening && `How am I doing with the ${opening.name} as ${opening.colour === "white" ? "White" : "Black"}?`,
    main && `How has my ${main.timeClass} rating changed this month?`,
    losses.losses > 0 && "Show me my worst loss this month",
    habits.after.afterLoss.games > 0 && "Am I worse after a loss?",
    "Which opening should I work on?", losses.endings.some(({ ending }) => ending === "time") && "Why do I keep losing on time?", "How am I doing this year?", "What time of day do I play best?",
  ];
  return [...new Set(ideas.filter((idea): idea is string => Boolean(idea)))].slice(0, 4);
}
