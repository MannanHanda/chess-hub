import { Chess } from "chess.js";
import { expect, test } from "vitest";
import { opera, operaEnding, operaPuzzle } from "./opera.ts";

test("the tour's game is legal from start to finish", () => {
  expect(opera.cutShort).toBe(false);
  expect(opera.fens).toHaveLength(34);
});

test("the tour's puzzle has White to play, and its answer leads to mate", () => {
  const board = new Chess(operaPuzzle.fen);
  expect(board.turn()).toBe("w");
  expect(board.move({ from: operaPuzzle.answer.from, to: operaPuzzle.answer.to }).san).toBe("Qb8+");
  expect(operaEnding.map(({ san }) => san)).toEqual(["Qb8+", "Nxb8", "Rd8#"]);
  expect(operaEnding[0]!.fen).toBe(board.fen());
  expect(new Chess(operaEnding.at(-1)!.fen).isCheckmate()).toBe(true);
});
