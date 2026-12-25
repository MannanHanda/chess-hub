import { expect, test } from "vitest";
import { betterOf, choices, luckShare, type MoveResults } from "./choices.ts";

const row = (position: number, move: string, wins: number, draws: number, losses: number): MoveResults =>
  ({ position, move, wins, draws, losses, games: wins + draws + losses, gameId: position * 10, ply: 2 });

test("the bell curve agrees with the printed tables", () => {
  expect(luckShare(0)).toBeCloseTo(1, 6);
  expect(luckShare(1)).toBeCloseTo(0.317311, 5);
  expect(luckShare(1.96)).toBeCloseTo(0.049996, 5);
  expect(luckShare(-3)).toBeCloseTo(0.0027, 5);
});

test("compares the usual move with the one that differs most", () => {
  const { compared, list } = choices([row(1, "Nf3", 90, 10, 100), row(1, "Nc3", 36, 0, 17), row(1, "d4", 20, 0, 20)]);
  expect(compared).toBe(2);
  expect(list).toHaveLength(1);
  expect(list[0]).toMatchObject({ position: 1, gameId: 10, ply: 2, games: 293, usual: { move: "Nf3", games: 200 }, other: { move: "Nc3", games: 53 }, standsOut: true });
  expect(betterOf(list[0]!).move).toBe("Nc3");
});

test("a move tried fewer than 20 times is never compared, and one real move is no choice", () => {
  expect(choices([row(1, "e4", 50, 0, 50), row(1, "d4", 19, 0, 0)])).toEqual({ compared: 0, list: [] });
  expect(choices([])).toEqual({ compared: 0, list: [] });
});

test("the same gap stops standing out once enough other pairs were looked at", () => {
  const gap = [row(0, "Nf3", 94, 0, 110), row(0, "Nc3", 36, 0, 17)]; // about 2.9 wobbles apart
  const level = (many: number) => Array.from({ length: many }, (_, nth) => [row(nth + 1, "a", 30, 0, 30), row(nth + 1, "b", 25, 0, 25)]).flat();
  expect(choices([...gap, ...level(5)]).list[0]).toMatchObject({ position: 0, standsOut: true });
  const crowded = choices([...gap, ...level(200)]);
  expect(crowded.compared).toBe(201);
  expect(crowded.list[0]).toMatchObject({ position: 0, standsOut: false });
  expect(crowded.list[0]!.byLuck).toBeGreaterThan(0.25);
});

// The honest test of a rule about luck: pretend players for whom the move makes no difference at all.
test.each([[0.5, 80, 40], [0.5, 200, 20], [0.75, 200, 20]])("a player who scores %d whatever they play is rarely told that a move matters (%i games against %i)", (chance, usual, other) => {
  let seed = 20261225;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const play = (position: number, move: string, games: number) => {
    let wins = 0;
    for (let game = 0; game < games; game++) if (random() < chance) wins++;
    return row(position, move, wins, 0, games - wins);
  };
  let misled = 0;
  for (let player = 0; player < 300; player++) {
    const rows = Array.from({ length: 50 }, (_, nth) => [play(nth, "a", usual), play(nth, "b", other)]).flat();
    if (choices(rows).list.some((choice) => choice.standsOut)) misled++;
  }
  expect(misled / 300).toBeLessThan(0.3); // the rule allows about one in four
});

test("twenty losses in a row are still partly luck", () => {
  const { list } = choices([row(1, "e4", 25, 0, 25), row(1, "f3", 0, 0, 20)]);
  expect(list[0]!.strength).toBeGreaterThan(3);
  expect(list[0]!.strength).toBeLessThan(5);
});
