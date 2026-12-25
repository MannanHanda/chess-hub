import type { Puzzle, Step } from "@chess-hub/shared/puzzles";
import { Chess, type Move } from "chess.js";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { spotOf } from "../squares.ts";
import { pickedLook, usePicking } from "../usePicking.ts";
import { BoardView } from "./BoardView.tsx";
import { Icon } from "./Icon.tsx";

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
  useEffect(() => {
    if (begun) return;
    const timer = setTimeout(() => setBegun(true), 600);
    return () => clearTimeout(timer);
  }, [begun]);

  const chess = useMemo(() => new Chess(puzzle.fen), [puzzle]);
  const picking = usePicking(chess, puzzle.colour[0] as "w" | "b", onTry);
  const press = (square: string) => {
    if (verdict) onAgain();
    picking.press(square);
  };

  const slip = !review && verdict && verdict.kind !== "right" ? verdict.move : null;
  const marks: Record<string, CSSProperties> = {};
  if (!review && hinted) marks[puzzle.answer.from] = pickedLook(puzzle.answer.from);
  if (!review) for (const [square, look] of Object.entries(picking.marks)) marks[square] = { ...marks[square], ...look };
  if (verdict) marks[verdict.move.to] = { backgroundColor: `var(--verdict-${verdict.kind})` };
  const playable = begun && !review;
  return (
    <div className="puzzle-board" data-door={`puzzle-${puzzle.gameId}`} data-playable={playable} data-verdict={verdict?.kind}>
      <BoardView
        id="puzzle" labels drawing orientation={puzzle.colour} marks={marks}
        fen={review ? review.fen : slip ? slip.after : begun ? puzzle.fen : puzzle.setupFen}
        lastMove={review ? review.lastMove : slip ? undefined : begun ? puzzle.lastMove : undefined}
        onMove={playable ? picking.attempt : undefined} onPress={playable ? press : undefined} onTap={playable ? picking.tap : undefined}
      />
      {verdict && <span className="verdict" data-kind={verdict.kind} style={spotOf(verdict.move.to, puzzle.colour)} aria-hidden="true"><i><Icon name={signs[verdict.kind]} /></i></span>}
    </div>
  );
}
