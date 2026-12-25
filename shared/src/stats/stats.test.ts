import { expect, test } from "vitest";
import { afterResult, bestWins, buildReport, gapStrength, leftAt20, openingTable, playingStyle, ratingChanges, ratingProgress, recap, resultsByClock, wallYears, resultsByHour, styleTitle, timeUse, yearStory, yearToLookBackOn, type StatGame } from "./index.ts";

const HOUR = 3_600_000;
let nextId = 0;
function game(changes: Partial<StatGame> = {}): StatGame {
  const id = ++nextId;
  const playedAt = changes.playedAt ?? id * HOUR;
  return {
    id, accountId: 1, source: "chesscom", timeClass: "blitz", startedAt: playedAt - 300_000, playedAt, localHour: 12,
    localMonth: "2026-12", rated: true, colour: "white", result: "win", ending: "resignation", rating: 1500, oppRating: 1500, opponent: "Someone", opening: "Italian Game",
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

test("playing style is counted, and only named when it is most of the games", () => {
  const styleOf = (games: StatGame[]) => playingStyle(games, openingTable(games, new Map(), "family"));
  const evening = Array.from({ length: 12 }, () => game({ localHour: 20, ending: "checkmate" }));
  const rest = [...Array.from({ length: 6 }, () => game({ localHour: 9, timeClass: "rapid", result: "loss" })),
    ...Array.from({ length: 2 }, () => game({ timeClass: "daily", colour: "black", opening: "French Defense", ending: "abandoned" }))];
  const style = styleOf([...evening, ...rest]);
  expect(style).toMatchObject({
    games: 20, speed: { timeClass: "blitz", games: 12, share: 0.6 }, part: { part: "evening", games: 12, of: 18 },
    white: { name: "Italian Game", games: 18, of: 18 }, black: { name: "French Defense", games: 2 },
    wins: { games: 14, checkmate: 12, resignation: 0, time: 0, other: 2 },
  });
  expect(styleTitle(style)).toBe("Evening blitz player");
  expect(styleTitle(styleOf(evening))).toBe("Just getting started");
  const mixed = [0, 1, 2].flatMap((kind) => Array.from({ length: 10 }, () => game({ localHour: [2, 9, 20][kind]!, timeClass: (["bullet", "blitz", "rapid"] as const)[kind]! })));
  expect(styleTitle(styleOf(mixed))).toBe("All-speeds player");
  expect(styleTitle(styleOf(Array.from({ length: 20 }, () => game({ timeClass: "daily" }))))).toBe("Daily player");
  expect(styleTitle(styleOf([]))).toBe("Just getting started");
});

test("a recap covers only what is new, and says when a rating is a new best", () => {
  const old = Array.from({ length: 20 }, () => game({ rating: 1500 }));
  const since = old.at(-1)!.playedAt;
  const fresh = [game({ rating: 1510 }), game({ rating: 1505, result: "loss" }), game({ rating: 900, timeClass: "rapid" })];
  expect(recap([...fresh, ...old], since)).toMatchObject({
    games: 3, wins: 2, losses: 1, results: [{ result: "win" }, { result: "loss" }, { result: "win" }],
    // The first rapid games have nothing to be compared with, so they can't be a peak.
    ratings: [{ timeClass: "blitz", before: 1500, after: 1505, peak: { rating: 1510, before: 1500, gameId: fresh[0]!.id } }, { timeClass: "rapid", before: null, after: 900, peak: null }],
  });
  expect(recap(old, since)).toBeNull();
});

test("best wins keep sites and time controls apart, and ignore unrated and abandoned games", () => {
  const games = [
    game({ oppRating: 1700 }), game({ oppRating: 1800 }), game({ oppRating: 2500, result: "loss" }), game({ oppRating: 2600, rated: false }),
    game({ oppRating: 2700, ending: "abandoned" }), game({ oppRating: 1600, timeClass: "bullet" }), game({ oppRating: 2100, source: "lichess" }), game({ oppRating: null }),
  ];
  expect(bestWins(games).map((win) => [win.source, win.timeClass, win.oppRating])).toEqual([["chesscom", "blitz", 1800], ["chesscom", "bullet", 1600], ["lichess", "blitz", 2100]]);
});

test("the wall is cut into years by the player's own clock", () => {
  // Half an hour into 2026 in Glasgow, and the same moment is still 2025 in New York.
  const at = ["2023-06-01T12:00:00Z", "2025-12-31T23:59:00Z", "2026-01-01T00:30:00Z", "2026-05-05T12:00:00Z"].map((time) => Date.parse(time) / 1000);
  const wall = { ids: [1, 2, 3, 4], results: "wld-", at, timeZone: "Europe/London" };
  expect(wallYears(wall)).toEqual([
    { year: 2023, from: 0, to: 1, games: 1, wins: 1, draws: 0, losses: 0 },
    { year: 2025, from: 1, to: 2, games: 1, wins: 0, draws: 0, losses: 1 },
    { year: 2026, from: 2, to: 4, games: 2, wins: 0, draws: 1, losses: 0 },
  ]);
  expect(wallYears({ ...wall, timeZone: "America/New_York" }).map((year) => year.games)).toEqual([1, 2, 1]);
  expect(wallYears({ ids: [], results: "", at: [], timeZone: "Europe/London" })).toEqual([]);
});

test("a year's story uses only that year, by the player's own clock", () => {
  const at = (time: string) => Date.parse(time);
  const before = Array.from({ length: 20 }, (_, index) => game({ playedAt: at("2025-06-01T12:00:00Z") + index * HOUR, rating: 1500, result: "loss" }));
  const games = [
    // In Glasgow this is half past midnight on 1 July.
    game({ playedAt: at("2026-06-30T23:30:00Z"), localHour: 0, rating: 1510, opponent: "Rival", spentMs: [1000, null, 3000] }),
    game({ playedAt: at("2026-07-01T12:00:00Z"), rating: 1520, opponent: "rival", spentMs: [2000] }),
    game({ playedAt: at("2026-07-02T12:00:00Z"), rating: 1505, result: "loss", opponent: "RIVAL" }),
    game({ playedAt: at("2026-07-03T12:00:00Z"), rating: 900, timeClass: "daily", source: "lichess", accountId: 2, opponent: "Rival", oppRating: 1900 }),
  ];
  const next = game({ playedAt: at("2027-01-01T00:00:00Z") });
  const story = yearStory([next, ...games, ...before], 2026, "Europe/London")!;
  expect(story).toMatchObject({
    overall: { games: 4, wins: 3, losses: 1, score: 0.75 },
    thinking: { ms: 6000, moves: 3, games: 2, msPerMove: 2000 },
    days: [{ day: "2026-07-01", games: 2 }, { day: "2026-07-02", games: 1 }, { day: "2026-07-03", games: 1 }], busiestDay: { day: "2026-07-01", games: 2 },
    winningRun: { games: 2, from: games[0]!.playedAt, to: games[1]!.playedAt },
    ratings: [{ timeClass: "blitz", games: 3, periodChange: { value: 5, from: "before" }, peak: { rating: 1520 }, record: true }, { timeClass: "daily", record: false }],
    // The same name on another site may be someone else, so only three of the four meetings count.
    rival: { source: "chesscom", name: "RIVAL", games: 3, wins: 2, losses: 1 },
    bestWins: [games[1]!.id, games[3]!.id],
  });
  // The daily game isn't in any hour.
  expect(story.hours.reduce((sum, count) => sum + count, 0)).toBe(3);
  expect(yearStory(before, 2024, "Europe/London")).toBeNull();
});

test("the year to look back on is only offered around New Year", () => {
  expect(["2026-11-30", "2026-12-01", "2026-12-31", "2027-01-31", "2027-02-01"].map(yearToLookBackOn)).toEqual([null, 2026, 2026, 2026, null]);
});
