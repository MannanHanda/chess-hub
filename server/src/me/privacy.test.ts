import { afterEach, expect, test } from "vitest";
import { backUp } from "../ops/backup.ts";
import { forgetOldThings } from "../ops/housekeeping.ts";
import { fakeChesscom, fakeGame } from "../testing/fake-chesscom.ts";
import { fakeSignIn, startTestServer } from "../testing/test-server.ts";

let server: Awaited<ReturnType<typeof startTestServer>>;
afterEach(() => server.stop());
const DEC = Date.UTC(2026, 11, 10) / 1000;
const ann = "person=ann", bob = "person=bob";

/** Ann has an account, games, a dashboard and a question. Bob has just signed in. */
async function twoPeople(games = [fakeGame({ id: "a", endTime: DEC }), fakeGame({ id: "b", endTime: DEC + 500 })]) {
  server = await startTestServer({ chesscom: fakeChesscom({ "2026/12": games }).fetch, signIn: fakeSignIn, ownerEmail: "owner@example.com" });
  const account = (await server.call("/api/accounts", "POST", { source: "chesscom", username: "testplayer" }, ann)).body.id as number;
  await server.runner.idle();
  const game = (await server.call("/api/games", "GET", undefined, ann)).body.games[0].id as number;
  const all = { period: "all_time", from: "", to: "", site: "any", time_control: "any", colour: "any", opening: "", rated_only: false };
  const saved = await server.call("/api/dashboards", "POST", { title: "Ann's own", recipes: [{ tool: "get_overview", input: all, type: "results_bar" }] }, ann);
  expect(saved.status).toBe(201);
  server.db.prepare("INSERT INTO ai_usage (user_id, model, question, created_at) VALUES ((SELECT user_id FROM linked_accounts), 'm', 'Ann asked this', ?)").run(Date.UTC(2026, 11, 20));
  return { account, game, dashboard: saved.body.id as number };
}
const rows = (table: string) => server.db.prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get() as number;

test("user B can't read, change or delete anything of user A's", async () => {
  const { account, game, dashboard } = await twoPeople();
  const get = async (path: string) => (await server.call(path, "GET", undefined, bob));
  expect((await get("/api/accounts")).body).toEqual([]);
  expect((await get("/api/games")).body).toMatchObject({ games: [], total: 0 });
  expect((await get("/api/stats")).body.overall.games).toBe(0);
  expect((await get("/api/dashboards")).body).toEqual([]);
  expect((await get("/api/me")).body).toMatchObject({ name: "bob", owner: false });
  expect(JSON.stringify((await get("/api/me/data")).body)).not.toMatch(/Ann|TestPlayer/i);

  // The same answer as for something that doesn't exist, so Bob can't even tell it is there.
  for (const [path, method] of [[`/api/games/${game}`, "GET"], [`/api/dashboards/${dashboard}`, "GET"], [`/api/dashboards/${dashboard}`, "DELETE"], [`/api/accounts/${account}`, "DELETE"], [`/api/accounts/${account}/sync`, "POST"], ["/api/owner/report", "GET"]] as const) {
    expect((await server.call(path, method, method === "POST" ? {} : undefined, bob)).status, `${method} ${path}`).toBe(404);
  }
  expect((await server.call(`/api/games/${game}`, "GET", undefined, ann)).status).toBe(200);
  expect((await server.call(`/api/dashboards/${dashboard}`, "GET", undefined, ann)).status).toBe(200);
});

test("without signing in, only the listed addresses answer", async () => {
  await twoPeople();
  for (const path of ["/api/accounts", "/api/games", "/api/games/1", "/api/stats", "/api/chat", "/api/dashboards", "/api/me/data", "/api/owner/report", "/api/positions", "/api/auth/lichess", "/api/anything-new"]) {
    expect((await server.call(path)).status, path).toBe(401);
  }
  expect((await server.call("/api/me")).body).toEqual({ signInNeeded: true, signedIn: false, owner: false, name: null, email: null });
  expect((await server.call("/api/places")).status).toBe(200);
});

test("the download holds everything, across more than one page of games", async () => {
  await twoPeople(Array.from({ length: 501 }, (_, index) => fakeGame({ id: `g${index}`, endTime: DEC + index })));
  const { body, headers } = await server.call("/api/me/data", "GET", undefined, ann);
  expect(headers.get("content-disposition")).toContain("attachment");
  expect(new Set(body.games.map((game: { url: string }) => game.url)).size).toBe(501);
  expect(body.games[0].pgn).toContain("1. e4");
  expect(body).toMatchObject({ about: { name: "ann" }, linked_accounts: [{ username: "TestPlayer" }], dashboards: [{ title: "Ann's own" }], questions: [{ question: "Ann asked this" }], days_you_visited: ["2026-12-23"] });
});

