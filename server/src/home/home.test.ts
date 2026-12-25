import { boardListSchema, onlineEventSchema, searchAnswerSchema, wallGameSchema, wallSchema, type StatGame } from "@chess-hub/shared";
import { afterEach, expect, test } from "vitest";
import { fakeSignIn, startTestServer } from "../testing/test-server.ts";
import { suitable } from "../tournaments/lichess-arenas.ts";

let server: Awaited<ReturnType<typeof startTestServer>>;
afterEach(() => server?.stop());

const NOW = Date.UTC(2026, 11, 23, 12);
const HOUR = 3_600_000;
// The same shape as a real answer from https://lichess.org/api/tournament, read 24 December 2026.
const arena = (changes: object = {}) => ({
  id: "nvqql9sd", createdBy: "lichess", system: "arena", minutes: 120, clock: { limit: 300, increment: 0 }, rated: true, fullName: "Daily Blitz Arena", nbPlayers: 26,
  variant: { key: "standard", short: "Std", name: "Standard" }, startsAt: NOW + HOUR, finishesAt: NOW + 3 * HOUR, status: 10,
  perf: { key: "blitz", name: "Blitz", position: 1, icon: ")" }, minRatedGames: { nb: 15 }, ...changes,
});
const lichessGame = { source: "lichess", timeClass: "blitz", rated: true, rating: 1650, playedAt: 1 } as StatGame;

test("only tournaments the player could enter are offered", () => {
  const names = (list: object[], history: StatGame[] = [lichessGame]) => suitable(list as never, history, NOW).map((event) => event.name);
  expect(suitable([arena()] as never, [lichessGame], NOW)[0]).toMatchObject({ timeClass: "blitz", gamesNeeded: 14, url: "https://lichess.org/tournament/nvqql9sd" });
  expect(names([
    arena({ fullName: "A", maxRating: { rating: 1500 } }), arena({ fullName: "B", maxRating: { rating: 1700 } }), arena({ fullName: "C", variant: { key: "atomic" } }),
    arena({ fullName: "D", onlyTitled: true }), arena({ fullName: "E", teamMember: "x" }), arena({ fullName: "F", finishesAt: NOW + 60_000 }),
    arena({ fullName: "G", perf: { key: "rapid" } }), arena({ fullName: "H", startsAt: NOW - HOUR }), arena({ fullName: "H", startsAt: NOW + 2 * HOUR }),
  ])).toEqual(["H", "B"]);
  expect(names([arena({ fullName: "B", maxRating: { rating: 1700 } }), arena({ fullName: "Open" })], [])).toEqual(["Open"]);
});

test("Lichess is asked once for everyone, and Home survives it being down", async () => {
  let asked = 0;
  server = await startTestServer({ signIn: fakeSignIn, lichess: (async () => { asked++; return Response.json({ created: [arena(), { odd: true }], started: [], finished: [] }); }) as typeof fetch });
  const [a, b] = await Promise.all(["ann", "bob"].map((name) => server.call("/api/home/tournaments", "GET", undefined, `person=${name}`)));
  expect(asked).toBe(1);
  expect(a!.body.online.map((event: unknown) => onlineEventSchema.parse(event).name)).toEqual(["Daily Blitz Arena"]);
  expect(b!.body.board[0]).toMatchObject({ name: "7th Hamilton Open" });
  server.stop();
  server = await startTestServer();
  expect((await server.call("/api/home/tournaments")).body.online).toBeNull();
});

test("a visitor who hasn't signed in can see coming events, but not tournaments picked for a player", async () => {
  server = await startTestServer({ signIn: fakeSignIn });
  const { status, body } = await server.call("/api/events");
  expect(status).toBe(200);
  expect(boardListSchema.parse(body).board[0]).toMatchObject({ name: "7th Hamilton Open" });
  expect((await server.call("/api/home/tournaments")).status).toBe(401);
});

