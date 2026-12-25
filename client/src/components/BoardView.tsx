import type { Colour } from "@chess-hub/shared";
import { memo, useRef, type CSSProperties, type PointerEvent } from "react";
import { Chessboard } from "react-chessboard";
import { shade } from "../squares.ts";
import { squareAt, useArrows } from "../useArrows.ts";
import { ArrowLayer } from "./ArrowLayer.tsx";

interface Props {
  fen: string; orientation?: Colour; lastMove?: { from: string; to: string }; labels?: boolean; id?: string;
  /** Lets pieces be moved. Says whether the piece may stay where it was put. */
  onMove?: (from: string, to: string) => boolean;
  /** A square was pressed. Comes at once, before we know if it is a click or the start of a drag. */
  onPress?: (square: string) => void;
  /** A square was pressed and let go again. */
  onTap?: (square: string) => void;
  /** Extra looks for single squares, such as the piece being moved. */
  marks?: Record<string, CSSProperties>;
  /** Whose pieces can be dragged. The side at the bottom unless told otherwise. */
  mover?: Colour;
  /** An arrow for the move being pointed at somewhere else on the page. */
  pointer?: { from: string; to: string } | undefined;
  /** Lets arrows and marked squares be drawn with the right mouse button. */
  drawing?: boolean;
}

const dark = { backgroundColor: "var(--board-dark)" };
const light = { backgroundColor: "var(--board-light)" };
const label = { position: "absolute", fontSize: "0.625rem", fontWeight: 600, lineHeight: 1, userSelect: "none" } as const;
/** A firm edge and a wash inside it. A plain colour could pass for an ordinary dark square. */
const drawnLook = (square: string, second: boolean) => ({ boxShadow: `inset 0 0 0 0.25rem ${shade(second ? "drawn-second" : "drawn", square)}, inset 0 0 0 5rem ${second ? "var(--drawn-second-wash)" : "var(--drawn-wash)"}` });
const movedLook = (square: string) => ({ backgroundColor: shade("moved", square) });
/** How far the pointer must go before a press becomes a drag. Hands shake by a pixel or two in every click. */
const DRAG_FROM = 6;

/** Draws a position. Every board but the wall's goes through here, so they all look the same. Skips redrawing if nothing about it changed. */
export const BoardView = memo(function BoardView({ fen, orientation = "white", lastMove, labels = false, id = "board", onMove, onPress, onTap, marks, mover = orientation, pointer, drawing = false }: Props) {
  // The library reports the square from its last redraw, so a quick flick can land one square short, or be lost.
  // We note the square under the pointer when it is let go, and trust that. Moving by keyboard has no pointer.
  const letGo = useRef<string | null>(null);
  const pressed = useRef<string | null>(null);
  // We listen for presses ourselves too. The library loses a click if the mouse moves at all during it.
  const down = (event: PointerEvent) => {
    if (drawing) handlers.onPointerDownCapture(event);
    pressed.current = event.button === 0 && event.isPrimary ? squareAt(event.currentTarget, event.clientX, event.clientY) : null;
    if (pressed.current) onPress?.(pressed.current);
  };
  const up = ({ clientX, clientY, currentTarget }: PointerEvent) => {
    letGo.current = squareAt(currentTarget, clientX, clientY);
    if (letGo.current && letGo.current === pressed.current) onTap?.(letGo.current);
    pressed.current = null;
  };
  const drop = (from: string, reported: string | null) => {
    const to = letGo.current ?? reported;
    letGo.current = null;
    return to !== null && to !== from && (onMove?.(from, to) ?? false);
  };
  const { arrows, squares, handlers } = useArrows(fen);
  const looks: Record<string, CSSProperties> = { ...(lastMove && { [lastMove.from]: movedLook(lastMove.from), [lastMove.to]: movedLook(lastMove.to) }), ...marks };
  for (const { from, second } of squares) looks[from] = { ...looks[from], ...drawnLook(from, second) };
  return (
    <div
      className="board-square" onKeyDownCapture={() => { letGo.current = null; }}
      // The library blocks the right-click menu on every board. On a board that is only a link, let it open.
      {...(drawing ? handlers : { onContextMenuCapture: (event) => event.stopPropagation() })}
      onPointerDownCapture={down} onPointerUpCapture={up}
    >
      <Chessboard
        options={{
          id, position: fen, boardOrientation: orientation, allowDrawingArrows: false,
          allowDragging: onMove !== undefined, allowDragOffBoard: false, allowAutoScroll: false,
          canDragPiece: ({ piece }) => piece.pieceType[0] === mover[0],
          onPieceDrop: ({ sourceSquare, targetSquare }) => drop(sourceSquare, targetSquare),
          dragActivationDistance: DRAG_FROM, dropSquareStyle: { boxShadow: "inset 0 0 0 0.25rem var(--on-board)" },
          animationDurationInMs: 140, showNotation: labels, darkSquareStyle: dark, lightSquareStyle: light,
          darkSquareNotationStyle: { color: "var(--board-light)" }, lightSquareNotationStyle: { color: "var(--board-dark)" },
          alphaNotationStyle: { ...label, bottom: 1, right: 3 }, numericNotationStyle: { ...label, top: 2, left: 3 },
          squareStyles: looks,
        }}
      />
      <ArrowLayer arrows={pointer ? [...arrows, { ...pointer, second: false }] : arrows} orientation={orientation} />
    </div>
  );
});
