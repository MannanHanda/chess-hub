import { DAY_MS, type PuzzleList } from "@chess-hub/shared/puzzles";
import { afterEach, expect, test } from "vitest";
import { fakeSignIn, startTestServer } from "../testing/test-server.ts";

let server: Awaited<ReturnType<typeof startTestServer>>;
afterEach(() => server.stop());
const NOW = Date.UTC(2026, 11, 23, 12);
const sans = ["e4", "e5", "Bc4", "Nc6", "Qh5", "a6", "a3", "h6", "Nf3", "Nf6"];
const find = { position: 8, line: ["h5f7"], alsoGood: "c4f7" };

/** Ann has a blitz game, a bullet game and an older rapid game. Bob has nothing. */
async function start() {
  server = await startTestServer({ signIn: fakeSignIn });
  for (const name of ["ann", "bob"]) await call("", name);
  const ann = server.db.prepare("SELECT id FROM users WHERE display_name = 'ann'").pluck().get() as number;
  server.db.prepare("INSERT INTO linked_accounts (id, user_id, source, username) VALUES (1, ?, 'chesscom', 'Ann')").run(ann);
  const game = server.db.prepare(`INSERT INTO games (id, user_id, account_id, source, source_game_id, played_at, time_class, rated, variant, my_colour, opp_name, result, ending, ply_count, pgn)
    VALUES (?, ${ann}, 1, 'chesscom', ?, ?, ?, 1, 'standard', 'white', 'Rival', 'loss', 'checkmate', 40, '')`);
  game.run(1, "1", NOW - DAY_MS, "blitz");
  game.run(2, "2", NOW - 2 * DAY_MS, "bullet");
  game.run(3, "3", NOW - 3 * DAY_MS, "rapid");
  const move = server.db.prepare("INSERT INTO game_moves (game_id, ply, san) VALUES (?, ?, ?)");
  for (const id of [1, 3]) sans.forEach((san, index) => move.run(id, index + 1, san));
}
const call = (path: string, name: string, body?: unknown) => server.call(`/api/puzzles${path}`, body === undefined ? "GET" : "POST", body, `person=${name}`);
const list = async (name: string) => (await call("", name)).body as PuzzleList;
const found = { found: true, hinted: false, wrong: 0 };

test("a game is searched once, and its puzzles are rebuilt from our own copy", async () => {
  await start();
  expect((await call("/games", "ann")).body.ids).toEqual([1, 3]);
  expect((await call("/checked", "ann", { gameId: 1, finds: [find] })).status).toBe(204);
  await call("/checked", "ann", { gameId: 1, finds: [find] }); // a second tab
  expect((await call("/games", "ann")).body.ids).toEqual([3]);
  expect(await list("ann")).toMatchObject({ total: 1, ready: 1, puzzles: [{ oppName: "Rival", timeClass: "blitz", again: false, puzzle: { gameId: 1, position: 8, played: "Nf3", line: ["Qxf7#"], answer: { san: "Qxf7#" } } }] });
  for (const bad of [{ ...find, line: ["h5h1"] }, { ...find, position: 7 }, { ...find, position: 900 }, { ...find, line: ["<b>"] }]) {
    expect((await call("/checked", "ann", { gameId: 3, finds: [bad] })).status, JSON.stringify(bad)).toBe(400);
  }
  expect((await call("/games", "ann")).body.ids).toEqual([3]); // refused, so still to do
});

test("a puzzle goes away once tried and comes back when it is due", async () => {
  await start();
  await call("/checked", "ann", { gameId: 1, finds: [find] });
  const { id } = (await list("ann")).puzzles[0]!;
  expect((await call(`/${id}/tries`, "ann", { found: false, hinted: false, wrong: 1 })).body).toEqual({ dueAt: NOW + 3 * DAY_MS });
  expect(await list("ann")).toEqual({ total: 1, ready: 0, puzzles: [] });
  expect((await call(`/${id}/tries`, "ann", found)).body).toEqual({ dueAt: NOW + 3 * DAY_MS }); // another tab doesn't count twice
  server.db.prepare("UPDATE puzzles SET due_at = ?").run(NOW - 1);
  expect((await list("ann")).puzzles).toMatchObject([{ id, again: true }]);
  expect((await call(`/${id}/tries`, "ann", found)).body).toEqual({ dueAt: NOW + 21 * DAY_MS });
});

test("nobody can see, answer or add to another person's puzzles", async () => {
  await start();
  await call("/checked", "ann", { gameId: 1, finds: [find] });
  const { id } = (await list("ann")).puzzles[0]!;
  expect(await list("bob")).toEqual({ total: 0, ready: 0, puzzles: [] });
  expect((await call("/games", "bob")).body.ids).toEqual([]);
  expect((await call(`/${id}/tries`, "bob", found)).status).toBe(404);
  expect((await call("/checked", "bob", { gameId: 3, finds: [find] })).status).toBe(404);
  expect((await list("ann")).ready).toBe(1);
  // They are in the download, and go when the games do.
  expect((await server.call("/api/me/data", "GET", undefined, "person=ann")).body.puzzles).toMatchObject([{ position: 8, puzzle: { played: "Nf3" } }]);
  await server.call("/api/accounts/1", "DELETE", undefined, "person=ann");
  expect(server.db.prepare("SELECT (SELECT COUNT(*) FROM puzzles) + (SELECT COUNT(*) FROM puzzle_checks)").pluck().get()).toBe(0);
});
