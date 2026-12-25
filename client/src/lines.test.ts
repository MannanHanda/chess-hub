import { expect, test } from "vitest";
import { nextMove, playLine, writtenLine, writtenMove } from "./lines.ts";

test("writes moves the way players do", () => {
  expect(writtenLine([])).toBe("");
  expect(writtenLine(["e4", "c5", "Nf3"])).toBe("1 e4 c5 2 Nf3");
  expect(writtenMove("Bb5", 5)).toBe("3 Bb5");
  expect(writtenMove("a6", 6)).toBe("3… a6");
});
test("an address with nonsense in it keeps what could be played", () => {
  expect(playLine(["e4", "e5", "Ke3", "d4"])).toMatchObject({ legal: ["e4", "e5"], lastMove: { from: "e7", to: "e5" } });
  expect(playLine([]).lastMove).toBeUndefined();
});
test("forward goes back the way we came, and then on along the usual moves", () => {
  expect(nextMove(["e4"], ["e4", "c5", "Nf3"], "e5")).toBe("c5");
  expect(nextMove(["d4"], ["e4", "c5"], "d5")).toBe("d5");
  expect(nextMove(["e4", "c5"], ["e4", "c5"], "Nf3")).toBe("Nf3");
  expect(nextMove(["e4"], ["e4"], undefined)).toBeUndefined();
});
