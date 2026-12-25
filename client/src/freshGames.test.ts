import type { Account } from "@chess-hub/shared";
import { expect, test } from "vitest";
import { countsOf, worthRefreshing } from "./freshGames.ts";

const account = (id: number, gameCount: number, status: "running" | "done" = "done"): Account => ({
  id, source: "chesscom", username: "me", verified: false, lastSyncedAt: null, gameCount, variantCount: 0,
  job: { status, done: 0, total: null, unit: "months", added: 0, error: null },
});

test("everything is asked for again only when there is something new to show", () => {
  const before = countsOf([account(1, 1000)]);
  expect(worthRefreshing(before, [account(1, 1000)])).toBe(false);
  expect(worthRefreshing(before, [account(1, 1000, "running")])).toBe(false); // looking for new games, none yet
  expect(worthRefreshing(before, [account(1, 1003, "running")])).toBe(false); // wait for the rest
  expect(worthRefreshing(before, [account(1, 1003)])).toBe(true);
  expect(worthRefreshing(before, [])).toBe(true); // removed
  expect(worthRefreshing(before, [account(2, 1000)])).toBe(true); // removed, and another added
  expect(worthRefreshing(before, [account(1, 1000), account(2, 0)])).toBe(true);
});

test("a first import of 13,000 games asks about fourteen times, not once a second", () => {
  let counts = countsOf([account(1, 0)]);
  let asked = 0;
  for (let games = 50; games <= 13_000; games += 50) {
    const now = [account(1, games, "running")];
    if (worthRefreshing(counts, now)) { asked++; counts = countsOf(now); }
  }
  expect(asked).toBeLessThan(15);
});
