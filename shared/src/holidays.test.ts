import { expect, test } from "vitest";
import { nextDay } from "./dates.ts";
import { holidayOn } from "./holidays.ts";

// Scotland's list from https://www.gov.uk/bank-holidays.json, read 24 December 2026. The one-off World Cup holiday in 2026 is left out.
const official = `2025-01-01 2025-01-02 2025-04-18 2025-05-05 2025-05-26 2025-08-04 2025-12-01 2025-12-25 2025-12-26
2026-01-01 2026-01-02 2026-04-03 2026-05-04 2026-05-25 2026-08-03 2026-11-30 2026-12-25 2026-12-28
2027-01-01 2027-01-04 2027-03-26 2027-05-03 2027-05-31 2027-08-02 2027-11-30 2027-12-27 2027-12-28
2028-01-03 2028-01-04 2028-04-14 2028-05-01 2028-05-29 2028-08-07 2028-11-30 2028-12-25 2028-12-26
2029-01-01 2029-01-02 2029-03-30 2029-05-07 2029-05-28 2029-08-06 2029-11-30 2029-12-25 2029-12-26`.split(/\s+/);

test("every official Scottish bank holiday is known", () => {
  expect(official.filter((day) => holidayOn(day) === null)).toEqual([]);
});

test("ordinary days are left alone", () => {
  const extra: string[] = [];
  for (let day = "2026-01-05"; day < "2026-12-24"; day = nextDay(day)) if (holidayOn(day) && !official.includes(day)) extra.push(day);
  expect(extra).toEqual(["2026-04-04", "2026-04-05", "2026-04-06"]); // the rest of the Easter weekend
  expect(holidayOn("2027-01-05")).toBeNull();
  expect(holidayOn("2026-01-04")).toBeNull(); // a Sunday
  expect(holidayOn("2026-12-24")).toBe("Christmas and New Year");
});
