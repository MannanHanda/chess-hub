import { z } from "zod";

/** Periods worked out by code, because an AI can get "last week" wrong. "custom" uses two dates. */
export const periodSchema = z.enum([
  "all_time", "today", "yesterday", "this_week", "last_week", "this_month", "last_month", "this_year", "last_year",
  "last_30_days", "last_90_days", "custom",
]);
export type Period = z.infer<typeof periodSchema>;

/** Both days are included. A missing one means no limit on that side. */
export interface DayRange { from?: string; to?: string }

const DAY_MS = 86_400_000;
const add = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** Weeks start on Monday. "today" is the player's own calendar day. */
export function periodRange(period: Exclude<Period, "custom">, today: string): DayRange {
  const year = Number(today.slice(0, 4));
  const monthStart = `${today.slice(0, 7)}-01`;
  const monday = add(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  switch (period) {
    case "all_time": return {};
    case "today": return { from: today, to: today };
    case "yesterday": return { from: add(today, -1), to: add(today, -1) };
    case "this_week": return { from: monday, to: today };
    case "last_week": return { from: add(monday, -7), to: add(monday, -1) };
    case "this_month": return { from: monthStart, to: today };
    case "last_month": return { from: `${add(monthStart, -1).slice(0, 7)}-01`, to: add(monthStart, -1) };
    case "this_year": return { from: `${year}-01-01`, to: today };
    case "last_year": return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };
    case "last_30_days": return { from: add(today, -29), to: today };
    case "last_90_days": return { from: add(today, -89), to: today };
  }
}
