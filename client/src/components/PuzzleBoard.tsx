import type { Puzzle, Step } from "@chess-hub/shared/puzzles";
import { Chess, type Move, type Square } from "chess.js";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { shade, spotOf } from "../squares.ts";
import { BoardView } from "./BoardView.tsx";
import { Icon } from "./Icon.tsx";

const pickedLook = (square: string): CSSProperties => ({ backgroundColor: shade("moved", square), boxShadow: "inset 0 0 0 0.25rem var(--on-board)" });
const canGo = (square: string): CSSProperties => ({ backgroundImage: `radial-gradient(circle, ${shade("dot", square)} 18%, transparent 20%)` });
const canTake = (square: string): CSSProperties => ({ backgroundImage: `radial-gradient(circle, transparent 64%, ${shade("dot", square)} 66%)` });

/** What a move turned out to be. "close" is a good move that isn't the best one. */
export interface Verdict { kind: "right" | "close" | "wrong"; move: Move }
const signs = { right: "check", close: "again", wrong: "close" } as const;

export interface PuzzleBoardProps {
  puzzle: Puzzle;
  /** Show the opponent's move being played first. */
  fresh: boolean;
  /** Point at the piece to move. */
  hinted: boolean;
  /** Once it is over: the position being looked at, which may be before or after the puzzle. */
  review: Step | null;
  /** Shown for a moment after each try. A move that isn't the answer stays on the board that long, then goes back. */
  verdict: Verdict | null;
  onTry(move: Move): void;
  /** They have started on another move, so the verdict is old news. */
  onAgain(): void;
}

/** One position to solve. Drag a piece, or press it and then where it goes. */
export function PuzzleBoard({ puzzle, fresh, hinted, review, verdict, onTry, onAgain }: PuzzleBoardProps) {
  const [begun, setBegun] = useState(!fresh);
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => {
    if (begun) return;
    const timer = setTimeout(() => setBegun(true), 600);
    return () => clearTimeout(timer);
  }, [begun]);

  const chess = useMemo(() => new Chess(puzzle.fen), [puzzle]);
  const targets = useMemo(() => (chosen ? chess.moves({ square: chosen as Square, verbose: true }) : []), [chess, chosen]);
  const isMine = (square: string) => chess.get(square as Square)?.color === puzzle.colour[0];
  const attempt = (from: string, to: string) => {
    const legal = chess.moves({ square: from as Square, verbose: true }).find((move) => move.to === to);
    if (!legal) return false; // the piece stays chosen, so its moves stay in view
    setChosen(null);
    onTry(legal);
    return true;
  };
  // Pressing a piece shows its moves at once, in case it is about to be dragged. Clicking it again hides them.
  const wasChosen = useRef(false);
  const press = (square: string) => {
    if (verdict) onAgain();
    wasChosen.current = square === chosen;
    if (isMine(square)) setChosen(square);
  };
  const tap = (square: string) => {
    if (isMine(square)) { if (wasChosen.current) setChosen(null); return; }
    if (!chosen || !attempt(chosen, square)) setChosen(null);
  };

  const slip = !review && verdict && verdict.kind !== "right" ? verdict.move : null;
  const marks: Record<string, CSSProperties> = {};
  if (!review && hinted) marks[puzzle.answer.from] = pickedLook(puzzle.answer.from);
  if (!review && chosen) {
    marks[chosen] = pickedLook(chosen);
    for (const move of targets) marks[move.to] = { ...marks[move.to], ...(move.captured ? canTake : canGo)(move.to) };
  }
  if (verdict) marks[verdict.move.to] = { backgroundColor: `var(--verdict-${verdict.kind})` };
  const playable = begun && !review;
  return (
    <div className="puzzle-board" data-door={`puzzle-${puzzle.gameId}`} data-playable={playable} data-verdict={verdict?.kind}>
      <BoardView
        id="puzzle" labels drawing orientation={puzzle.colour} marks={marks}
        fen={review ? review.fen : slip ? slip.after : begun ? puzzle.fen : puzzle.setupFen}
        lastMove={review ? review.lastMove : slip ? undefined : begun ? puzzle.lastMove : undefined}
        onMove={playable ? attempt : undefined} onPress={playable ? press : undefined} onTap={playable ? tap : undefined}
      />
      {verdict && <span className="verdict" data-kind={verdict.kind} style={spotOf(verdict.move.to, puzzle.colour)} aria-hidden="true"><i><Icon name={signs[verdict.kind]} /></i></span>}
    </div>
  );
}
