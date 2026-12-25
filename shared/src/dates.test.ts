import { expect, test } from "vitest";
import { localClock, nextDay, startOfDay } from "./dates.ts";
import { withTimeSpent } from "./stats/clock.ts";

test("a day starts at local midnight, in winter, summer and on clock-change days", () => {
  const at = (day: string) => new Date(startOfDay(day, "Europe/London")).toISOString();
  expect(at("2026-12-01")).toBe("2026-12-01T00:00:00.000Z");
  expect(at("2026-07-01")).toBe("2026-06-30T23:00:00.000Z");
  expect(at("2026-03-29")).toBe("2026-03-29T00:00:00.000Z");
  expect(at("2026-03-30")).toBe("2026-03-29T23:00:00.000Z");
  expect(at("2026-10-26")).toBe("2026-10-26T00:00:00.000Z");
  expect(nextDay("2026-12-31")).toBe("2027-01-01");
});

test("the local clock agrees with the browser's own, on clock-change days too", () => {
  // Lord Howe Island moves its clocks by half an hour, Kathmandu is 5:45 ahead, and St John's is 3:30 behind.
  for (const timeZone of ["Europe/London", "America/St_Johns", "Asia/Kathmandu", "Australia/Lord_Howe", "Pacific/Auckland"]) {
    const clock = localClock(timeZone);
    const format = new Intl.DateTimeFormat("en-GB", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit" });
    for (let at = Date.UTC(2026, 0, 1); at < Date.UTC(2027, 0, 1); at += 23 * 60_000 + 7) {
      const parts = Object.fromEntries(format.formatToParts(at).map(({ type, value }) => [type, value]));
      const month = `${parts.year}-${parts.month}`;
      const { hour, ...date } = clock(at);
      if (hour !== Number(parts.hour) || date.day !== `${month}-${parts.day}` || date.month !== month) expect.fail(`${timeZone} at ${at}`);
    }
  }
});

test("time spent adds the increment back, and a gap in the clocks is not invented", () => {
  const moves = withTimeSpent(
    [{ san: "e4", clockMs: 181_000 }, { san: "e5", clockMs: 170_000 }, { san: "d4", clockMs: null }, { san: "d5", clockMs: 172_500 }, { san: "c4", clockMs: 90_000 }],
    { baseMs: 180_000, incrementMs: 2_000, blackStarts: false },
  );
  expect(moves.map((move) => move.spentMs)).toEqual([1_000, 12_000, null, 0, null]);
});
