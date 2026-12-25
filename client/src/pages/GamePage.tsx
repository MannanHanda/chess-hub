import { useEffect, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { useGame } from "../api.ts";
import { BackLink } from "../components/BackLink.tsx";
import { Bones, Empty } from "../components/Bits.tsx";
import { GameBoard } from "../components/GameBoard.tsx";
import { GameMemory } from "../components/GameMemory.tsx";
import { Icon } from "../components/Icon.tsx";
import { useGameDoor } from "../gameDoor.ts";
import { formatDate, outcome, sourceNames, timeClassNames, timeControl } from "../format.ts";

export default function GamePage() {
  const { id = "" } = useParams();
  const { data: game, error } = useGame(id);
  const [params, setParams] = useSearchParams();
  const { close } = useGameDoor();
  const { state } = useLocation(); // where "Back" goes, kept while the address changes
  const [position, setPosition] = useState(() => Number.parseInt(params.get("move") ?? "0", 10) || 0);

  // The address follows the board after a pause. Driving the board from the address
  // instead would drop fast key presses, because the router updates at low priority.
  const shown = params.get("move") ?? "0";
  useEffect(() => {
    if (String(position) === shown) return;
    // "replace" keeps the back button useful: it leaves the game instead of undoing a move.
    const timer = setTimeout(() => setParams({ move: String(position) }, { replace: true, state }), 250);
    return () => clearTimeout(timer);
  }, [position, shown, setParams, state]);

  const from = (state as { from?: string } | null)?.from ?? "/games";

  if (error) return <main className="page"><title>{`${error.message} | Chess Hub`}</title><Empty title={error.message} action={<Link className="btn" to="/games">All games</Link>} /></main>;
  if (!game) return <main className="page"><Bones heights={[60, 480]} label="Loading the game" /></main>;

  return (
    <main className="page game-page">
      <title>{`${game.myName} v ${game.oppName} | Chess Hub`}</title>
      <header className="game-head">
        <BackLink to={from} onBack={() => void close()}>Back</BackLink>
        <h1>{game.myName} v {game.oppName}</h1>
        <p>
          <span className="outcome" data-result={game.result ?? "none"}>{outcome(game)}</span>
          {game.openingName && <span>{game.openingName}</span>}
          <span className="quiet">{timeClassNames[game.timeClass]} {timeControl(game)}, {game.rated ? "rated" : "unrated"}, {formatDate(game.playedAt)}</span>
          {game.url && <a href={game.url} target="_blank" rel="noreferrer">See it on {sourceNames[game.source]} <Icon name="out" /></a>}
        </p>
      </header>
      <GameBoard key={game.id} game={game} position={position} onPosition={setPosition}>
        <GameMemory game={game} at={position} onPosition={setPosition} />
      </GameBoard>
    </main>
  );
}
