import { useRef, useState } from "react";
import { Link } from "react-router";
import { Bones, Empty } from "../components/Bits.tsx";
import { GameLink } from "../components/GameLink.tsx";
import { Icon } from "../components/Icon.tsx";
import { PuzzleBoard } from "../components/PuzzleBoard.tsx";
import { formatDate, plural, timeClassNames } from "../format.ts";
import { nextPuzzle, updateTry, useFinder, type Try } from "../puzzleFinder.ts";
import { playMove } from "../sound.ts";

export default function PuzzlesPage() {
  const { tries, at, checked, status } = useFinder();
  const current = tries[at];
  const ready = Math.max(0, tries.length - at - 1);

  return (
    <main className="page">
      <header>
        <h1>Second chances</h1>
        <p className="quiet">Moments from your own games where one move was clearly best, and you played another.</p>
      </header>
      {current ? <Challenge key={at} current={current} />
        : status === "failed" ? <Empty title="We couldn't look through your games">Reload the page to try again. Your browser may be too old to run the chess engine.</Empty>
        : status === "finished" ? <Empty title={at > 0 ? "That's all of them for now" : "Nothing to show yet"} action={<Link className="btn" to="/games">Your games</Link>}>{at > 0 ? "Play some more and new ones will turn up." : "We look at rapid and blitz games for these."}</Empty>
        : <Bones heights={[480]} label="Looking through your games" />}
      <p className="quiet" role="status">
        {status === "looking" && "Looking through your newest rapid and blitz games. "}
        {checked > 0 && `${plural(checked, "game")} checked. `}
        {ready > 0 && `${ready} more ready.`}
      </p>
    </main>
  );
}

function Challenge({ current: { puzzle, game, seen, hinted, done } }: { current: Try }) {
  const [message, setMessage] = useState<{ text: string; count: number } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const [fresh] = useState(!seen);
  const side = puzzle.colour === "white" ? "White" : "Black";

  const finish = (how: "found" | "shown") => {
    updateTry({ seen: true, done: how });
    playMove(puzzle.answer.san);
  };
  const attempt = (tried: { from: string; to: string; san: string }) => {
    const is = (move: { from: string; to: string } | null) => move?.from === tried.from && move.to === tried.to;
    // Which piece a pawn becomes isn't asked: getting it to the right square is the idea.
    if (is(puzzle.answer)) { finish("found"); return true; }
    setMessage((last) => ({ text: is(puzzle.alsoGood) ? `${tried.san} is good too, but there's something even better.` : tried.san === puzzle.played ? `${tried.san} is what you played in the game. There's something better.` : `Not ${tried.san}. Have another look.`, count: (last?.count ?? 0) + 1 }));
    return false;
  };

  return (
    <div className="puzzle">
      <div ref={board}><PuzzleBoard puzzle={puzzle} fresh={fresh} hinted={hinted} solved={done !== null} onTry={attempt} /></div>
      <section className="panel puzzle-side" aria-label="The puzzle">
        <p className="quiet">Against {game.oppName}, {timeClassNames[game.timeClass].toLowerCase()}, {formatDate(game.playedAt)}</p>
        <div className="puzzle-words" role="status">
          {done ? (
            <>
              <h2 data-done={done}>{done === "found" ? <><Icon name="check" /> {puzzle.answer.san}, that's it</> : <>The move was {puzzle.answer.san}</>}</h2>
              <p>In the game you played <strong>{puzzle.played}</strong>.</p>
              {puzzle.line.length > 1 && <p className="quiet">It might have gone on {puzzle.line.slice(1).join(" ")}</p>}
            </>
          ) : (
            <>
              <h2><span className="piece-colour" data-colour={puzzle.colour} /> {side} to play</h2>
              {message ? <p key={message.count} className="puzzle-message">{message.text}</p> : <p>You're {side}. Find the move you missed.</p>}
            </>
          )}
        </div>
        <div className="puzzle-buttons">
          {done
            ? <button type="button" className="btn primary" autoFocus onClick={nextPuzzle}>Next one <Icon name="arrow" /></button>
            : <>
                <button type="button" className="btn" disabled={hinted} onClick={() => updateTry({ seen: true, hinted: true })}>Hint</button>
                <button type="button" className="btn" onClick={() => finish("shown")}>Show the move</button>
              </>}
        </div>
        <GameLink
          id={game.id} door="puzzle-link" move={puzzle.position} className="puzzle-game" onPointerDownCapture={() => updateTry({ seen: true })}
          growFrom={() => board.current?.querySelector<HTMLElement>(".board-square") ?? null}
        >
          <Icon name="games" /> Open the game at this move
        </GameLink>
      </section>
    </div>
  );
}
