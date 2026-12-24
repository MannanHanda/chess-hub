import { expect, test } from "vitest";
import { isDark, shade, spotOf } from "./squares.ts";

test("knows light squares from dark ones", () => {
  expect(["a1", "h8", "d4"].map(isDark)).toEqual([true, true, true]);
  expect(["h1", "a8", "d5"].map(isDark)).toEqual([false, false, false]);
  expect(shade("moved", "d5")).toBe("var(--moved-on-light)");
});

test("finds a square from either side of the board", () => {
  expect(spotOf("a1", "white")).toEqual({ left: "0%", top: "87.5%" });
  expect(spotOf("a1", "black")).toEqual({ left: "87.5%", top: "0%" });
});
