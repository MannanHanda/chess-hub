import { expect, test } from "vitest";
import { drawOver } from "./useArrows.ts";

test("drawing an arrow again rubs it out, or changes its colour", () => {
  const plan = { from: "g1", to: "f3", second: false };
  const threat = { from: "d8", to: "h4", second: true };
  const both = drawOver(drawOver([], plan), threat);
  expect(both).toEqual([plan, threat]);
  expect(drawOver(both, plan)).toEqual([threat]);
  expect(drawOver([plan], { ...plan, second: true })).toEqual([{ ...plan, second: true }]);
});

test("a marked square works the same way", () => {
  const square = { from: "e5", to: "e5", second: false };
  expect(drawOver([square], { ...square, second: true })).toEqual([{ ...square, second: true }]);
  expect(drawOver([square], square)).toEqual([]);
});
