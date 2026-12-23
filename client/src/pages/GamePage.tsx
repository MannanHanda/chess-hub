import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useGame } from "../api.ts";
import { GameBoard } from "../components/GameBoard.tsx";
import { endingNames, formatDate, sourceNames, timeClassNames, timeControl } from "../format.ts";

export default function GamePage() {
  const { id = "" } = useParams();
  const { data: game, error } = useGame(id);
  const [params, setParams] = useSearchParams();
  const [position, setPosition] = useState(() => Number.parseInt(params.get("move") ?? "0", 10) || 0);

  // The address follows the board after a pause. Driving the board from the address
  // instead would drop fast key presses, because the router updates at low priority.
  const shown = params.get("move") ?? "0";
  useEffect(() => {
    if (String(position) === shown) return;
    // "replace" keeps the back button useful: it leaves the game instead of undoing a move.
    const timer = setTimeout(() => setParams({ move: String(position) }, { replace: true }), 250);
    return () => clearTimeout(timer);
  }, [position, shown, setParams]);

  if (error) return <main className="page"><h1>{error.message}</h1><p><Link to="/games">All games</Link></p></main>;
  if (!game) return <main className="page"><p className="quiet">Loading</p></main>;

  const outcome = !game.result ? "No result" : `${{ win: "Won", draw: "Drew", loss: "Lost" }[game.result]} by ${endingNames[game.ending]}`;
  return (
    <main className="page">
      <h1>{game.myName} v {game.oppName}</h1>
      <p>
        <span className="site" data-source={game.source}>{sourceNames[game.source]}</span>{" "}
        <span className="result" data-result={game.result ?? "unknown"}>{outcome}</span>. {game.openingName && `${game.openingName}. `}
        {timeClassNames[game.timeClass]} {timeControl(game)}, {game.rated ? "rated" : "unrated"}, {formatDate(game.playedAt)}.{" "}
        {game.url && <a href={game.url} target="_blank" rel="noreferrer">See it on {sourceNames[game.source]}</a>}
      </p>
      <GameBoard key={game.id} game={game} position={position} onPosition={setPosition} />
    </main>
  );
}
