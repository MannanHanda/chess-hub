import type { GameSummary } from "@chess-hub/shared";
import { replay } from "@chess-hub/shared/replay";
import { useMemo } from "react";
import { useGame } from "../api.ts";
import { formatAgo, outcome, sourceNames, timeClassNames, timeControl } from "../format.ts";
import { BoardView } from "./BoardView.tsx";
import { GameLink } from "./GameLink.tsx";

/** The last game played, stopped where it ended. */
export default function LatestGame({ game }: { game: GameSummary }) {
  const { data } = useGame(String(game.id));
  const played = useMemo(() => data && replay(data.moves.map((move) => move.san), data.initialFen), [data]);
  const fen = played?.fens.at(-1);
  return (
    <GameLink id={game.id} door="latest" className="panel latest">
      <div className="latest-board">
        {fen ? <BoardView id="latest" fen={fen} orientation={game.myColour} lastMove={played?.squares.at(-1)} /> : <span className="bone board-square" />}
      </div>
      <div className="latest-words">
        <span className="quiet">Your last game, {formatAgo(game.playedAt)}</span>
        <h2><span className="outcome" data-result={game.result ?? "none"}>{outcome(game)}</span> against {game.oppName}</h2>
        <p className="quiet">{game.openingName ?? "No named opening"}</p>
        <p className="quiet">{timeClassNames[game.timeClass]} {timeControl(game)} on {sourceNames[game.source]}</p>
        <span className="btn small">Play it through</span>
      </div>
    </GameLink>
  );
}
