import { expect, test } from "vitest";
import { gameAt, layout, lensAround, lensGame, place, TILE } from "./wallLayout.ts";

const year = (name: number, from: number, to: number) => ({ year: name, from, to, games: to - from, wins: 0, draws: 0, losses: 0 });
const plan = layout([year(2025, 0, 5000), year(2026, 5000, 13000)], 1000);
const room = { from: 0, to: 950 };

test("every square leads back to its own game", () => {
  for (const index of [0, 777, 4999, 5000, 12999]) {
    const { left, top } = place(plan, index);
    expect(gameAt(plan, left + 1, top + 1)).toBe(index);
  }
});

test("opening the lens keeps the same game under the pointer", () => {
  for (const index of [0, 60, 3210, 4999, 5000, 9876, 12999]) {
    const { left, top } = place(plan, index);
    const [x, y] = [left + plan.size / 2, top + plan.size / 2];
    const lens = lensAround(plan, index, x, y, room);
    expect(lensGame(lens, Math.floor((x - lens.left) / TILE), Math.floor((y - lens.top) / TILE))).toBe(index);
    // The square under the pointer may hang over a side by half a tile. No other does.
    expect(lens.left).toBeGreaterThanOrEqual(room.from - TILE / 2);
    expect(lens.left + lens.across * TILE).toBeLessThanOrEqual(room.to + TILE / 2);
  }
});

test("the lens never runs into the next year", () => {
  const { left, top } = place(plan, 4999);
  const lens = lensAround(plan, 4999, left, top, room);
  const games = Array.from({ length: lens.across * lens.deep }, (_, nth) => lensGame(lens, nth % lens.across, Math.floor(nth / lens.across)));
  expect(games).toContain(4999);
  expect(games.every((game) => game === null || game < 5000)).toBe(true);
});
