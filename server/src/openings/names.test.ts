import { replay } from "@chess-hub/shared/replay";
import { expect, test } from "vitest";
import { fewestPieces, nameOpening, openingLookup } from "./names.ts";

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
test("stopping the replay early never changes the name", () => {
  // Swaps off nearly everything, so the short replay really is shorter.
  const moves = "e4 d5 exd5 Qxd5 Nc3 Qxg2 Bxg2 Nc6 Bxc6+ bxc6 Qf3 e5 Qxc6+ Bd7 Qxa8+ Ke7 Qxf8+ Kxf8 Nd5 c6 Nb4 a5 Nxc6 Bxc6 Nf3 Bxf3".split(" ");
  const whole = replay(moves, null);
  const short = replay(moves, null, fewestPieces());
  expect(whole.cutShort).toBe(false);
  expect(short.fens.length).toBeLessThan(whole.fens.length);
  expect(nameOpening(short.fens, openingLookup())).toEqual(nameOpening(whole.fens, openingLookup()));
});
