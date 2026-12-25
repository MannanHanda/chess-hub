import type { PuzzleList } from "@chess-hub/shared/puzzles";
import { Link } from "react-router";
import { plural } from "../format.ts";
import { TileBoard } from "./Bits.tsx";
import { BoardView } from "./BoardView.tsx";

/** One puzzle on Home, or an offer to look for the first. */
export default function PuzzleCard({ list }: { list: PuzzleList }) {
  const next = list.puzzles[0];
  return (
    <Link to="/puzzles" className="panel latest puzzle-card">
      <div className="latest-board">
        {next ? <BoardView id="puzzle-card" fen={next.puzzle.fen} orientation={next.puzzle.colour} lastMove={next.puzzle.lastMove} /> : <TileBoard />}
      </div>
      <div className="latest-words">
        <h3>{next ? <>You missed something here against {next.oppName}</> : <>Find the moments you missed</>}</h3>
        <p className="quiet">{next ? <>{next.puzzle.colour === "white" ? "White" : "Black"} to play. {list.ready > 1 && `${plural(list.ready, "puzzle")} from your games ready.`}</> : "We look through your own rapid and blitz games and turn them into puzzles."}</p>
        <span className="btn small">{next ? "Try again" : "Start looking"}</span>
      </div>
    </Link>
  );
}
