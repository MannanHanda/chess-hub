import type { Home } from "@chess-hub/shared";
import { expect, test } from "vitest";
import { firstMonth, introduction, recapLine } from "./homeStory.ts";

type Recap = NonNullable<Home["recap"]>;
const noon = (day: number) => new Date(2026, 11, day, 12).getTime();
const bullet = { source: "chesscom", timeClass: "bullet", games: 6, before: 1580, after: 1565, peak: null } as const;
const recap = (parts: Partial<Recap>): Recap => ({ kind: "new", games: 6, wins: 2, draws: 0, losses: 4, from: noon(25), to: noon(25), results: [], ratings: [], ...parts });
const line = (parts: Partial<Recap>) => recapLine(recap(parts), noon(25));

test("says what happened in one sentence, naming the site the rating belongs to", () => {
  expect(line({ ratings: [bullet] })).toBe("You won 2 of your 6 games, and your Chess.com bullet rating went down 15 to 1565.");
  expect(line({ ratings: [{ ...bullet, source: "lichess", after: 1604 }] })).toBe("You won 2 of your 6 games, and your Lichess bullet rating went up 24 to 1604.");
  expect(line({ ratings: [{ ...bullet, after: 1580 }] })).toContain("bullet rating stayed at 1580.");
});

test("leaves the rating out when there is nothing to compare it with", () => {
  expect(line({})).toBe("You won 2 of your 6 games.");
  expect(line({ ratings: [{ ...bullet, before: null }] })).toBe("You won 2 of your 6 games.");
});

test("reads naturally for one game, a clean sweep and no wins", () => {
  expect(line({ games: 1, wins: 0, losses: 1 })).toBe("You lost your only game.");
  expect(line({ games: 1, wins: 0, draws: 1, losses: 0 })).toBe("You drew your only game.");
  expect(line({ games: 2, wins: 2, losses: 0 })).toBe("You won both games.");
  expect(line({ games: 5, wins: 5, losses: 0 })).toBe("You won all 5 games.");
  expect(line({ games: 4, wins: 0 })).toBe("You played 4 games.");
});

test("names the day when it is the last day of play", () => {
  expect(line({ kind: "last_day" })).toBe("Today you won 2 of your 6 games.");
  expect(line({ kind: "last_day", to: noon(24) })).toBe("Yesterday you won 2 of your 6 games.");
  expect(line({ kind: "last_day", to: noon(18) })).toBe("On Friday 18 December you won 2 of your 6 games.");
});

test("introduces the page differently to a stranger, a regular and someone still importing", () => {
  const visit = { first: false, arriving: false, games: 600, recap: "new" } as const;
  expect(introduction(visit)).toContain("what's new");
  expect(introduction({ ...visit, recap: "last_day" })).toContain("Nothing new since your last visit");
  expect(introduction({ ...visit, first: true, recap: "last_day" })).toBe("We've read 600 of your games. Here's the story so far.");
  expect(introduction({ ...visit, first: true, arriving: true })).toContain("still reading");
  expect(introduction({ ...visit, first: true, arriving: true, games: 0, recap: null })).toContain("fetching");
  expect(introduction({ ...visit, games: 0, recap: null })).toContain("no games here yet");
});

test("knows when the story began", () => {
  expect(firstMonth({ ids: [1, 2], results: "wl", at: [new Date(2021, 4, 9).getTime() / 1000, noon(1) / 1000], timeZone: "Europe/London" })).toBe("May 2021");
});
