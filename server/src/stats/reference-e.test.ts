import { existsSync, readFileSync } from "node:fs";
import { buildReport, type StatGame, type TimeClass } from "@chess-hub/shared";
import { beforeAll, describe, expect, test } from "vitest";
import { gameSchema, monthSchema, toImportedGame } from "../sources/chesscom.ts";
import { chesscomFixture } from "../testing/private-fixture.ts";
import { toStatGames } from "../testing/stat-game.ts";

// Reference E of PLAN.md: worked out separately from the same real month of games.
const expected = {
  rapid: { results: [43, 22, 0, 21], rated: 43, onTime: 5, ratings: [1864, 1862], blocks: [12.9, 38.6, 32.1, 11.3, 5.0] },
  blitz: { results: [101, 54, 3, 44], rated: 101, onTime: 15, ratings: [1550, 1622], blocks: [15.8, 43.4, 30.2, 9.1, 1.5] },
  bullet: { results: [307, 174, 5, 128], rated: 282, onTime: 66, ratings: [1318, 1602], blocks: [17.2, 41.9, 30.1, 8.3, 2.4] },
};

describe.skipIf(!existsSync(chesscomFixture))("Reference E, December 2026", () => {
  let history: StatGame[];
  beforeAll(() => {
    const { games } = monthSchema.parse(JSON.parse(readFileSync(chesscomFixture, "utf8")));
    history = toStatGames(games.map((raw) => toImportedGame(gameSchema.parse(raw), "mannanhanda")));
  });

  test.each(Object.entries(expected))("%s", (timeClass, want) => {
    const chosen = history.filter((game) =>
      game.timeClass === (timeClass as TimeClass) && game.playedAt >= 1796199743000 && game.playedAt <= 1797909860000);
    const report = buildReport({ history, chosen: new Set(chosen.map((game) => game.id)), periodStart: null, skipped: 0 });
    const { games, wins, draws, losses } = report.overall;
    expect([games, wins, draws, losses]).toEqual(want.results);
    expect(report.ratings).toHaveLength(1);
    expect(report.ratings[0]!.games).toBe(want.rated);
    expect([report.ratings[0]!.first.rating, report.ratings[0]!.last.rating]).toEqual(want.ratings);
    expect(report.losses.endings.find((row) => row.ending === "time")?.games).toBe(want.onTime);
    const blocks = report.time.use[0]!.blocks.map((block) => block.share * 100);
    want.blocks.forEach((share, index) => expect(Math.abs(blocks[index]! - share)).toBeLessThanOrEqual(0.1));
  });
});
