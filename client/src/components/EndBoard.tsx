import type { WallGame } from "@chess-hub/shared";
import { replay } from "@chess-hub/shared/replay";
import { useMemo } from "react";
import { BoardView } from "./BoardView.tsx";

const EMPTY = "8/8/8/8/8/8/8/8 w - - 0 1";

/** Where a game ended. The board is empty until the game arrives, so it never shows the wrong one. */
export default function EndBoard({ game }: { game: WallGame | undefined }) {
  const played = useMemo(() => game && replay(game.moves, game.initialFen), [game]);
  // We only know standard rules, so a variant's last position may be out of reach.
  const fen = played && !played.cutShort ? played.fens.at(-1) : undefined;
  return <BoardView id="wall-end" still fen={fen ?? EMPTY} orientation={game?.myColour ?? "white"} lastMove={fen ? played?.squares.at(-1) : undefined} />;
}
