import { WALL_GAMES_LIMIT } from "@chess-hub/shared";
import { expect, test } from "vitest";
import { blocksAround, blockStart, gameAt, gamesNear, layout, place } from "./wallLayout.ts";

const year = (name: number, from: number, to: number) => ({ year: name, from, to, games: to - from, wins: 0, draws: 0, losses: 0 });
const plan = layout([year(2025, 0, 5000), year(2026, 5000, 13000)], 1000);

test("every square leads back to its own game", () => {
  for (const index of [0, 777, 4999, 5000, 12999]) {
    const { left, top } = place(plan, index);
    expect(gameAt(plan, left + 1, top + 1)).toBe(index);
  }
});

test("the magnifier keeps its game in the middle and never shows another year", () => {
  for (const index of [0, 60, 3210, 4999, 5000, 9876, 12999]) {
    const near = gamesNear(plan, index);
    expect(near).toHaveLength(45);
    expect(near[22]).toBe(index);
    expect(near.every((game) => game === null || game < 5000 === index < 5000)).toBe(true);
  }
  // The first game has nothing before it, and the last of a row isn't next to the first of the row below.
  expect(gamesNear(plan, 0)[21]).toBeNull();
  expect(gamesNear(plan, plan.columns - 1)[23]).toBeNull();
});

test("every game is in the first block fetched for it, and blocks stay within what one request allows", () => {
  for (const index of [0, 777, 4999, 5000, 12999]) {
    const blocks = blocksAround(plan, index);
    expect(blocks[0]).toContain(index);
    expect(blocks[0]![0]).toBe(blockStart(plan, index));
    expect(blocksAround(plan, blockStart(plan, index))).toEqual(blocks);
    expect(new Set(blocks.flat()).size).toBe(blocks.flat().length);
    expect(Math.max(...blocks.map((block) => block.length))).toBeLessThanOrEqual(WALL_GAMES_LIMIT);
  }
});
