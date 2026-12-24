import { accountListSchema, gameDetailSchema, gamePageSchema } from "@chess-hub/shared";
import { afterEach, expect, test } from "vitest";
import { API, fakeChesscom, fakeGame } from "../testing/fake-chesscom.ts";
import { startTestServer } from "../testing/test-server.ts";

const NOV = Date.UTC(2026, 10, 10) / 1000;
const DEC = Date.UTC(2026, 11, 10) / 1000;
let server: Awaited<ReturnType<typeof startTestServer>>;
afterEach(() => server.stop());

async function importAll(months: Record<string, unknown[]>) {
  const site = fakeChesscom(months);
  server = await startTestServer({ chesscom: site.fetch });
  const linked = await server.call("/api/accounts", "POST", { source: "chesscom", username: "testplayer" });
  expect(linked.status).toBe(202);
  await server.runner.idle();
  const accounts = async () => accountListSchema.parse((await server.call("/api/accounts")).body);
  const games = async (query = "") => gamePageSchema.parse((await server.call(`/api/games${query}`)).body);
  const syncAgain = async (full: boolean) => {
    await server.call(`/api/accounts/${linked.body.id}/sync`, "POST", { full });
    await server.runner.idle();
  };
  return { site, accounts, games, syncAgain };
}

test("imports every month, newest first, and keeps the player's own spelling", async () => {
  const { site, accounts, games } = await importAll({
    "2026/11": [fakeGame({ id: "a", endTime: NOV })],
    "2026/12": [fakeGame({ id: "b", endTime: DEC }), fakeGame({ id: "c", endTime: DEC + 100, timeClass: "bullet" })],
  });
  expect(site.asked.slice(-2)).toEqual([`${API}/player/testplayer/games/2026/12`, `${API}/player/testplayer/games/2026/11`]);
  expect((await accounts())[0]).toMatchObject({ username: "TestPlayer", gameCount: 3, job: { status: "done", done: 2, total: 2, added: 3 } });
  expect((await games()).games.map((game) => game.playedAt / 1000)).toEqual([DEC + 100, DEC, NOV]);
  expect((await games("?timeClass=bullet")).total).toBe(1);
});

test("a second import adds nothing, skips finished months and sends the ETag for the current one", async () => {
  const { site, accounts, syncAgain } = await importAll({
    "2026/11": [fakeGame({ id: "a", endTime: NOV })],
    "2026/12": [fakeGame({ id: "b", endTime: DEC })],
  });
  const before = site.asked.length;
  await syncAgain(false);
  expect(site.asked.slice(before)).toEqual([`${API}/player/testplayer/games/archives`, `${API}/player/testplayer/games/2026/12`]);
  expect((await accounts())[0]).toMatchObject({ gameCount: 2, job: { added: 0 } });

  await syncAgain(true); // reads every month again
  expect((await accounts())[0]).toMatchObject({ gameCount: 2, job: { added: 0 } });

  site.months["2026/12"]!.push(fakeGame({ id: "new", endTime: DEC + 500 }));
  await syncAgain(false);
  expect((await accounts())[0]).toMatchObject({ gameCount: 3, job: { added: 1 } });
});

test("odd games are stored without crashing, and variants are counted", async () => {
  const { accounts, games } = await importAll({
    "2026/12": [
      fakeGame({ id: "none", endTime: DEC, moves: "0-1" }),
      fakeGame({ id: "noclock", endTime: DEC + 1, moves: "1. e4 e5 1-0" }),
      fakeGame({ id: "blackfirst", endTime: DEC + 2, moves: "1... e5 {[%clk 0:03:00]} 2. e4 {[%clk 0:02:59]} *", setup: "4k3/4p3/8/8/8/8/4P3/4K3 b - - 0 1" }),
      fakeGame({ id: "960", endTime: DEC + 3, rules: "chess960" }),
      fakeGame({ id: "daily", endTime: DEC + 4, timeClass: "daily", timeControl: "1/86400" }),
      fakeGame({ id: "odd", endTime: DEC + 5, mine: "mystery", theirs: "mystery" }),
      { nonsense: true },
    ],
  });
  expect((await accounts())[0]).toMatchObject({ gameCount: 6, variantCount: 1, job: { status: "done" } });
  const list = (await games()).games;
  expect(list[0]).toMatchObject({ result: null, ending: "other" });
  expect(list[1]).toMatchObject({ timeClass: "daily", baseSeconds: null });
  const detail = gameDetailSchema.parse((await server.call(`/api/games/${list[3]!.id}`)).body);
  expect(detail.moves.map((move) => move.ply)).toEqual([2, 3]);
});

