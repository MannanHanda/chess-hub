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
export const plural = (count: number, word: string) => `${whole.format(count)} ${word}${count === 1 ? "" : "s"}`;

/** 180 seconds and 2 becomes "3+2"; half a minute becomes "½+0". */
export function timeControl(game: Pick<GameSummary, "baseSeconds" | "incrementSeconds">): string {
  if (game.baseSeconds === null) return "Days per move";
  const minutes = game.baseSeconds / 60;
  const base = minutes === 0.5 ? "½" : minutes === 0.25 ? "¼" : String(Math.round(minutes * 100) / 100);
  return `${base}+${game.incrementSeconds ?? 0}`;
}
