import type { Move } from "chess.js";
import { useEffect, useState } from "react";
import { operaEnding, operaPuzzle } from "../opera.ts";
import { PuzzleBoard, type Verdict } from "./PuzzleBoard.tsx";
import { PuzzleWindow, useDepth } from "./TourStage.tsx";

const WRONG_MS = 1100;
const NEXT_MOVE_MS = 1100;

/** A real puzzle to try, on the same board as your own ones. Nothing is saved. */
export default function TourPuzzle() {
  const { flat } = useDepth();
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [slipped, setSlipped] = useState(false);
  const [found, setFound] = useState(false);
  /** How much of the ending has been played out. Null until it is solved or given up. */
  const [shown, setShown] = useState<number | null>(null);

  useEffect(() => {
    if (verdict?.kind !== "wrong") return;
    const timer = setTimeout(() => setVerdict(null), WRONG_MS);
    return () => clearTimeout(timer);
  }, [verdict]);
  useEffect(() => {
    if (shown === null || shown === operaEnding.length - 1) return;
    const timer = setTimeout(() => { setVerdict(null); setShown(shown + 1); }, NEXT_MOVE_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  const { answer } = operaPuzzle;
  const onTry = (move: Move) => {
    const right = move.from === answer.from && move.to === answer.to;
    setVerdict({ kind: right ? "right" : "wrong", move });
    if (right) { setFound(true); setShown(0); } else setSlipped(true);
  };
  const board = { puzzle: operaPuzzle, review: shown === null ? null : operaEnding[shown]!, verdict, onTry, onAgain: () => setVerdict(null) };
  return (
    <div className="tour-puzzle">
      {flat ? <PuzzleBoard {...board} fresh hinted={false} /> : <PuzzleWindow {...board} found={found} />}
      <p>
        {shown !== null ? `${found ? "That's it!" : "Queen to b8."} It gives up the queen, then the rook mates.`
          : slipped ? "Not that one. His move looks like a blunder at first." : "White to play. Press a piece, then where it goes."}
      </p>
      {/* Hidden, not removed, so the board above it stays still. */}
      <button type="button" className="btn small bare" style={shown === null ? undefined : { visibility: "hidden" }} onClick={() => { setVerdict(null); setShown(0); }}>Show me his move</button>
    </div>
  );
}
