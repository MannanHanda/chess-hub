import type { ChoicesReport, GameMemory, PositionReport } from "@chess-hub/shared";
import { afterEach, expect, test } from "vitest";
import { createRemoval } from "../accounts/removal.ts";
import { replayOldGames } from "../openings/service.ts";
import { fakeChesscom, fakeGame } from "../testing/fake-chesscom.ts";
import { fakeSignIn, startTestServer } from "../testing/test-server.ts";

let server: Awaited<ReturnType<typeof startTestServer>>;
afterEach(() => server.stop());
const DEC = Date.UTC(2026, 11, 10) / 1000;
const lost = { mine: "resigned", theirs: "win" };
type Fake = Parameters<typeof fakeGame>[0];

/** Each game in turn, a minute apart, so "a" is the oldest. */
async function withGames(games: Omit<Fake, "id" | "endTime">[], cookie?: string) {
  const made = games.map((game, index) => fakeGame({ id: `g${index}`, endTime: DEC + index * 60, ...game }));
  server = await startTestServer({ chesscom: fakeChesscom({ "2026/12": made }).fetch, ...(cookie && { signIn: fakeSignIn }) });
  const { body } = await server.call("/api/accounts", "POST", { source: "chesscom", username: "testplayer" }, cookie);
  await server.runner.idle();
  return body.id as number;
}
const at = async (query: string, cookie?: string) => (await server.call(`/api/positions?${query}`, "GET", undefined, cookie)).body as PositionReport;
const rows = () => server.db.prepare("SELECT account_id, position, game_id, ply, move, as_white, points FROM game_positions ORDER BY 1, 2, 3").all();

test("counts what was played from a position, and how it went", async () => {
  await withGames([{ moves: "1. e4 c5 2. Nf3" }, { moves: "1. e4 c5 2. Nc3", ...lost }, { moves: "1. e4 e5", mine: "agreed", theirs: "agreed" }, { moves: "1. e4 c5", colour: "black" }]);
  expect(await at("line=e4")).toMatchObject({
    opening: { name: "King's Pawn Game" }, reached: { games: 3, wins: 1, draws: 1, losses: 1 }, ended: 0, waiting: 0,
    moves: [{ san: "c5", games: 2, wins: 1, draws: 0, losses: 1, opening: "Sicilian Defense" }, { san: "e5", games: 1, wins: 0, draws: 1, losses: 0 }],
  });
  const black = await at("line=e4.c5&colour=black");
  expect(black).toMatchObject({ reached: { games: 1 }, moves: [], ended: 1 });
});

test("the same position by another order of moves is the same position", async () => {
  await withGames([{ moves: "1. d4 d5 2. c4 e6 3. Nc3" }, { moves: "1. c4 e6 2. d4 d5 3. Nf3" }]);
  const { reached, moves, recent } = await at("line=d4.d5.c4.e6");
  expect(reached.games).toBe(2);
  expect(moves.map((move) => move.san)).toEqual(["Nc3", "Nf3"]);
  expect(recent.map(({ ply }) => ply)).toEqual([4, 4]);
  expect(recent[0]!.game.playedAt).toBeGreaterThan(recent[1]!.game.playedAt); // newest first
});

test("a game that comes back to a position counts once, by its first visit", async () => {
  await withGames([{ moves: "1. Nf3 Nf6 2. Ng1 Ng8 3. e4 e5" }]);
  const start = await at("");
  expect(start.reached.games).toBe(1);
  expect(start.moves.map((move) => move.san)).toEqual(["Nf3"]);
});

test("filters pick the same games as the rest of the app", async () => {
  await withGames([{ moves: "1. e4" }, { moves: "1. d4", timeClass: "rapid" }, { moves: "1. e4", timeClass: "rapid", rated: false }]);
  expect((await at("timeClass=rapid")).moves.map((move) => move.san).sort()).toEqual(["d4", "e4"]);
  expect((await at("timeClass=rapid&rated=true")).moves).toMatchObject([{ san: "d4", games: 1 }]);
  expect((await at("timeClass=daily"))).toMatchObject({ reached: { games: 0, wins: 0 }, moves: [], recent: [] });
});

test("variants, other starting positions and games without a result stay out", async () => {
  await withGames([{ moves: "1. e4" }, { moves: "1. e4", rules: "kingofthehill" }, { moves: "1. e4", mine: "aborted", theirs: "aborted" }]);
  expect((await at("")).reached.games).toBe(1);
  const variant = server.db.prepare("SELECT id FROM games WHERE variant <> 'standard'").pluck().get();
  expect((await server.call(`/api/positions/game/${variant}`)).body).toEqual({ steps: [], newFrom: null, waiting: 0 });
});

