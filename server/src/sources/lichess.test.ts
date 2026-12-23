import { accountListSchema, gamePageSchema } from "@chess-hub/shared";
import { afterEach, expect, test } from "vitest";
import { fakeChesscom, fakeGame } from "../testing/fake-chesscom.ts";
import { fakeLichess, fakeLichessGame } from "../testing/fake-lichess.ts";
import { startTestServer } from "../testing/test-server.ts";
import { lichessGameSchema, toImportedGame } from "./lichess.ts";

const DEC = Date.UTC(2026, 11, 1);
const MINUTE = 60_000;
const convert = (changes: object) =>
  toImportedGame(lichessGameSchema.parse(fakeLichessGame({ id: "x", createdAt: DEC, ...changes })), "TestPlayer")!;

let server: Awaited<ReturnType<typeof startTestServer>> | undefined;
afterEach(() => { server?.stop(); server = undefined; });

async function importLichess(site: ReturnType<typeof fakeLichess>, chesscom?: typeof fetch) {
  server = await startTestServer({ lichess: site.fetch, chesscom });
  const { body } = await server.call("/api/accounts", "POST", { source: "lichess", username: "testplayer" });
  await server.runner.idle();
  const running = server;
  return {
    server,
    account: async () => accountListSchema.parse((await running.call("/api/accounts")).body).find((one) => one.id === body.id)!,
    syncAgain: async () => { await running.call(`/api/accounts/${body.id}/sync`, "POST", {}); await running.runner.idle(); },
  };
}

test("the rating is stored as it was after the game, with exact clocks", () => {
  expect(convert({})).toMatchObject({ myRating: 2006, oppRating: 1984, result: "win", ending: "resignation", baseSeconds: 180 });
  expect(convert({}).moves.map((move) => move.spentMs)).toEqual([0, 0, 1030, 2530]);
});

test("draws, forfeits and computer opponents are read correctly", () => {
  expect(convert({ status: "draw", winner: undefined, moves: "Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8" })).toMatchObject({ result: "draw", ending: "repetition" });
  expect(convert({ status: "draw", winner: undefined })).toMatchObject({ result: "draw", ending: "agreement" });
  expect(convert({ status: "outoftime", winner: undefined })).toMatchObject({ result: "draw", ending: "insufficient" });
  expect(convert({ status: "outoftime", winner: "black" })).toMatchObject({ result: "loss", ending: "time" });
  expect(convert({ status: "aborted", winner: undefined })).toMatchObject({ result: null });
  expect(convert({ players: { white: { aiLevel: 3 }, black: { user: { name: "TestPlayer", id: "testplayer" } } } }))
    .toMatchObject({ myColour: "black", oppName: "Stockfish level 3", myRating: null, result: "loss" });
  expect(convert({ speed: "ultraBullet" }).timeClass).toBe("ultrabullet");
});

test("imports page after page, with nothing lost when games share a moment", async () => {
  const games = Array.from({ length: 750 }, (_, n) => fakeLichessGame({ id: `g${n}`, createdAt: DEC + Math.floor(n / 3) * MINUTE }));
  const site = fakeLichess(games);
  const { account } = await importLichess(site);
  expect(await account()).toMatchObject({ gameCount: 750, job: { status: "done", added: 750 } });
  expect(site.asked.filter((url) => url.pathname.includes("/games/")).length).toBe(3);
});

test("a dropped connection keeps what arrived, and the next try carries on from there", async () => {
  const games = Array.from({ length: 200 }, (_, n) => fakeLichessGame({ id: `g${n}`, createdAt: DEC + n * MINUTE }));
  const site = fakeLichess(games, { failAfter: 120 });
  const { account, syncAgain } = await importLichess(site);
  expect(await account()).toMatchObject({ gameCount: 100, job: { status: "failed" } });
  const before = site.asked.length;
  await syncAgain();
  expect(await account()).toMatchObject({ gameCount: 200, job: { status: "done", added: 100 } });
  expect(site.asked.slice(before).find((url) => url.searchParams.has("until"))!.searchParams.get("until")).toBe(String(DEC + 100 * MINUTE));
});

