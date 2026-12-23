import { replay } from "@chess-hub/shared/replay";
import { expect, test } from "vitest";
import { nameOpening, openingLookup } from "./names.ts";

const name = (moves: string) => nameOpening(replay(moves.split(" "), null).fens, openingLookup())?.name;

test("finds the deepest named position, however far the game goes on", () => {
  expect(name("e4 c6 d4 d5 e5 c5 a3 a6 h3 h6")).toBe("Caro-Kann Defense: Advance Variation, Botvinnik-Carls Defense");
});
test("the same position by another move order has the same name", () => {
  expect(name("d4 d5 c4 e6 Nc3 Nf6")).toBe(name("c4 e6 Nc3 Nf6 d4 d5"));
});
test("a game with no moves has no name", () => {
  expect(nameOpening(replay([], null).fens, openingLookup())).toBeNull();
});
