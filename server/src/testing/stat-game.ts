import { localClock, type StatGame } from "@chess-hub/shared";
import type { ImportedGame } from "../sources/types.ts";

/** Skips the database: turns imported games straight into what the stats functions take. */
export function toStatGames(games: ImportedGame[]): StatGame[] {
  const local = localClock("Europe/London");
  return games.map((game, index) => {
    const own = game.moves.filter((move) => (move.ply % 2 === 1) === (game.myColour === "white"));
    const { hour, month } = local(game.startedAt ?? game.playedAt);
    return {
      id: index + 1, accountId: 1, source: "chesscom", timeClass: game.timeClass, startedAt: game.startedAt,
      playedAt: game.playedAt, localHour: hour, localMonth: month, rated: game.rated, colour: game.myColour,
      result: game.result!, ending: game.ending, rating: game.myRating, oppRating: game.oppRating, opponent: game.oppName, opening: game.openingName,
      baseSeconds: game.baseSeconds, spentMs: own.map((move) => move.spentMs), clockAt20Ms: own[19]?.clockMs ?? null,
    };
  });
}
