import { DAY_MS, reviewSteps } from "@chess-hub/shared/puzzles";
import { useQuery } from "@tanstack/react-query";
import type { Move } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { gameQuery } from "../api.ts";
import { ArrowTip } from "../components/ArrowTip.tsx";
import { Bones, Empty } from "../components/Bits.tsx";
import { EvalBar } from "../components/EvalBar.tsx";
import { GameLink } from "../components/GameLink.tsx";
import { Icon } from "../components/Icon.tsx";
import { PuzzleBoard, type Verdict } from "../components/PuzzleBoard.tsx";
import { SoundSwitch } from "../components/SoundSwitch.tsx";
import { TypeMove } from "../components/TypeMove.tsx";
import { formatDate, plural, timeClassNames } from "../format.ts";
import { finishTry, nextPuzzle, updateTry, useFinder, type Try } from "../puzzleFinder.ts";
import { playMove } from "../sound.ts";
import { useEngine } from "../useEngine.ts";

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

/** Steps through a finished puzzle, counted from the puzzle itself: 1 is after the answer, -1 is a move before the puzzle. */
function useReview({ puzzle, done }: Try) {
  const over = done !== null;
  const { data: game } = useQuery({ ...gameQuery(String(puzzle.gameId)), enabled: over });
  const { steps, puzzleAt } = useMemo(() => reviewSteps(puzzle, game), [puzzle, game]);
  const [first, last] = [-puzzleAt, steps.length - 1 - puzzleAt];
  const [offset, setOffset] = useState(1);
  // Two presses can arrive before the page redraws, so moves count from here.
  const latest = useRef(offset);
  const go = (wanted: number) => {
    const to = Math.min(Math.max(first, wanted), last);
    if (to === latest.current) return;
    playMove(to > latest.current ? steps[to + puzzleAt]!.san : "");
    latest.current = to;
    setOffset(to);
  };
  useEffect(() => {
    if (!over) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, select, textarea")) return;
      const to = { ArrowLeft: latest.current - 1, ArrowRight: latest.current + 1, Home: first, End: last }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      go(to);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return { offset, go, step: steps[offset + puzzleAt]!, canGoBack: offset > first, canGoOn: offset < last };
}

function Challenge({ current }: { current: Try }) {
  const { id, puzzle, seen, hinted, wrong, done } = current;
  const [message, setMessage] = useState<string | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const [fresh] = useState(!seen);
  const side = puzzle.colour === "white" ? "White" : "Black";

  const review = useReview(current);
  // Only once it is over. A bar beside an unsolved puzzle would give away that there is something to find, and where it went.
  const { balance, failed } = useEngine(done ? review.step.fen : puzzle.fen, done !== null);

  const [verdict, setVerdict] = useState<Verdict | null>(null);
  useEffect(() => {
    if (!verdict) return;
    const timer = setTimeout(() => setVerdict(null), verdict.kind === "right" ? 1400 : 750);
    return () => clearTimeout(timer);
  }, [verdict]);

  const attempt = (tried: Move) => {
    const is = (move: { from: string; to: string } | null) => move?.from === tried.from && move.to === tried.to;
    // Which piece a pawn becomes isn't asked: getting it to the right square is the idea.
    const good = is(puzzle.alsoGood);
    const kind = is(puzzle.answer) ? "right" : good ? "close" : "wrong";
    setVerdict({ kind, move: tried });
    playMove(tried.san, kind);
    if (kind === "right") { void finishTry(current, "found"); return; }
    // A good move that isn't the best is no slip.
    updateTry(id, { seen: true, wrong: wrong + (good ? 0 : 1) });
    setMessage(good ? `${tried.san} is good too, but there's something even better.` : tried.san === puzzle.played ? `${tried.san} is what you played in the game. There's something better.` : `Not ${tried.san}. Have another look.`);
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
            ? <><button key="next" type="button" className="btn primary" autoFocus onClick={nextPuzzle}>Next one <Icon name="arrow" /></button>
                <button type="button" className="btn icon-only" aria-label="Previous move" title="Previous move (left arrow)" disabled={!review.canGoBack} onClick={() => review.go(review.offset - 1)}><Icon name="back" /></button>
                <button type="button" className="btn icon-only" aria-label="Next move" title="Next move (right arrow)" disabled={!review.canGoOn} onClick={() => review.go(review.offset + 1)}><Icon name="next" /></button>
              </>
            : <>
                <button type="button" className="btn" disabled={hinted} onClick={() => updateTry(id, { seen: true, hinted: true })}>Hint</button>
                <button type="button" className="btn" onClick={() => { setVerdict(null); void finishTry(current, "shown"); playMove(puzzle.answer.san); }}>Show the move</button>
              </>}
        </div>
        {done && (
          <div className="quiet puzzle-after">
            <p>{review.offset < 0 ? "Earlier in the game" : "How it might have gone"}</p>
            <div className="puzzle-line" role="group" aria-label="Moves">
              {["Puzzle", ...puzzle.line].map((name, offset) => (
                <button key={offset} type="button" aria-current={offset === review.offset ? "step" : undefined} onClick={() => review.go(offset)}>{name}</button>
              ))}
            </div>
            <p role="status">{comesBack(current)}</p>
          </div>
        )}
        {!done && <TypeMove fen={puzzle.fen} onTry={attempt} />}
        <GameLink
          id={puzzle.gameId} door="puzzle-link" move={puzzle.position + Math.min(0, review.offset)} className="puzzle-game" onPointerDownCapture={() => updateTry(id, { seen: true })}
          growFrom={() => board.current?.querySelector<HTMLElement>(".board-square") ?? null}
        >
          <Icon name="games" /> Open the game at this move
        </GameLink>
        <SoundSwitch />
      </section>
      <div ref={board} className="puzzle-place">
        <div className="board-and-bar">
          <EvalBar balance={done && !failed ? balance : null} orientation={puzzle.colour} />
          <PuzzleBoard puzzle={puzzle} fresh={fresh} hinted={hinted} review={done ? review.step : null} verdict={verdict} onTry={attempt} onAgain={() => setVerdict(null)} />
        </div>
        <ArrowTip />
      </div>
    </div>
  );
}
