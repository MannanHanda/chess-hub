import type { Puzzle } from "@chess-hub/shared/puzzles";
import { Chess, type Square } from "chess.js";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { BoardView } from "./BoardView.tsx";

const chosenMark: CSSProperties = { backgroundImage: "linear-gradient(var(--puzzle-mark), var(--puzzle-mark))" };
const canGo: CSSProperties = { backgroundImage: "radial-gradient(circle, var(--puzzle-dot) 17%, transparent 19%)" };
const canTake: CSSProperties = { backgroundImage: "radial-gradient(circle, transparent 62%, var(--puzzle-dot) 64%)" };

interface Props {
  puzzle: Puzzle;
  /** Show the opponent's move being played first. */
  fresh: boolean;
  /** Point at the piece to move. */
  hinted: boolean;
  solved: boolean;
  /** Says whether the move was the answer. "san" is its written name, such as "Nf3". */
  onTry(move: { from: string; to: string; san: string }): boolean;
}

/** One position to solve. Drag a piece, or press it and then where it goes. */
export function PuzzleBoard({ puzzle, fresh, hinted, solved, onTry }: Props) {
  const [begun, setBegun] = useState(!fresh);
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => {
    if (begun) return;
    const timer = setTimeout(() => setBegun(true), 600);
    return () => clearTimeout(timer);
  }, [begun]);

  const chess = useMemo(() => new Chess(puzzle.fen), [puzzle]);
  const solvedFen = useMemo(() => { const end = new Chess(puzzle.fen); end.move(puzzle.answer.san); return end.fen(); }, [puzzle]);
  const targets = chosen ? chess.moves({ square: chosen as Square, verbose: true }) : [];
  const attempt = (from: string, to: string) => {
    setChosen(null);
    const legal = chess.moves({ square: from as Square, verbose: true }).find((move) => move.to === to);
    return legal !== undefined && onTry(legal);
  };
  const press = (square: string) => {
    if (chosen && targets.some((move) => move.to === square)) attempt(chosen, square);
    else setChosen(square !== chosen && chess.get(square as Square)?.color === puzzle.colour[0] ? square : null);
  };

  const marks: Record<string, CSSProperties> = {};
  if (!solved && hinted) marks[puzzle.answer.from] = chosenMark;
  if (!solved && chosen) {
    marks[chosen] = chosenMark;
    for (const move of targets) marks[move.to] = move.captured ? canTake : canGo;
  }
  const playable = begun && !solved;
  return (
    <div className="puzzle-board" data-door={`puzzle-${puzzle.gameId}`} data-playable={playable}>
      <BoardView
        id="puzzle" labels orientation={puzzle.colour} marks={marks}
        fen={solved ? solvedFen : begun ? puzzle.fen : puzzle.setupFen}
        lastMove={solved ? puzzle.answer : begun ? puzzle.lastMove : undefined}
        onMove={playable ? attempt : undefined} onSquare={playable ? press : undefined}
      />
    </div>
  );
}
