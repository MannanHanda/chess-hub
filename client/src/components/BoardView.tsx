import type { Colour } from "@chess-hub/shared";
import { useRef, type CSSProperties, type PointerEvent } from "react";
import { Chessboard } from "react-chessboard";
import { squareAt, useArrows } from "../useArrows.ts";
import { ArrowLayer } from "./ArrowLayer.tsx";

interface Props {
  fen: string; orientation?: Colour; lastMove?: { from: string; to: string }; labels?: boolean; id?: string;
  /** Lets pieces be moved. Says whether the piece may stay where it was put. */
  onMove?: (from: string, to: string) => boolean;
  onSquare?: (square: string) => void;
  /** Extra looks for single squares, such as the piece being moved. */
  marks?: Record<string, CSSProperties>;
  /** Lets arrows and marked squares be drawn with the right mouse button. */
  drawing?: boolean;
  /** Change at once, for a board that jumps between games. */
  still?: boolean;
}

const dark = { backgroundColor: "var(--board-dark)" };
const light = { backgroundColor: "var(--board-light)" };
const label = { position: "absolute", fontSize: "0.625rem", fontWeight: 600, lineHeight: 1, userSelect: "none" } as const;
/** A soft glow from the edges. A plain colour could pass for an ordinary dark square. */
const glow = (second: boolean) => ({ boxShadow: second ? "var(--tile-second)" : "var(--tile)" });
const mark = { backgroundImage: "linear-gradient(var(--board-mark), var(--board-mark))" };

/** Draws a position. Every board in the app goes through here, so they all look the same. */
export function BoardView({ fen, orientation = "white", lastMove, labels = false, id = "board", onMove, onSquare, marks, drawing = false, still = false }: Props) {
  // The library reports the square from its last redraw, so a quick flick can land one square short, or be lost.
  // We note the square under the pointer when it is let go, and trust that. Moving by keyboard has no pointer.
  const letGo = useRef<string | null>(null);
  const noteSquare = ({ clientX, clientY, currentTarget }: PointerEvent) => {
    letGo.current = squareAt(currentTarget, clientX, clientY);
  };
  const drop = (from: string, reported: string | null) => {
    const to = letGo.current ?? reported;
    letGo.current = null;
    return to !== null && to !== from && (onMove?.(from, to) ?? false);
  };
  const { arrows, squares, handlers } = useArrows(fen);
  const looks: Record<string, CSSProperties> = { ...(lastMove && { [lastMove.from]: mark, [lastMove.to]: mark }), ...marks };
  for (const { from, second } of squares) looks[from] = { ...looks[from], ...glow(second) };
  return (
    <div
      className="board-square" onPointerUpCapture={onMove && noteSquare} onKeyDownCapture={() => { letGo.current = null; }}
      // The library blocks the right-click menu on every board. On a board that is only a link, let it open.
      {...(drawing ? handlers : { onContextMenuCapture: (event) => event.stopPropagation() })}
    >
      <Chessboard
        options={{
          id, position: fen, boardOrientation: orientation, allowDrawingArrows: false,
          allowDragging: onMove !== undefined, allowDragOffBoard: false, allowAutoScroll: false,
          canDragPiece: ({ piece }) => piece.pieceType[0] === orientation[0],
          onPieceDrop: ({ sourceSquare, targetSquare }) => drop(sourceSquare, targetSquare),
          onSquareClick: ({ square }) => onSquare?.(square),
          animationDurationInMs: 140, showAnimations: !still, showNotation: labels, darkSquareStyle: dark, lightSquareStyle: light,
          darkSquareNotationStyle: { color: "var(--board-light)" }, lightSquareNotationStyle: { color: "var(--board-dark)" },
          alphaNotationStyle: { ...label, bottom: 1, right: 3 }, numericNotationStyle: { ...label, top: 2, left: 3 },
          squareStyles: looks,
        }}
      />
      <ArrowLayer arrows={arrows} orientation={orientation} />
    </div>
  );
}
