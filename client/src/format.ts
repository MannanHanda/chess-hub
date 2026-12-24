import type { Ending, GameSummary, Source, TimeClass } from "@chess-hub/shared";

export const sourceNames: Record<Source, string> = { chesscom: "Chess.com", lichess: "Lichess" };
export const timeClassNames: Record<TimeClass, string> = {
  ultrabullet: "UltraBullet", bullet: "Bullet", blitz: "Blitz", rapid: "Rapid", classical: "Classical", daily: "Daily",
};
export const endingNames: Record<Ending, string> = {
  checkmate: "checkmate", resignation: "resignation", time: "time", agreement: "agreement", repetition: "repetition",
  stalemate: "stalemate", insufficient: "not enough pieces", fifty_move: "50-move rule", abandoned: "abandoned", other: "other",
};

const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const whole = new Intl.NumberFormat("en-GB");

export const formatDate = (at: number) => shortDate.format(at);
export const formatDateTime = (at: number) => dateTime.format(at);
export const formatNumber = (value: number) => whole.format(value);
export const plural = (count: number, word: string) => `${whole.format(count)} ${word}${count === 1 ? "" : word.endsWith("s") ? "es" : "s"}`;

/** 180 seconds and 2 becomes "3+2"; half a minute becomes "½+0". */
export function timeControl(game: Pick<GameSummary, "baseSeconds" | "incrementSeconds">): string {
  if (game.baseSeconds === null) return "Days per move";
  const minutes = game.baseSeconds / 60;
  const base = minutes === 0.5 ? "½" : minutes === 0.25 ? "¼" : String(Math.round(minutes * 100) / 100);
  return `${base}+${game.incrementSeconds ?? 0}`;
}

export const signed = (value: number) => (value > 0 ? `+${whole.format(value)}` : value < 0 ? `−${whole.format(-value)}` : "0");

const ago = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });
export function formatAgo(at: number, now = Date.now()): string {
  const minutes = Math.round((at - now) / 60_000);
  if (minutes > -1) return "just now";
  if (minutes > -60) return ago.format(minutes, "minute");
  if (minutes > -1440) return ago.format(Math.round(minutes / 60), "hour");
  return ago.format(Math.round(minutes / 1440), "day");
}

/** "in 12 minutes" or "in 2 hours". */
export function formatSoon(at: number, now = Date.now()): string {
  const minutes = Math.max(1, Math.round((at - now) / 60_000));
  return minutes < 90 ? ago.format(minutes, "minute") : ago.format(Math.round(minutes / 60), "hour");
}

const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
const longDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
/** "Today", "Yesterday", "Friday 18 December", or "3 May 2025" for other years. */
export function formatDay(at: number, now = Date.now()): string {
  const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(now) - midnight(at)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return new Date(at).getFullYear() === new Date(now).getFullYear() ? weekday.format(at) : longDay.format(at);
}
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
export const formatTime = (at: number) => clock.format(at);

/** Hour 0 is "midnight", 12 is "noon", 23 is "11pm". */
export const formatHour = (hour: number) => (hour === 0 ? "midnight" : hour === 12 ? "noon" : `${hour % 12}${hour < 12 ? "am" : "pm"}`);
const calendarDay = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
/** "2026-06-22" becomes "Monday 22 June". */
export const formatCalendarDay = (day: string) => calendarDay.format(Date.parse(day));

/** Ratings are written without a comma. */
export const formatRating = (value: number) => String(Math.round(value));

export const resultWords = { win: "Won", draw: "Drew", loss: "Lost" } as const;
export const outcome = (game: Pick<GameSummary, "result" | "ending">) =>
  game.result ? `${resultWords[game.result]} by ${endingNames[game.ending]}` : "No result";
