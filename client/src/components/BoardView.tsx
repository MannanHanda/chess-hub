import type { Colour } from "@chess-hub/shared";
import { Chessboard } from "react-chessboard";

interface Props { fen: string; orientation?: Colour; lastMove?: { from: string; to: string }; labels?: boolean; id?: string }

const dark = { backgroundColor: "var(--board-dark)" };
const light = { backgroundColor: "var(--board-light)" };
const label = { position: "absolute", fontSize: "0.625rem", fontWeight: 600, lineHeight: 1, userSelect: "none" } as const;
const mark = { backgroundImage: "linear-gradient(var(--board-mark), var(--board-mark))" };

/** Draws a position. Every board in the app goes through here, so they all look the same. */
export function BoardView({ fen, orientation = "white", lastMove, labels = false, id = "board" }: Props) {
  return (
    <div className="board-square">
      <Chessboard
        options={{
          id, position: fen, boardOrientation: orientation, allowDragging: false, allowDrawingArrows: false,
          animationDurationInMs: 140, showNotation: labels, darkSquareStyle: dark, lightSquareStyle: light,
          darkSquareNotationStyle: { color: "var(--board-light)" }, lightSquareNotationStyle: { color: "var(--board-dark)" },
          alphaNotationStyle: { ...label, bottom: 1, right: 3 }, numericNotationStyle: { ...label, top: 2, left: 3 },
          squareStyles: lastMove ? { [lastMove.from]: mark, [lastMove.to]: mark } : {},
        }}
      />
    </div>
  );
}
