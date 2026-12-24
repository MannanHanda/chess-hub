import type { WallGame } from "@chess-hub/shared";
import { formatDate, outcome, resultWords, sourceNames, timeClassNames, timeControl } from "../format.ts";
import { later } from "../later.tsx";
import { GameLink } from "./GameLink.tsx";

const EndBoard = later(() => import("./EndBoard.tsx"), <span className="bone board-square" />);
const words: Record<string, string> = { w: resultWords.win, d: resultWords.draw, l: resultWords.loss, "-": "No result" };

/** One game from the wall. The date and result are known at once. "game" follows when the pointer rests. */
export function WallCard({ id, result, at, pinned, game }: { id: number; result: string; at: number; pinned: boolean; game: WallGame | undefined }) {
  return (
    <>
      <EndBoard game={game} />
      <div className="wall-words">
        <span className="quiet">{formatDate(at)}</span>
        <strong>{game ? outcome(game) : words[result]}</strong>
        {game && (
          <>
            <span>against {game.oppName}{game.oppRating !== null && ` (${game.oppRating})`}</span>
            <span className="quiet">{game.openingName ?? "No named opening"}</span>
            <span className="quiet">{timeClassNames[game.timeClass]} {timeControl(game)} on {sourceNames[game.source]}, {Math.ceil(game.plyCount / 2)} moves</span>
          </>
        )}
        {pinned && <GameLink id={id} door="wall" className="link">Open this game</GameLink>}
      </div>
    </>
  );
}
