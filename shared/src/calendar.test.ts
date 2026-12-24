import { expect, test } from "vitest";
import { calendarDates, calendarFile, googleCalendarUrl } from "./calendar.ts";
import { placeClock, type PlaceSession } from "./places.ts";

const session: PlaceSession = { weekday: 4, start: "19:30", end: null, cost: "", level: "", termTimeOnly: false };
const place = { id: 7, name: "Knights, Rooks; & Co\nATTENDEE:evil", address: "1 Test Street, Glasgow", sessions: [session], closures: [{ from: "2027-01-20", to: "2027-01-22", reason: "" }] };
const now = Date.parse("2026-12-24T12:00:00Z"); // a Thursday
const link = "https://chess.example/places/7";

test("dates skip holidays, closed days and tonight once it has finished", () => {
  expect(calendarDates(place, session, placeClock(now), 3)).toEqual(["2027-01-07", "2027-01-14", "2027-01-28"]);
  expect(calendarDates({ ...place, sessions: [{ ...session, end: "21:00" }] }, session, placeClock(Date.parse("2027-01-07T21:30:00Z")), 1)).toEqual(["2027-01-14"]);
  expect(calendarDates({ ...place, closures: [{ from: "2026-01-01", to: "2030-01-01", reason: "" }] }, session, placeClock(now), 3)).toEqual([]);
});

test("a weekly file repeats with gaps, on Glasgow's clock", () => {
  const lines = calendarFile({ place, session, dates: ["2027-01-07", "2027-01-14", "2027-01-28"], link }, now).replaceAll("\r\n ", "").split("\r\n");
  expect(lines).toContain("DTSTART;TZID=Europe/London:20270107T193000");
  expect(lines).toContain("DTEND;TZID=Europe/London:20270107T213000");
  expect(lines).toContain("RRULE:FREQ=WEEKLY;COUNT=4");
  expect(lines).toContain("EXDATE;TZID=Europe/London:20270121T193000");
  expect(lines).toContain("SUMMARY:Knights\\, Rooks\\; & Co\\nATTENDEE:evil"); // a name can't add its own line
  expect(lines.find((line) => line.startsWith("DESCRIPTION"))).toContain("Two hours is a guess");
});

test("one night that ends after midnight, and long lines", () => {
  const late = { ...session, start: "22:00", end: "00:30" };
  const file = calendarFile({ place: { ...place, name: "é".repeat(90) }, session: late, dates: ["2027-01-07"], link }, now);
  expect(file).toContain("DTEND;TZID=Europe/London:20270108T003000");
  expect(file).not.toContain("FREQ=WEEKLY");
  for (const line of file.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  expect(new URL(googleCalendarUrl({ place, session: late, dates: ["2027-01-07"], link })).searchParams.get("dates")).toBe("20270107T220000/20270108T003000");
});
