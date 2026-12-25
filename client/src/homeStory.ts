import type { Home, Wall } from "@chess-hub/shared";
import { formatDay, formatNumber, formatRating, plural, sourceNames, timeClassNames } from "./format.ts";

/*
  The sentences that join Home together. They only put words around numbers that
  shared/src/stats already worked out, so nothing is calculated here but a difference.
*/
type Recap = NonNullable<Home["recap"]>;

interface Visit {
  /** Nobody has opened Home in this browser before. */
  first: boolean;
  /** Their very first import is still running. */
  arriving: boolean;
  games: number;
  recap: Recap["kind"] | null;
}

/** Under the greeting: what this page is about to tell you. */
export function introduction({ first, arriving, games, recap }: Visit): string {
  if (arriving) return games === 0 ? "We're fetching your games, newest first. Your story starts as soon as they arrive." : "We're still reading your games, newest first. Here's how your story starts.";
  if (games === 0) return "There are no games here yet. Play one, and your story starts with it.";
  if (first) return `We've read ${games === 1 ? "your first game" : `${formatNumber(games)} of your games`}. Here's the story so far.`;
  return recap === "new" ? "Here's what's new, what stands out, and what to try next." : "Nothing new since your last visit, so here's where you left off.";
}

function results({ games, wins, draws, losses }: Recap): string {
  if (games === 1) return `${wins ? "won" : draws ? "drew" : losses ? "lost" : "played"} your only game`;
  if (wins === 0) return `played ${plural(games, "game")}`;
  if (wins === games) return games === 2 ? "won both games" : `won all ${plural(games, "game")}`;
  return `won ${wins} of your ${plural(games, "game")}`;
}

/** The recap as one sentence. It follows the rating with the most games behind it, and names its site. */
export function recapLine(recap: Recap, now = Date.now()): string {
  const day = formatDay(recap.to, now);
  const start = recap.kind === "new" ? "You" : day === "Today" || day === "Yesterday" ? `${day} you` : `On ${day} you`;
  const [move] = recap.ratings;
  if (!move || move.before === null) return `${start} ${results(recap)}.`;
  const change = move.after - move.before;
  const moved = change === 0 ? `stayed at ${formatRating(move.after)}` : `went ${change > 0 ? "up" : "down"} ${formatRating(Math.abs(change))} to ${formatRating(move.after)}`;
  return `${start} ${results(recap)}, and your ${sourceNames[move.source]} ${timeClassNames[move.timeClass].toLowerCase()} rating ${moved}.`;
}

const month = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
/** "May 2021", when the oldest game was played. */
export const firstMonth = (wall: Wall) => month.format(wall.at[0]! * 1000);
