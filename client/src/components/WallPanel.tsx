import type { Wall } from "@chess-hub/shared";
import { useQueries } from "@tanstack/react-query";
import { memo, useMemo, type Ref } from "react";
import { wallBlock } from "../api.ts";
import { formatDate, outcome, resultWords, sourceNames, timeClassNames, timeControl } from "../format.ts";
import { later } from "../later.tsx";
import { blocksAround, blockStart, gamesNear, type Layout } from "../wallLayout.ts";
import { GameLink } from "./GameLink.tsx";

const StillBoard = later(() => import("./StillBoard.tsx"), <span className="bone board-square" />);
const words: Record<string, string> = { w: resultWords.win, d: resultWords.draw, l: resultWords.loss, "-": "No result" };

interface Props {
  ref: Ref<HTMLElement>; wall: Wall; plan: Layout; index: number;
  held: boolean;
  onPick: (index: number) => void;
  onLetGo: () => void;
}

/** One game from the wall: how it ended, its neighbours made bigger, and who it was against. It has its own place, so it never covers the wall. */
export const WallPanel = memo(function WallPanel({ ref, wall, plan, index, held, onPick, onLetGo }: Props) {
  const id = wall.ids[index]!;
  // Only worked out again when the pointer reaches another block, not at every square.
  const start = blockStart(plan, index);
  const blocks = useMemo(() => blocksAround(plan, start).map((block) => block.map((one) => wall.ids[one]!)), [plan, start, wall]);
  const answers = useQueries({ queries: blocks.map(wallBlock) });
  const game = answers[0]?.data?.get(id);
  const [pieces = "", move] = (game?.end ?? "").split(" ");
  return (
    <aside ref={ref} className="wall-panel" aria-live="polite" aria-label="The game you're looking at">
      <div className="wall-end" data-door={`wall-${id}`}>
        <StillBoard placement={pieces} orientation={game?.myColour ?? "white"} lastMove={move} />
        {game && !pieces && <p>We can't draw the end of this one</p>}
      </div>
      <div className="wall-near" aria-hidden="true">
        {gamesNear(plan, index).map((near, nth) => <i key={nth} data-result={near === null ? "gap" : wall.results[near]} onClick={() => near !== null && onPick(near)} />)}
      </div>
      <div className="wall-words">
        <strong>{game ? outcome(game) : words[wall.results[index]!]}</strong>
        <span>{game ? <>against {game.oppName}{game.oppRating !== null && ` (${game.oppRating})`}</> : "\u00a0"}</span>
        <span className="quiet">{formatDate(wall.at[index]! * 1000)}</span>
        <span className="quiet">{game ? game.openingName ?? "No named opening" : "\u00a0"}</span>
        <span className="quiet">{game ? `${timeClassNames[game.timeClass]} ${timeControl(game)} on ${sourceNames[game.source]}, ${Math.ceil(game.plyCount / 2)} moves` : "\u00a0"}</span>
      </div>
      <div className="wall-do">
        <GameLink id={id} door="wall-link" className="btn small" growFrom={() => document.querySelector<HTMLElement>(".wall-end .board-square")}>Open this game</GameLink>
        {held && <button type="button" className="btn small bare" title="Or press Esc" onClick={onLetGo}>Let go</button>}
      </div>
    </aside>
  );
});
