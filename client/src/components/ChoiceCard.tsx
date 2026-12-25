import { betterOf, score, type ShownChoice } from "@chess-hub/shared";
import { useMemo } from "react";
import { playLine, writtenLine } from "../lines.ts";
import { ResultBar, Score } from "./Score.tsx";
import StillBoard from "./StillBoard.tsx";

/** A position where the player has two habits, side by side. Pressing it opens it on the big board. */
export function ChoiceCard({ choice, onOpen }: { choice: ShownChoice; onOpen(): void }) {
  const { line, colour, usual, other, standsOut } = choice;
  const { chess, lastMove } = useMemo(() => playLine(line), [line]);
  return (
    <button type="button" className="panel choice" onClick={onOpen}>
      <StillBoard placement={chess.fen().split(" ", 1)[0]!} orientation={colour} lastMove={lastMove && lastMove.from + lastMove.to} />
      <span className="choice-words">
        <span className="choice-line"><strong>{line.length === 0 ? "Your first move" : `After ${writtenLine(line)}`}</strong> <span className="quiet">as {colour === "white" ? "White" : "Black"}</span></span>
        {[usual, other].map((move) => (
          <span key={move.move} className="choice-move">
            <strong>{move.move}</strong><ResultBar {...move} /><span><Score value={score(move)} games={move.games} /></span>
          </span>
        ))}
        {standsOut && <span className="choice-verdict">{betterOf(choice).move} has gone better, by more than luck usually explains</span>}
      </span>
    </button>
  );
}
