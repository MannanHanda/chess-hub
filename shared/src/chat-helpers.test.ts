import { expect, test } from "vitest";
import { findOpenings, localDay, matchOpening, periodRange, resultsByPartOfDay } from "./index.ts";

test("named periods, with weeks starting on Monday", () => {
  const today = "2026-12-23"; // a Wednesday
  expect(periodRange("this_week", today)).toEqual({ from: "2026-12-21", to: today });
  expect(periodRange("last_week", today)).toEqual({ from: "2026-12-14", to: "2026-12-20" });
  expect(periodRange("last_month", today)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  expect(periodRange("last_30_days", today)).toEqual({ from: "2026-11-24", to: today });
  expect(periodRange("last_year", "2026-01-01")).toEqual({ from: "2025-01-01", to: "2025-12-31" });
  expect(periodRange("this_week", "2026-12-27")).toEqual({ from: "2026-12-21", to: "2026-12-27" }); // a Sunday
  expect(periodRange("all_time", today)).toEqual({});
});

test("a day belongs to the player's time zone", () => {
  expect(localDay(Date.UTC(2026, 6, 1, 23, 30), "Europe/London")).toBe("2026-07-02");
  expect(localDay(Date.UTC(2026, 11, 1, 23, 30), "Europe/London")).toBe("2026-12-01");
});

test("opening names as people write them", () => {
  const played = ["Sicilian Defense", "Queen's Pawn Game", "Owen Defense", "Caro-Kann Defense", "Caro-Kann Defense: Advance Variation", "Ruy Lopez", "King's Indian Defense", "Queen's Pawn Game: London System", "Réti Opening"];
  const cases = {
    "Owen's Defence": "Owen Defense", owens: "Owen Defense", "caro kann": "Caro-Kann Defense", "Caro-Kann Advance": "Caro-Kann Defense: Advance Variation",
    "the Spanish": "Ruy Lopez", "Kings Indian": "King's Indian Defense", "London System": "Queen's Pawn Game: London System", Reti: "Réti Opening", "sicilian defence": "Sicilian Defense",
  };
  for (const [asked, name] of Object.entries(cases)) expect(matchOpening(asked, played), asked).toBe(name);
  expect(matchOpening("Grünfeld Defence", played)).toBeNull();
  expect(matchOpening("", played)).toBeNull();
});

test("a few letters find openings, whole ones before their variations", () => {
  const line = (name: string, games: number) => ({ name, games, wins: games, draws: 0, losses: 0 });
  const lines = [line("Sicilian Defense: Najdorf Variation", 5), line("Sicilian Defense", 2), line("Sicilian Defense: Open", 9), line("King's Indian Attack", 3), line("Ruy Lopez: Morphy Defense", 4)];
  const names = (typed: string, limit = 9) => findOpenings(typed, lines, limit).map(({ name }) => name);
  expect(findOpenings("sicil", lines, 1)).toEqual([line("Sicilian Defense", 16)]);
  expect(names("Sicilian Defence")).toEqual(["Sicilian Defense", "Sicilian Defense: Open", "Sicilian Defense: Najdorf Variation"]);
  expect(names("naj sic")).toEqual(["Sicilian Defense: Najdorf Variation"]);
  expect(names("kings ind")).toEqual(["King's Indian Attack"]);
  expect(names("spanish")).toEqual(["Ruy Lopez", "Ruy Lopez: Morphy Defense"]);
  expect(names("de")).toEqual([]);
  expect(names("defense")).toHaveLength(4);
  expect(names("zzz")).toEqual([]);
  expect(names("!")).toEqual([]);
});

test("hours gather into parts of the day without losing a game", () => {
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, games: 2, wins: hour < 6 ? 2 : 1, draws: 0, losses: hour < 6 ? 0 : 1, score: null }));
  const parts = resultsByPartOfDay(hours);
  expect(parts.map(({ part, games, score }) => [part, games, score])).toEqual([["midnight to 6am", 12, 1], ["morning", 12, 0.5], ["afternoon", 12, 0.5], ["evening", 12, 0.5]]);
  expect(resultsByPartOfDay([])[0]!.score).toBeNull();
});
