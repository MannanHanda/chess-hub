import { afterEach, expect, test, vi } from "vitest";
import { fakeChesscom, fakeGame } from "../testing/fake-chesscom.ts";
import { startTestServer } from "../testing/test-server.ts";
import { createRemoval } from "./removal.ts";

let server: Awaited<ReturnType<typeof startTestServer>>;
afterEach(() => server.stop());
const DEC = Date.UTC(2026, 11, 10) / 1000;
const count = (table: string) => server.db.prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get() as number;

async function withGames(games: number, months = ["2026/12"]) {
  const every = Object.fromEntries(months.map((month, nth) => [month, Array.from({ length: games }, (_, index) => fakeGame({ id: `${month}-${index}`, endTime: DEC - nth * 31 * 86_400 + index }))]));
  server = await startTestServer({ chesscom: fakeChesscom(every).fetch });
  return () => server.call("/api/accounts", "POST", { source: "chesscom", username: "testplayer" });
}

test("a big account goes a few games at a time, and leaves nothing behind", async () => {
  await (await withGames(600))();
  await server.runner.idle();
  expect(count("games")).toBe(600);
  const id = server.db.prepare("SELECT id FROM linked_accounts").pluck().get() as number;
  const left: number[] = [];
  const watch = setInterval(() => left.push(count("games")), 0);
  await createRemoval(server.db)(id);
  clearInterval(watch);
  expect(left.some((games) => games > 0 && games < 600)).toBe(true); // something else had its turn part-way through
  for (const table of ["linked_accounts", "games", "game_moves", "game_texts", "game_positions", "sync_jobs", "sync_state"]) expect(count(table), table).toBe(0);
});

test("a removal cut off part-way loses nothing for good: the next check reads the games again", async () => {
  const link = await withGames(600);
  const { id } = (await link()).body;
  await server.runner.idle();
  // The disk fails on the second step, so only the first few games have gone.
  server.db.exec("CREATE TRIGGER stop BEFORE DELETE ON games WHEN (SELECT COUNT(*) FROM games) <= 350 BEGIN SELECT RAISE(ABORT, 'stopped'); END");
  await expect(createRemoval(server.db)(id)).rejects.toThrow("stopped");
  expect(count("games")).toBe(350);
  server.db.exec("DROP TRIGGER stop");
  await link();
  await server.runner.idle();
  expect(count("games")).toBe(600);
});

test("removing an account while its games are arriving stops the import", async () => {
  const link = await withGames(3, ["2026/12", "2026/11", "2026/10"]);
  const { id } = (await link()).body;
  await expect.poll(() => count("games")).toBeGreaterThan(0);
  expect((await server.call(`/api/accounts/${id}`, "DELETE")).status).toBe(204);
  await server.runner.idle();
  expect(count("games")).toBe(0);
  expect(count("linked_accounts")).toBe(0);
});

test("an import that can't even write down its failure doesn't take the server with it", async () => {
  const link = await withGames(1);
  const complain = vi.spyOn(console, "error").mockImplementation(() => {});
  server.db.exec("CREATE TRIGGER full_disk BEFORE UPDATE ON sync_jobs WHEN NEW.status <> 'running' BEGIN SELECT RAISE(FAIL, 'disk full'); END");
  await link();
  await server.runner.idle();
  expect(complain).toHaveBeenCalledWith("The Chess.com imports stopped", expect.any(Error));
  expect((await server.call("/api/accounts")).status).toBe(200);
  complain.mockRestore();
});
