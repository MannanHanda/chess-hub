import { DAY_MS } from "@chess-hub/shared/puzzles";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { Bones, Empty } from "../components/Bits.tsx";
import { GameLink } from "../components/GameLink.tsx";
import { Icon } from "../components/Icon.tsx";
import { PuzzleBoard } from "../components/PuzzleBoard.tsx";
import { TypeMove } from "../components/TypeMove.tsx";
import { formatDate, plural, timeClassNames } from "../format.ts";
import { finishTry, nextPuzzle, updateTry, useFinder, type Try } from "../puzzleFinder.ts";
import { playMove } from "../sound.ts";

export default function PuzzlesPage() {
  const { tries, at, checked, status } = useFinder();
  const current = tries[at];
  const ready = Math.max(0, tries.length - at - 1);

  return (
    <main className="page puzzles-page">
      <header>
        <h1>Second chances</h1>
        <p className="quiet">Moments from your own games where one move was clearly best, and you played another.</p>
      </header>
      {current ? <Challenge key={`${at} ${current.id}`} current={current} />
        : status === "failed" ? <Empty title="We couldn't look through your games">Reload the page to try again. If it keeps happening, your browser may be too old to run the chess engine.</Empty>
        : status === "finished" ? <Empty title="Nothing to try right now" action={<Link className="btn" to="/games">Your games</Link>}>Puzzles you've tried come back after a while, and your next rapid and blitz games will bring new ones.</Empty>
        : <Bones heights={[480]} label="Looking through your games" />}
      <p className="quiet" role="status">
        {status === "looking" && "Looking through your rapid and blitz games, newest first. "}
        {checked > 0 && `${plural(checked, "game")} checked. `}
        {ready > 0 && `${ready} more ready.`}
      </p>
    </main>
  );
}

function comesBack({ dueAt, unsaved }: Try): string {
  if (unsaved) return "We couldn't save that, so it may come back sooner than it should.";
  if (dueAt === undefined) return "";
  if (dueAt === null) return "You know this one now, so it won't come back.";
  const days = Math.max(1, Math.round((dueAt - Date.now()) / DAY_MS));
  return `You'll see it again in ${days < 14 ? plural(days, "day") : plural(Math.round(days / 7), "week")}.`;
}

function Challenge({ current }: { current: Try }) {
  const { id, puzzle, seen, hinted, wrong, done } = current;
  const [message, setMessage] = useState<string | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const [fresh] = useState(!seen);
  const side = puzzle.colour === "white" ? "White" : "Black";

  const finish = (how: "found" | "shown") => {
    void finishTry(current, how);
    playMove(puzzle.answer.san);
  };
  const attempt = (tried: { from: string; to: string; san: string }) => {
    const is = (move: { from: string; to: string } | null) => move?.from === tried.from && move.to === tried.to;
    // Which piece a pawn becomes isn't asked: getting it to the right square is the idea.
    if (is(puzzle.answer)) { finish("found"); return true; }
    const good = is(puzzle.alsoGood);
    // A good move that isn't the best is no slip.
    updateTry(id, { seen: true, wrong: wrong + (good ? 0 : 1) });
    setMessage(good ? `${tried.san} is good too, but there's something even better.` : tried.san === puzzle.played ? `${tried.san} is what you played in the game. There's something better.` : `Not ${tried.san}. Have another look.`);
    return false;
  };

  return (
    <div className="puzzle">
      {/* First in the page, so the keyboard reaches it before the board. The board is drawn first. */}
      <section className="panel puzzle-side" aria-label="The puzzle">
        <p className="quiet puzzle-who">Against {current.oppName}, {timeClassNames[current.timeClass].toLowerCase()}, {formatDate(current.playedAt)}</p>
        <div className="puzzle-words" role="status">
          {done ? (
            <>
              <h2 data-done={done}>{done === "found" ? <><Icon name="check" /> {puzzle.answer.san}, that's it</> : <>The move was {puzzle.answer.san}</>}</h2>
              <p>In the game you played <strong>{puzzle.played}</strong>.</p>
            </>
          ) : (
            <>
              <h2><span className="piece-colour" data-colour={puzzle.colour} /> {side} to play</h2>
              {message ? <p key={`${wrong} ${message}`} className="puzzle-message">{message}</p> : <p>You're {side}. {current.again ? "You've seen this one before. Do you remember it?" : "Find the move you missed."}</p>}
            </>
          )}
        </div>
        <div className="puzzle-buttons">
          {done
            ? <button key="next" type="button" className="btn primary" autoFocus onClick={nextPuzzle}>Next one <Icon name="arrow" /></button>
            : <>
                <button type="button" className="btn" disabled={hinted} onClick={() => updateTry(id, { seen: true, hinted: true })}>Hint</button>
                <button type="button" className="btn" onClick={() => finish("shown")}>Show the move</button>
              </>}
        </div>
        {done && (
          <div className="quiet puzzle-after">
            {puzzle.line.length > 1 && <p>It might have gone on {puzzle.line.slice(1).join(" ")}</p>}
            <p role="status">{comesBack(current)}</p>
          </div>
        )}
        {!done && <TypeMove fen={puzzle.fen} onTry={attempt} />}
        <GameLink
          id={puzzle.gameId} door="puzzle-link" move={puzzle.position} className="puzzle-game" onPointerDownCapture={() => updateTry(id, { seen: true })}
          growFrom={() => board.current?.querySelector<HTMLElement>(".board-square") ?? null}
        >
          <Icon name="games" /> Open the game at this move
        </GameLink>
      </section>
      <div ref={board} className="puzzle-place"><PuzzleBoard puzzle={puzzle} fresh={fresh} hinted={hinted} solved={done !== null} onTry={attempt} /></div>
    </div>
  );
}