test("moves that can't be played are refused", async () => {
  await withGames([{}]);
  expect((await server.call("/api/positions?line=e4.e4")).status).toBe(400);
  expect((await server.call("/api/positions?line=%3Cscript%3E")).status).toBe(400);
  expect((await server.call("/api/positions/game/abc")).status).toBe(404);
});

test("a game says where it left everything played before it, and later games don't count", async () => {
  await withGames([{ moves: "1. e4 e5 2. Nf3" }, { moves: "1. e4 e5 2. Bc4 Nf6" }, { moves: "1. e4 e5 2. Bc4 Nf6 3. d3" }]);
  const ids = server.db.prepare("SELECT id FROM games ORDER BY played_at").pluck().all() as number[];
  const memory = async (index: number) => (await server.call(`/api/positions/game/${ids[index]}`)).body as GameMemory;
  expect((await memory(0)).newFrom).toBe(0); // their first game ever
  const second = await memory(1);
  expect(second.newFrom).toBe(3); // 2. Bc4 was new then
  expect(second.steps[2]).toMatchObject({ reached: { games: 3 }, moves: [{ san: "Bc4", games: 2 }, { san: "Nf3", games: 1 }] });
  expect((await memory(2)).newFrom).toBe(5);
});

test("finds a habit and its alternative, whichever colour it was", async () => {
  const many = (count: number, game: Omit<Fake, "id" | "endTime">) => Array.from({ length: count }, () => game);
  await withGames([
    ...many(5, { moves: "1. e4 c5 2. Nf3" }), ...many(25, { moves: "1. e4 c5 2. Nf3", ...lost }), ...many(24, { moves: "1. e4 c5 2. Nc3" }), ...many(3, { moves: "1. e4 c5 2. d4" }),
    ...many(20, { moves: "1. d4 d5", colour: "black" }), ...many(20, { moves: "1. d4 Nf6", colour: "black" }),
  ]);
  const { compared, places, list } = (await server.call("/api/positions/choices")).body as ChoicesReport;
  expect([compared, places]).toEqual([2, 2]);
  expect(list[0]).toMatchObject({ line: ["e4", "c5"], colour: "white", games: 54, usual: { move: "Nf3", games: 30, wins: 5 }, other: { move: "Nc3", games: 24, wins: 24 }, standsOut: true });
  expect(list[1]).toMatchObject({ line: ["d4"], colour: "black", standsOut: false });
  expect(list[0]).not.toHaveProperty("gameId");
});

test("nobody else can see them", async () => {
  await withGames([{ moves: "1. e4" }], "person=ann");
  const game = server.db.prepare("SELECT id FROM games").pluck().get();
  expect((await at("", "person=ann")).reached.games).toBe(1);
  expect((await at("", "person=bob"))).toMatchObject({ reached: { games: 0 }, recent: [] });
  expect((await server.call(`/api/positions/game/${game}`, "GET", undefined, "person=bob")).status).toBe(404);
  for (const path of ["", "/choices", `/game/${game}`]) expect((await server.call(`/api/positions${path}`)).status).toBe(401);
});

test("games saved by an older version are gone through once, with the same outcome", async () => {
  await withGames([{ moves: "1. e4 c5 2. Nf3" }, { moves: "1. d4", ...lost }]);
  const fresh = rows();
  expect(fresh.length).toBeGreaterThan(4);
  server.db.exec("DELETE FROM game_positions; UPDATE games SET opening_version = 2");
  expect((await at("")).waiting).toBe(2);
  expect(await replayOldGames(server.db)).toBe(2);
  expect(rows()).toEqual(fresh);
  expect((await at("")).waiting).toBe(0);
  expect(await replayOldGames(server.db)).toBe(0);
});

test("removing an account takes its positions, and one cut off part-way is put right at the next start", async () => {
  const id = await withGames(Array.from({ length: 400 }, () => ({ moves: "1. e4 c5 2. Nf3" })));
  server.db.exec("CREATE TRIGGER stop BEFORE DELETE ON games WHEN (SELECT COUNT(*) FROM games) <= 150 BEGIN SELECT RAISE(ABORT, 'stopped'); END");
  await expect(createRemoval(server.db)(id)).rejects.toThrow("stopped");
  server.db.exec("DROP TRIGGER stop");
  const left = server.db.prepare("SELECT COUNT(*) FROM games").pluck().get();
  expect(left).toBe(150);
  await replayOldGames(server.db);
  expect((await at("")).reached.games).toBe(150);
  await createRemoval(server.db)(id);
  expect(rows()).toEqual([]);
});
