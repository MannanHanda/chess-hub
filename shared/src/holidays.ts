import { nextDay } from "./dates.ts";

const mondayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() === 1;
const plusDays = (day: string, count: number) => new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);
const firstMonday = (month: string) => { let day = `${month}-01`; while (!mondayOf(day)) day = nextDay(day); return day; };

/** Easter Sunday, by the standard rule for the Western calendar (the "anonymous Gregorian" method). */
function easterSunday(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${year}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}

/**
 * The holiday a day falls in, or null. These are Scotland's bank holidays, plus the days around Christmas,
 * New Year and Easter when clubs often stop without telling anyone. It says "check first", never "closed",
 * because we don't know. Worked out from rules, so it never runs out. One-off holidays are not included.
 */
export function holidayOn(day: string): string | null {
  const year = Number(day.slice(0, 4));
  const date = day.slice(5);
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  // 4 January is a day off when the 1st or 2nd falls on a weekend.
  if (date >= "12-24" || date <= "01-03" || (date === "01-04" && (weekday === 1 || weekday === 2))) return "Christmas and New Year";
  const easter = easterSunday(year);
  if (day >= plusDays(easter, -2) && day <= plusDays(easter, 1)) return "Easter weekend";
  if (day === firstMonday(`${year}-05`)) return "the May bank holiday";
  if (mondayOf(day) && date >= "05-25" && date <= "05-31") return "the May bank holiday";
  if (day === firstMonday(`${year}-08`)) return "the August bank holiday";
  // On a weekend, the day off moves to the Monday after.
  if (date === "11-30" || (mondayOf(day) && (date === "12-01" || date === "12-02"))) return "St Andrew's Day";
  return null;
}
