import { expect, test } from "vitest";
import { replay } from "./replay.ts";

test("castling, taking in passing and promotion all replay", () => {
  const castle = replay("e4 e5 Nf3 Nc6 Bb5 a6 O-O".split(" "), null);
  expect(castle.cutShort).toBe(false);
  expect(castle.fens).toHaveLength(8);
  expect(replay("e4 a6 e5 d5 exd6".split(" "), null).squares.at(-1)).toEqual({ from: "e5", to: "d6" });
  expect(replay(["a8=Q"], "7k/P7/8/8/8/8/8/K7 w - - 0 1").cutShort).toBe(false);
});

test("an illegal move stops the replay but keeps what came before", () => {
  const { fens, cutShort } = replay(["e4", "e5", "Ke7"], null);
  expect(cutShort).toBe(true);
  expect(fens).toHaveLength(3);
  expect(replay(["e4"], "not a position")).toMatchObject({ fens: [], cutShort: true });
});

test("a repeated position is recognised as a draw", () => {
  expect(replay("Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8".split(" "), null).draw).toBe("repetition");
});