test("deleting an account removes every row, and its number is never used again", async () => {
  await twoPeople();
  await server.call("/api/me", "GET", undefined, bob);
  expect((await server.call("/api/me", "DELETE", { confirm: "yes" }, ann)).status).toBe(400);
  const [old, oldAccount] = server.db.prepare("SELECT user_id, id FROM linked_accounts").raw().get() as [number, number];
  expect((await server.call("/api/me", "DELETE", { confirm: "delete" }, ann)).status).toBe(204);
  for (const table of ["linked_accounts", "games", "game_moves", "game_positions", "sync_jobs", "sync_state", "dashboards", "ai_usage"]) expect(rows(table), table).toBe(0);
  // Every table with a user_id, including any added later.
  const tables = server.db.prepare("SELECT m.name FROM sqlite_master m, pragma_table_info(m.name) c WHERE m.type = 'table' AND c.name = 'user_id'").pluck().all() as string[];
  expect(tables.length).toBeGreaterThan(4);
  for (const table of tables) expect(server.db.prepare(`SELECT COUNT(*) FROM ${table} WHERE user_id = ?`).pluck().get(old), table).toBe(0);

  const next = (await server.call("/api/accounts", "POST", { source: "chesscom", username: "testplayer" }, "person=cat")).body.id;
  await server.runner.idle();
  expect(next).toBeGreaterThan(oldAccount);
  expect(server.db.prepare("SELECT id FROM users WHERE auth_id = 'auth-cat'").pluck().get()).toBeGreaterThan(old);
});

test("the owner's first sign-in keeps the games from before there was sign-in", async () => {
  server = await startTestServer({ signIn: fakeSignIn, ownerEmail: "ann@example.com" });
  server.db.prepare("INSERT INTO users (id, display_name) VALUES (1, 'Me')").run();
  server.db.prepare("INSERT INTO user_numbers (id) VALUES (1)").run(); // as migration 7 does for a user who was already here
  server.db.prepare("INSERT INTO linked_accounts (user_id, source, username) VALUES (1, 'lichess', 'old')").run();
  expect((await server.call("/api/accounts", "GET", undefined, bob)).body).toEqual([]);
  expect((await server.call("/api/accounts", "GET", undefined, "person=ann;unchecked=1")).body).toEqual([]);
});

test("the owner takes over the local games once their email is proven", async () => {
  server = await startTestServer({ signIn: fakeSignIn, ownerEmail: "Ann@example.com" });
  server.db.prepare("INSERT INTO users (id, display_name) VALUES (1, 'Me')").run();
  server.db.prepare("INSERT INTO user_numbers (id) VALUES (1)").run(); // as migration 7 does for a user who was already here
  server.db.prepare("INSERT INTO linked_accounts (user_id, source, username) VALUES (1, 'lichess', 'old')").run();
  expect((await server.call("/api/accounts", "GET", undefined, ann)).body).toMatchObject([{ username: "old" }]);
  expect((await server.call("/api/owner/report", "GET", undefined, ann)).body).toMatchObject({ people: 1, withAccount: 1, activeThisWeek: 1, lastBackup: null });
});

test("week two is counted from each person's first visit", async () => {
  await twoPeople();
  const visit = server.db.prepare("INSERT INTO visits (user_id, day) VALUES (?, ?)");
  const add = (id: number, ...days: string[]) => {
    server.db.prepare("INSERT INTO users (id, display_name) VALUES (?, 'x')").run(id);
    for (const day of days) visit.run(id, day);
  };
  add(50, "2026-12-01", "2026-12-08"); // day 8: came back
  add(51, "2026-12-01", "2026-12-03", "2026-12-16"); // only in weeks one and three
  add(52, "2026-12-15", "2026-12-22"); // joined too recently to count
  const { body } = await server.call("/api/owner/report", "GET", undefined, "person=owner");
  expect(body.secondWeek).toEqual({ joined: 2, cameBack: 1 });
});

test("old questions, visits and errors are thrown away", async () => {
  await twoPeople();
  server.db.prepare("INSERT INTO errors (place, message, created_at) VALUES ('GET /x', 'm', 0)").run();
  forgetOldThings(server.db, Date.UTC(2027, 1, 1));
  expect(server.db.prepare("SELECT question FROM ai_usage").pluck().get()).toBe("Ann asked this");
  expect(rows("errors")).toBe(0);
  forgetOldThings(server.db, Date.UTC(2027, 8, 1));
  expect(server.db.prepare("SELECT question FROM ai_usage").pluck().get()).toBeNull();
  expect(rows("visits")).toBe(0);
  expect(rows("games")).toBe(2);
  await expect(backUp(server.db, "\0", 0)).rejects.toThrow(); // a bad folder fails loudly
});
