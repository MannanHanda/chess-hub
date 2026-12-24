/** Minutes-and-all offset of a time zone from UTC at one moment, in milliseconds. */
function zoneOffset(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const local = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return local - Math.floor(at / 1000) * 1000;
}

/** The moment a calendar day ("2026-12-01") begins in a time zone, as UTC milliseconds. */
export function startOfDay(day: string, timeZone: string): number {
  const utcMidnight = Date.parse(`${day}T00:00:00Z`);
  const guess = utcMidnight - zoneOffset(utcMidnight, timeZone);
  // Ask again at the guess: the clocks may change between the two moments.
  return utcMidnight - zoneOffset(guess, timeZone);
}

/** The calendar day after this one. */
export function nextDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

/** A reader for the local hour (0 to 23), day ("2026-12-23") and month ("2026-12") of a moment. Make it once and reuse it. */
export function localClock(timeZone: string) {
  const format = new Intl.DateTimeFormat("en-GB", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit" });
  return (at: number) => {
    const parts = format.formatToParts(at);
    const get = (type: string) => parts.find((part) => part.type === type)!.value;
    const month = `${get("year")}-${get("month")}`;
    return { hour: Number(get("hour")), month, day: `${month}-${get("day")}` };
  };
}

/** The calendar day ("2026-12-23") at a moment in a time zone. */
export function localDay(at: number, timeZone: string): string {
  return new Date(at + zoneOffset(at, timeZone)).toISOString().slice(0, 10);
}

/** Minutes since midnight on the clock in a time zone. 7:15pm is 1155. */
export function localMinute(at: number, timeZone: string): number {
  return Math.floor((at + zoneOffset(at, timeZone)) / 60_000) % 1440;
}
