import { KNOWN_DEPTH, score, SMALL_SAMPLE, writeLine, type GameDetail, type GameMemory as Memory } from "@chess-hub/shared";
import { Link } from "react-router";
import { filterQuery, useGameMemory } from "../api.ts";
import { plural } from "../format.ts";
import { toMove, writtenMove } from "../lines.ts";
import { percent, ResultBar } from "./Score.tsx";

/** What the player's other games say about the position on the board, and where this game left them all behind. */
export function GameMemory({ game, at, onPosition }: { game: GameDetail; at: number; onPosition(position: number): void }) {
  const { data } = useGameMemory(game.id);
  if (!data) return <section className="memory" aria-busy="true" />; // keeps its place, so nothing below jumps
  if (data.steps.length === 0) return null; // a variant, or a game from another starting position
  return (
    <section className="memory" aria-label="Your other games">
      <Here memory={data} game={game} at={at} onPosition={onPosition} />
    </section>
  );
}

function Here({ memory: { steps, newFrom, waiting }, game, at, onPosition }: { memory: Memory; game: GameDetail; at: number; onPosition(position: number): void }) {
  const side = game.myColour === "white" ? "White" : "Black";
  const left = newFrom === null || newFrom === 0 ? null : game.moves[newFrom - 1];
  if (newFrom !== null && at >= newFrom) {
    const since = (steps[at]?.reached.games ?? 1) - 1;
    return (
      <>
        <h2>New ground</h2>
        {newFrom === 0 ? <p>This was your first game as {side}.</p>
          : <p>None of your earlier games as {side} had this position. {toMove(newFrom - 1) === game.myColour ? "You" : game.oppName} left them behind with {writtenMove(left!.san, newFrom)}.</p>}
        {since > 0 && <p className="quiet">You have had it {plural(since, "time")} since.</p>}
        {left && at > newFrom && <button type="button" className="btn small" onClick={() => onPosition(newFrom)}>Go to {writtenMove(left.san, newFrom)}</button>}
      </>
    );
  }
  const step = steps[at];
  if (!step) return <><h2>Your other games</h2><p className="quiet">We compare the first {KNOWN_DEPTH / 2} moves of each game. You had played all of these before.</p></>;
  const share = score(step.reached);
  const next = game.moves[at]?.san;
  const line = writeLine(game.moves.slice(0, at).map((move) => move.san));
  return (
    <>
      <h2>You know this position</h2>
      <p>{plural(step.reached.games, "game")} as {side}{share !== null && <>, scoring <strong>{percent(share)}</strong></>}{step.reached.games < SMALL_SAMPLE && ", small sample"}.</p>
      {step.moves.length > 0 && (
        <ul aria-label={toMove(at) === game.myColour ? "What you play here" : "What they play here"}>
          {step.moves.slice(0, 3).map((move) => (
            <li key={move.san} data-played={move.san === next}><strong>{move.san}</strong><ResultBar {...move} /><span className="quiet num">{plural(move.games, "game")}</span></li>
          ))}
        </ul>
      )}
      {waiting > 0 && <p className="quiet">Still going through your older games, so these counts will grow.</p>}
      <Link className="link" to={`/openings?${filterQuery({ colour: game.myColour, line })}`}>See it in your openings</Link>
    </>
  );
}