test("the wall and the recap belong to one person", async () => {
  server = await startTestServer({ signIn: fakeSignIn });
  await server.call("/api/home", "GET", undefined, "person=ann");
  await server.call("/api/home", "GET", undefined, "person=bob");
  const ann = server.db.prepare("SELECT id FROM users WHERE display_name = 'ann'").pluck().get() as number;
  server.db.prepare("INSERT INTO account_numbers DEFAULT VALUES").run();
  server.db.prepare("INSERT INTO linked_accounts (id, user_id, source, username) VALUES (1, ?, 'chesscom', 'Ann')").run(ann);
  const add = server.db.prepare(`INSERT INTO games (user_id, account_id, source, source_game_id, played_at, time_class, rated, variant, my_colour, my_rating, opp_name, opp_rating, result, ending, ply_count, end_position)
    VALUES (${ann}, 1, 'chesscom', ?, ?, 'blitz', 1, ?, 'white', 1500, ?, ?, ?, 'checkmate', 40, '8/8 e7e6')`);
  add.run("1", NOW - 50 * HOUR, "standard", "Early", 1900, "win");
  add.run("2", NOW - 2 * HOUR, "atomic", "Variant", 2500, "win");
  add.run("3", NOW - HOUR, "standard", "Late", 1600, "loss");
  const get = async (path: string, name: string) => (await server.call(path, "GET", undefined, `person=${name}`)).body;
  expect(wallSchema.parse(await get("/api/home/wall", "ann"))).toMatchObject({ results: "wwl" });
  expect(wallSchema.parse(await get("/api/home/wall", "bob")).ids).toEqual([]);
  const { ids } = wallSchema.parse(await get("/api/home/wall", "ann"));
  const near = wallGameSchema.array().parse(await get(`/api/home/wall/games?ids=${ids.join()}`, "ann"));
  expect(near.map((game) => [game.oppName, game.end])).toEqual(["Early", "Variant", "Late"].map((name) => [name, "8/8 e7e6"]));
  expect(await get(`/api/home/wall/games?ids=${ids.join()}`, "bob")).toEqual([]);
  for (const odd of ["", "1;2", Array.from({ length: 401 }, (_, id) => id).join()]) {
    expect((await server.call(`/api/home/wall/games?ids=${odd}`, "GET", undefined, "person=ann")).status).toBe(400);
  }
  expect(await get(`/api/home?since=${NOW - 60 * HOUR}`, "ann")).toMatchObject({ newestAt: NOW - HOUR, recap: { kind: "new", games: 2 }, wins: [{ oppName: "Early", oppRating: 1900 }] });
  expect(await get(`/api/home?since=${NOW}`, "ann")).toMatchObject({ recap: { kind: "last_day", games: 1, losses: 1 } });
  expect(await get("/api/home", "bob")).toEqual({ recap: null, newestAt: null, wins: [] });
  expect(await get("/api/home/year/2026", "ann")).toMatchObject({ story: { overall: { games: 2 } }, wins: [{ oppName: "Early" }] });
  expect(await get("/api/home/year/2026", "bob")).toEqual({ story: null, wins: [] });
  // Puzzles come only from your own standard games, newest first.
  expect((await get("/api/puzzles/games", "ann")).ids).toEqual([3, 1]);
  expect((await get("/api/puzzles/games", "bob")).ids).toEqual([]);
  // Searching finds only your own opponents, and its counts are the game list's.
  const search = async (typed: string, name: string) => searchAnswerSchema.parse(await get(`/api/games/search?q=${encodeURIComponent(typed)}`, name));
  add.run("4", NOW - 30 * HOUR, "standard", "EARLY", 1900, "draw");
  add.run("5", NOW - 29 * HOUR, "standard", "Pearl_y", 1900, "loss");
  server.db.prepare("UPDATE linked_accounts SET data_version = data_version + 1").run();
  expect((await search("earl", "ann")).opponents).toMatchObject([{ source: "chesscom", games: 2, wins: 1, draws: 1, losses: 0 }, { name: "Pearl_y", games: 1 }]);
  expect((await search("_", "ann")).opponents).toMatchObject([{ name: "Pearl_y" }]);
  expect(await search("earl", "bob")).toEqual({ opponents: [], openings: [] });
  expect(await get("/api/games?opponent=early", "ann")).toMatchObject({ total: 2 });
  expect(await get("/api/stats?opponent=early", "ann")).toMatchObject({ overall: { games: 2 } });
  expect((await server.call("/api/games/search?q=%20", "GET", undefined, "person=ann")).status).toBe(400);
  expect((await server.call("/api/home/year/soon", "GET", undefined, "person=ann")).status).toBe(400);
  expect((await server.call("/api/home/wall")).status).toBe(401);
});