test("a finished game has the right result, opening and time per move", async () => {
  const { games } = await importAll({ "2026/12": [fakeGame({ id: "a", endTime: DEC, colour: "black", mine: "timeout", theirs: "win" })] });
  const [game] = (await games()).games;
  expect(game).toMatchObject({
    result: "loss", ending: "time", myColour: "black", oppName: "Opponent1",
    openingName: "Caro-Kann Defense", baseSeconds: 180, incrementSeconds: 2,
  });
  // My own moves are Black's, the even ones. The position is the board after the last of them.
  expect(server.db.prepare("SELECT my_spent AS spent, end_position AS end, unsquash(pgn) AS text FROM games JOIN game_texts ON game_id = id").get())
    .toEqual({ spent: "4000,4500", end: "rnbqkbnr/pp2pppp/2p5/3p4/3PP3/8/PPP2PPP/RNBQKBNR d7d5", text: expect.stringContaining("1. e4") });
  const { body } = await server.call(`/api/games/${game!.id}`);
  expect(body.moves.map((move: { spentMs: number }) => move.spentMs)).toEqual([2100, 4000, 1500, 4500]);
});

test("a made-up username gets a friendly message", async () => {
  await importAll({ "2026/12": [] });
  const { status, body } = await server.call("/api/accounts", "POST", { source: "chesscom", username: "nobody-here" });
  expect(status).toBe(404);
  expect(body.error).toBe("We can't find that Chess.com player");
});

test("pages don't overlap, and removing an account removes its games", async () => {
  const many = Array.from({ length: 120 }, (_, n) => fakeGame({ id: `g${n}`, endTime: DEC + Math.floor(n / 2) }));
  const { games, accounts } = await importAll({ "2026/12": many });
  const seen: number[] = [];
  let cursor: string | null = null;
  do {
    const page = await games(cursor ? `?cursor=${cursor}` : "");
    seen.push(...page.games.map((game) => game.id));
    cursor = page.nextCursor;
  } while (cursor);
  expect(new Set(seen).size).toBe(120);
  expect(seen.length).toBe(120);

  await server.call(`/api/accounts/${(await accounts())[0]!.id}`, "DELETE");
  expect((await games()).total).toBe(0);
  expect(server.db.prepare("SELECT COUNT(*) AS n FROM game_moves").get()).toEqual({ n: 0 });
});

test("an import cut off by a restart carries on", async () => {
  const { accounts } = await importAll({ "2026/12": [fakeGame({ id: "a", endTime: DEC })] });
  server.db.prepare("UPDATE sync_jobs SET status = 'running'").run();
  server.runner.start();
  await server.runner.idle();
  expect((await accounts())[0]).toMatchObject({ gameCount: 1, job: { status: "done" } });
});

test("stats and the game list pick the same games for the same filter", async () => {
  await importAll({
    "2026/12": [
      fakeGame({ id: "a", endTime: DEC, rating: 1500 }),
      fakeGame({ id: "b", endTime: DEC + 86400, rating: 1510, colour: "black", mine: "timeout", theirs: "win" }),
      fakeGame({ id: "c", endTime: DEC + 86400, timeClass: "bullet", timeControl: "60" }),
      fakeGame({ id: "v", endTime: DEC, rules: "chess960" }),
    ],
  });
  for (const query of ["", "timeClass=blitz", "colour=black", "opening=Caro-Kann%20Defense", "from=2026-12-11&to=2026-12-11", "source=lichess", "rated=true"]) {
    const stats = (await server.call(`/api/stats?${query}`)).body;
    const list = (await server.call(`/api/games?${query}`)).body;
    expect(stats.overall.games + stats.skipped, query).toBe(list.total);
  }
  expect((await server.call("/api/stats?from=yesterday")).status).toBe(400);
});
