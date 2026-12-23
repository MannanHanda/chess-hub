import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { chesscomFixture } from "../testing/private-fixture.ts";
import { gameSchema, monthSchema, toImportedGame } from "./chesscom.ts";
import { readMoves } from "./pgn.ts";

test("side lines, comments and annotations are not counted as moves", () => {
  const pgn = '[Event "x"]\n\n1. e4 $1 {good [%clk 0:01:00.5]} (1. d4 d5 (1... Nf6)) 1... e5 2. O-O-O+ 1/2-1/2';
  expect(readMoves(pgn)).toEqual([{ san: "e4", clockMs: 60_500 }, { san: "e5", clockMs: null }, { san: "O-O-O+", clockMs: null }]);
});

// Reference E. The file holds other people's usernames, so it only exists on Mannan's machine.
test.skipIf(!existsSync(chesscomFixture))("December 2026 matches Reference E", () => {
  const games = monthSchema.parse(JSON.parse(readFileSync(chesscomFixture, "utf8"))).games
    .map((raw) => toImportedGame(gameSchema.parse(raw), "mannanhanda"))
    .filter((game) => game.playedAt >= 1796199743000 && game.playedAt <= 1797909860000);
  const count = (timeClass: string) => {
    const mine = games.filter((game) => game.timeClass === timeClass);
    const results = (result: string) => mine.filter((game) => game.result === result);
    return [mine.length, results("win").length, results("draw").length, results("loss").length,
      mine.filter((game) => game.rated).length, results("loss").filter((game) => game.ending === "time").length];
  };
  expect(count("rapid")).toEqual([43, 22, 0, 21, 43, 5]);
  expect(count("blitz")).toEqual([101, 54, 3, 44, 101, 15]);
  expect(count("bullet")).toEqual([307, 174, 5, 128, 282, 66]);
  expect(games.every((game) => game.variant === "standard" && game.moves.some((move) => move.clockMs !== null))).toBe(true);
});
