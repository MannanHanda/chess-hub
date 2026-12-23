import { expect, test } from "vitest";
import { afterResult, buildReport, gapStrength, leftAt20, openingTable, ratingChanges, ratingProgress, resultsByClock, resultsByHour, timeUse, type StatGame } from "./index.ts";

const HOUR = 3_600_000;
let nextId = 0;
function game(changes: Partial<StatGame> = {}): StatGame {
  const id = ++nextId;
  const playedAt = changes.playedAt ?? id * HOUR;
  return {
    id, accountId: 1, source: "chesscom", timeClass: "blitz", startedAt: playedAt - 300_000, playedAt, localHour: 12,
    localMonth: "2026-12", rated: true, colour: "white", result: "win", ending: "resignation", rating: 1500, opening: "Italian Game",
    baseSeconds: 180, spentMs: [], clockAt20Ms: null, ...changes,
  };
}
const ids = (games: StatGame[]) => new Set(games.map((one) => one.id));

test("rating changes skip unrated games and never cross accounts or time controls", () => {
  const games = [
    game({ rating: 1500 }), game({ rating: 1500, rated: false }), game({ rating: 1510 }),
    game({ rating: 900, timeClass: "bullet" }), game({ rating: 2000, accountId: 2, source: "lichess" }), game({ rating: 1490 }),
  ];
  expect([...ratingChanges(games).values()]).toEqual([10, -20]);
});

test("a period's change starts from the game before it, or says there wasn't one", () => {
  const games = [game({ rating: 1500 }), game({ rating: 1520 }), game({ rating: 1560 })];
  const later = ids(games.slice(1));
  expect(ratingProgress(games, later, games[1]!.playedAt)[0]).toMatchObject({ change: 40, periodChange: { value: 60, from: "before" }, peak: { rating: 1560 } });
  expect(ratingProgress(games, ids(games), null)[0]).toMatchObject({ change: 60, periodChange: { value: 60, from: "first" } });
});

test("opening points add up to the whole change, and sites are kept apart", () => {
  const games = [
    game({ rating: 1500 }), game({ rating: 1512, opening: "Italian Game: Two Knights" }), game({ rating: 1505, colour: "black", opening: "French Defense", result: "draw" }),
    game({ rating: 2000, source: "lichess", accountId: 2 }), game({ rating: 1993, source: "lichess", accountId: 2, result: "loss" }),
  ];
  const rows = openingTable(games, ratingChanges(games), "family");
  expect(rows[0]).toMatchObject({ name: "Italian Game", colour: "white", games: 4, score: 0.75, ratingChange: { chesscom: 12, lichess: -7 } });
  expect(rows[1]).toMatchObject({ name: "French Defense", score: 0.5, ratingChange: { chesscom: -7 } });
  expect(openingTable(games, new Map(), "line")).toHaveLength(3);
});

test("time is shared out by blocks of ten own moves, ignoring daily games and gaps", () => {
  const spentMs = [...Array(10).fill(1000), ...Array(10).fill(3000), null];
  const [use, ...others] = timeUse([game({ spentMs }), game({ spentMs, timeClass: "daily", baseSeconds: null })]);
  expect(others).toEqual([]);
  expect(use!.blocks.map((block) => block.share)).toEqual([0.25, 0.75, 0, 0, 0]);
  expect(use!.byMove).toHaveLength(20);
  expect(use!.byMove[10]).toEqual({ move: 11, seconds: 3, games: 1 });
});

test("low on time means under 10%, exactly", () => {
  expect(leftAt20(game({ clockAt20Ms: 90_000 }))).toBe(0.5);
  const bands = resultsByClock([game({ clockAt20Ms: 17_999, result: "loss" }), game({ clockAt20Ms: 18_000 }), game({ clockAt20Ms: null })]);
  expect(bands.map((band) => band.games)).toEqual([1, 1, 0, 0]);
  expect(bands[3]!.score).toBeNull();
});

test("the game after a loss counts only within ten minutes and in the same time control", () => {
  const loss = game({ result: "loss", playedAt: 1000 * HOUR });
  const at = (minutes: number, changes: Partial<StatGame> = {}) =>
    game({ startedAt: loss.playedAt + minutes * 60_000, playedAt: loss.playedAt + minutes * 60_000 + 60_000, ...changes });
  const soon = at(10, { result: "draw" });
  expect(afterResult([loss, soon], ids([soon])).afterLoss).toMatchObject({ games: 1, score: 0.5 });
  const late = at(11);
  expect(afterResult([loss, late], ids([late])).afterLoss.games).toBe(0);
  const otherSpeed = at(1, { timeClass: "bullet" });
  expect(afterResult([loss, otherSpeed], ids([otherSpeed])).afterLoss.games).toBe(0);
});

test("hours with no games have no score, rather than zero", () => {
  const hours = resultsByHour([game({ localHour: 23, result: "loss" })]);
  expect(hours).toHaveLength(24);
  expect(hours[23]).toMatchObject({ games: 1, score: 0 });
  expect(hours[5]!.score).toBeNull();
});

test("findings need enough games and a gap that isn't luck", () => {
  const many = (count: number, changes: Partial<StatGame>) => Array.from({ length: count }, () => game(changes));
  const even = [...many(50, { result: "win" }), ...many(50, { result: "loss" })];
  const report = (games: StatGame[]) => buildReport({ history: games, chosen: ids(games), periodStart: null, skipped: 0 });
  expect(report(even).findings).toEqual([]);

  even.slice(25, 75).forEach((one) => { one.opening = "French Defense"; });
  const weakLine = many(30, { result: "loss", opening: "Bird Opening" });
  const [finding] = report([...even, ...weakLine]).findings;
  expect(finding).toMatchObject({ kind: "opening" });
  expect(finding!.text).toContain("0% in the Bird Opening (30 games)");

  expect(gapStrength({ games: 19, wins: 19, draws: 0, losses: 0 }, { games: 100, wins: 0, draws: 0, losses: 100 })).toBe(0);
});

test("no games at all is an ordinary answer, not a crash", () => {
  const report = buildReport({ history: [], chosen: new Set(), periodStart: null, skipped: 0 });
  expect(report.overall).toMatchObject({ games: 0, score: null });
  expect(report.findings).toEqual([]);
});
