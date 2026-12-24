import type { GameSummary } from "@chess-hub/shared";
import { replay } from "@chess-hub/shared/replay";
import { useMemo } from "react";
import { Link } from "react-router";
import { useGame } from "../api.ts";
import { endingNames, formatDate, sourceNames, timeClassNames } from "../format.ts";
import { BoardView } from "./BoardView.tsx";

/** The strongest player beaten on each site. Two sites' ratings are different scales, so they never share a list. */
export default function BestWins({ wins }: { wins: GameSummary[] }) {
  const sites = [...new Set(wins.map((win) => win.source))];
  return (
    <section aria-label="Your best wins">
      <h2 className="section-title">The strongest players you've beaten</h2>
      <div className="best-wins">{sites.map((site) => <BestWin key={site} wins={wins.filter((win) => win.source === site)} />)}</div>
    </section>
  );
}

/** One site's strongest win on its board, with the other time controls listed under it. */
export function BestWin({ wins: [best, ...others], from = "/" }: { wins: GameSummary[]; from?: string }) {
  const { data } = useGame(String(best!.id));
  const end = useMemo(() => data && replay(data.moves.map((move) => move.san), data.initialFen), [data]);
  const fen = end?.fens.at(-1);
  const win = best!;
  const site = win.source;
  return (
    <article className="panel best-win">
      <Link to={`/games/${win.id}`} state={{ from }} className="best-lead">
        {fen ? <BoardView id={`best-${site}`} fen={fen} orientation={win.myColour} lastMove={end?.squares.at(-1)} /> : <span className="bone board-square" />}
        <span className="best-words">
          <span className="site">{sourceNames[site]}</span>
          <strong className="best-rating">{win.oppRating}</strong>
          <strong>{win.oppName}</strong>
          <span className="quiet">Won by {endingNames[win.ending]}. {timeClassNames[win.timeClass]}, {formatDate(win.playedAt)}.</span>
          {win.myRating !== null && <span className="quiet">You were {win.myRating}.</span>}
        </span>
      </Link>
      {others.length > 0 && (
        <ul className="best-others">
          {others.map((other) => (
            <li key={other.id}><Link to={`/games/${other.id}`} state={{ from }}><span>{timeClassNames[other.timeClass]}</span><span>{other.oppName}</span><strong className="num">{other.oppRating}</strong></Link></li>
          ))}
        </ul>
      )}
    </article>
  );
}
