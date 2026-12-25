import type { Chess, Move, Square } from "chess.js";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { shade } from "./squares.ts";

export const pickedLook = (square: string): CSSProperties => ({ backgroundColor: shade("moved", square), boxShadow: "inset 0 0 0 0.25rem var(--on-board)" });
const canGo = (square: string): CSSProperties => ({ backgroundImage: `radial-gradient(circle, ${shade("dot", square)} 18%, transparent 20%)` });
const canTake = (square: string): CSSProperties => ({ backgroundImage: `radial-gradient(circle, transparent 64%, ${shade("dot", square)} 66%)` });

/** Playing a move by hand: drag a piece, or press it and then where it goes. Give what it returns to BoardView. */
export function usePicking(chess: Chess, mover: "w" | "b", onMove: (move: Move) => void) {
  const [picked, setPicked] = useState<{ on: Chess; square: string } | null>(null);
  const chosen = picked?.on === chess ? picked.square : null; // a new position starts with nothing chosen
  const setChosen = (square: string | null) => setPicked(square === null ? null : { on: chess, square });
  const targets = useMemo(() => (chosen ? chess.moves({ square: chosen as Square, verbose: true }) : []), [chess, chosen]);
  const isMine = (square: string) => chess.get(square as Square)?.color === mover;
  const attempt = (from: string, to: string) => {
    const legal = chess.moves({ square: from as Square, verbose: true }).find((move) => move.to === to);
    if (!legal) return false; // the piece stays chosen, so its moves stay in view
    setChosen(null);
    onMove(legal);
    return true;
  };
  // Pressing a piece shows its moves at once, in case it is about to be dragged. Clicking it again hides them.
  const wasChosen = useRef(false);
  const press = (square: string) => {
    wasChosen.current = square === chosen;
    if (isMine(square)) setChosen(square);
  };
  const tap = (square: string) => {
    if (isMine(square)) { if (wasChosen.current) setChosen(null); return; }
    if (!chosen || !attempt(chosen, square)) setChosen(null);
  };
  const marks: Record<string, CSSProperties> = {};
  if (chosen) {
    marks[chosen] = pickedLook(chosen);
    for (const move of targets) marks[move.to] = { ...marks[move.to], ...(move.captured ? canTake : canGo)(move.to) };
  }
  return { attempt, press, tap, marks };
}
