import { expect, test } from "vitest";
import { clockText, comingUp, directionsUrl, googleMapsUrl, matchesPlace, mayBeOutOfDate, nextVisit, placeClock, placeInputSchema, reopensOn, tonight, type Place, type PlaceSession } from "./places.ts";

const session = (weekday: number, start: string, end: string | null = null): PlaceSession => ({ weekday, start, end, cost: "", level: "", termTimeOnly: false });
const place = (changes: Partial<Place>): Place => ({
  id: 1, name: "Test Club", kind: "club", lat: 55.86, lng: -4.25, address: "1 Test Street", website: "", suits: "", notes: "",
  beginners: null, boards: null, style: null, status: "live", source: "test", lastChecked: "2026-12-24", sessions: [], closures: [], ...changes,
});
const at = (day: string, time = "12:00") => placeClock(Date.parse(`${day}T${time}:00Z`));

// 24 December 2026 is a Thursday.
test("tonight, on three different days", () => {
  const monday = place({ sessions: [session(1, "19:15")] });
  const thursday = place({ sessions: [session(4, "18:00", "19:30")] });
  const answers = ["2026-12-24", "2026-12-28", "2026-12-29"].map((day) => [monday, thursday].map((club) => tonight(club, at(day)).length));
  expect(answers).toEqual([[0, 1], [1, 0], [0, 0]]);
});

test("a finished session isn't tonight, and an afternoon one never is", () => {
  const club = place({ sessions: [session(4, "15:30", "16:30"), session(4, "18:00", "19:30")] });
  expect(tonight(club, at("2026-12-24")).map((visit) => visit.session.start)).toEqual(["18:00"]);
  expect(tonight(club, at("2026-12-24", "19:29"))).toHaveLength(1);
  expect(tonight(club, at("2026-12-24", "19:30"))).toHaveLength(0);
  expect(tonight(place({ sessions: [session(4, "21:00", "01:00")] }), at("2026-12-24", "23:30"))).toHaveLength(1);
});

test("a club closed for the holidays opens again on the right day", () => {
  const club = place({ sessions: [session(1, "19:15")], closures: [{ from: "2026-12-22", to: "2027-01-05", reason: "" }, { from: "2027-01-06", to: "2027-01-10", reason: "" }] });
  expect(reopensOn(club, "2026-12-28")).toBe("2027-01-11");
  expect(reopensOn(club, "2027-01-11")).toBeNull();
  expect(tonight(club, at("2026-12-28"))).toHaveLength(0);
  expect(comingUp(club, at("2026-12-28"), 14)).toHaveLength(0);
  expect(nextVisit(club, at("2026-12-28"))?.day).toBe("2027-01-11");
  expect(nextVisit(place({}), at("2026-12-28"))).toBeNull();
});

test("days follow Glasgow's clock in summer", () => {
  // Glasgow is an hour ahead of UTC in July, so late Sunday there is already Monday.
  expect(at("2026-07-05", "23:30")).toEqual({ day: "2026-07-06", minute: 30 });
  expect(at("2026-12-24", "19:15")).toEqual({ day: "2026-12-24", minute: 1155 });
});

test("details go stale after 90 days", () => {
  expect(mayBeOutOfDate({ lastChecked: "2026-12-24" }, "2027-03-24")).toBe(false);
  expect(mayBeOutOfDate({ lastChecked: "2026-12-24" }, "2027-03-25")).toBe(true);
  expect(mayBeOutOfDate({ lastChecked: null }, "2026-12-24")).toBe(true);
});

test("filters never count an unknown as a yes", () => {
  const now = at("2026-12-24");
  expect(matchesPlace(place({}), { beginners: "yes" }, now)).toBe(false);
  expect(matchesPlace(place({ beginners: true, boards: true, style: "both" }), { beginners: "yes", boards: "yes", style: "casual" }, now)).toBe(true);
  expect(matchesPlace(place({ style: "competitive" }), { style: "casual" }, now)).toBe(false);
  expect(matchesPlace(place({ sessions: [session(3, "19:00")] }), { when: "week" }, now)).toBe(true);
});

test("times read naturally, and unsafe details are refused", () => {
  expect(["19:15", "19:00", "00:30", "12:00", "09:05"].map(clockText)).toEqual(["7:15pm", "7pm", "12:30am", "12pm", "9:05am"]);
  const { id: _id, lastChecked: _checked, ...input } = place({});
  expect(placeInputSchema.safeParse({ ...input, confirmed: true }).success).toBe(true);
  expect(placeInputSchema.safeParse({ ...input, confirmed: true, website: "javascript:alert(1)" }).success).toBe(false);
  expect(placeInputSchema.safeParse({ ...input, confirmed: true, lat: -4.25, lng: 55.86 }).success).toBe(false);
});

test("Google Maps links carry the whole address, whatever is in it", () => {
  const address = "Café & Bar, 17-21 Nithsdale Road #2, Glasgow G41 2AL";
  const search = new URL(googleMapsUrl(address));
  expect(search.origin + search.pathname).toBe("https://www.google.com/maps/search/");
  expect(Object.fromEntries(search.searchParams)).toEqual({ api: "1", query: address });
  expect(Object.fromEntries(new URL(directionsUrl(address)).searchParams)).toEqual({ api: "1", destination: address });
});