test("later syncs ask only for new games", async () => {
  const site = fakeLichess([fakeLichessGame({ id: "old", createdAt: DEC })]);
  const { account, syncAgain } = await importLichess(site);
  const before = site.asked.length;
  site.games.push(fakeLichessGame({ id: "new", createdAt: Date.UTC(2026, 11, 24) }));
  await syncAgain();
  const asked = site.asked.slice(before).filter((url) => url.pathname.includes("/games/"));
  expect(asked).toHaveLength(1);
  expect(asked[0]!.searchParams.get("since")).toBe(String(Date.UTC(2026, 11, 20)));
  expect(await account()).toMatchObject({ gameCount: 2, job: { added: 1 } });
});

test("both sites give an opening the same name and keep their ratings apart", async () => {
  const chesscom = fakeChesscom({ "2026/12": [
    fakeGame({ id: "a", endTime: DEC / 1000 + 100, rating: 1500 }), fakeGame({ id: "b", endTime: DEC / 1000 + 900, rating: 1507 }),
  ] });
  const lichess = fakeLichess([
    fakeLichessGame({ id: "c", createdAt: DEC }),
    fakeLichessGame({ id: "d", createdAt: DEC + 10 * MINUTE, players: { white: { user: { name: "TestPlayer", id: "testplayer" }, rating: 2006, ratingDiff: 5 }, black: { rating: 2000 } } }),
  ]);
  const { server: running } = await importLichess(lichess, chesscom.fetch);
  await running.call("/api/accounts", "POST", { source: "chesscom", username: "testplayer" });
  await running.runner.idle();
  const { games } = gamePageSchema.parse((await running.call("/api/games")).body);
  expect(new Set(games.map((game) => game.source)).size).toBe(2);
  expect(new Set(games.map((game) => game.openingName))).toEqual(new Set(["Caro-Kann Defense"]));

  const stats = (await running.call("/api/stats")).body;
  expect(stats.ratings.map((row: { source: string; first: { rating: number }; last: { rating: number } }) => [row.source, row.first.rating, row.last.rating]).sort())
    .toEqual([["chesscom", 1500, 1507], ["lichess", 2006, 2011]]);
  expect(stats.openings.families.rows[0].ratingChange).toEqual({ chesscom: 7, lichess: 5 });
});

test("logging in with Lichess proves the account, and only in the browser that started", async () => {
  const site = fakeLichess([]);
  server = await startTestServer({ lichess: site.fetch });
  const start = async () => {
    const { status, headers } = await server!.call("/api/auth/lichess");
    expect(status).toBe(302);
    const to = new URL(headers.get("location")!);
    expect(to.origin + to.pathname).toBe("https://lichess.org/oauth");
    expect(to.searchParams.get("code_challenge_method")).toBe("S256");
    return { state: to.searchParams.get("state")!, cookie: headers.get("set-cookie")!.split(";")[0]! };
  };
  const finish = async (query: string, cookie?: string) =>
    (await server!.call(`/api/auth/lichess/callback?${query}`, "GET", undefined, cookie)).headers.get("location");

  const { state, cookie } = await start();
  expect(await finish(`state=${state}&code=abc`)).toBe("http://app.test/?lichess=failed"); // no cookie
  expect(await finish(`state=${state}&code=abc`, cookie)).toBe("http://app.test/?lichess=linked");
  expect(await finish(`state=${state}&code=abc`, cookie)).toBe("http://app.test/?lichess=failed"); // used twice
  await server.runner.idle();
  expect((await server.call("/api/accounts")).body[0]).toMatchObject({ username: "TestPlayer", verified: true });
  // Once to get the token, once to cancel it.
  expect(site.asked.filter((url) => url.pathname === "/api/token")).toHaveLength(2);

  const second = await start();
  expect(await finish(`state=${second.state}&error=access_denied`, second.cookie)).toBe("http://app.test/?lichess=cancelled");
});
