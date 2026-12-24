import { Link } from "react-router";
import { usePuzzles } from "../api.ts";
import { plural } from "../format.ts";
import { TileBoard } from "./Bits.tsx";
import { BoardView } from "./BoardView.tsx";

/** One puzzle on Home, or an offer to look for the first. Quiet when there is nothing to do. */
export default function PuzzleCard() {
  const { data } = usePuzzles();
  const next = data?.puzzles[0];
  if (!data || (!next && data.total > 0)) return null;
  return (
    <Link to="/puzzles" className="panel latest puzzle-card">
      <div className="latest-board">
        {next ? <BoardView id="puzzle-card" fen={next.puzzle.fen} orientation={next.puzzle.colour} lastMove={next.puzzle.lastMove} /> : <TileBoard />}
      </div>
      <div className="latest-words">
        <span className="quiet">A second chance</span>
        <h2>{next ? <>You missed something here against {next.oppName}</> : <>Find the moments you missed</>}</h2>
        <p className="quiet">{next ? <>{next.puzzle.colour === "white" ? "White" : "Black"} to play. {data.ready > 1 && `${plural(data.ready, "puzzle")} from your games ready.`}</> : "We look through your own rapid and blitz games and turn them into puzzles."}</p>
        <span className="btn small">{next ? "Try again" : "Start looking"}</span>
      </div>
    </Link>
  );
}
