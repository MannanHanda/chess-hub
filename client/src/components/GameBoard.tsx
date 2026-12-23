import type { Colour, GameDetail } from "@chess-hub/shared";
import { replay } from "@chess-hub/shared/replay";
import { useEffect, useMemo, useRef, useState } from "react";
import { Chessboard } from "react-chessboard";
import { EnginePanel } from "./EnginePanel.tsx";
import { TimeStrip } from "./TimeStrip.tsx";

type BoardGame = Pick<GameDetail, "moves" | "initialFen" | "myColour" | "myName" | "myRating" | "oppName" | "oppRating" | "baseSeconds">;

interface Props {
  game: BoardGame;
  /** How many moves (counting each side's separately) have been played in the position shown. */
  position: number;
  onPosition(position: number): void;
  /** Whose side is at the bottom. The player's own unless told otherwise. */
  orientation?: Colour;
}

const dark = { backgroundColor: "var(--board-dark)" };
const light = { backgroundColor: "var(--board-light)" };
const lastMove = { boxShadow: "inset 0 0 0 4px var(--carbon)" };

/** A game you can play through. Every board in the app is this one. */
export function GameBoard({ game, position, onPosition, orientation = game.myColour }: Props) {
  const played = useMemo(() => replay(game.moves.map((move) => move.san), game.initialFen), [game]);
  const last = Math.max(0, played.fens.length - 1);
  const at = Math.min(Math.max(0, position), last);
  const [flipped, setFlipped] = useState(false);
  const other: Colour = orientation === "white" ? "black" : "white";
  const bottom = flipped ? other : orientation;
  const top = flipped ? orientation : other;

  // Two presses can arrive before the page redraws, so keys count from here, not from "at".
  const latest = useRef(at);
  useEffect(() => { latest.current = at; }, [at]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, select, textarea")) return;
      const target = { ArrowLeft: latest.current - 1, ArrowRight: latest.current + 1, Home: 0, End: last }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      latest.current = Math.min(Math.max(0, target), last);
      onPosition(latest.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last, onPosition]);

  const fen = played.fens[at];
  const move = played.squares[at - 1];
  if (!fen) return <p>This game starts from a position we can't show.</p>;

  return (
    <div className="game-board">
      <div className="board-column">
        <Player game={game} colour={top} at={at} />
        <div className="board-square">
        <Chessboard
          options={{
            position: fen,
            boardOrientation: bottom,
            allowDragging: false,
            allowDrawingArrows: false,
            animationDurationInMs: 120,
            darkSquareStyle: dark,
            lightSquareStyle: light,
            darkSquareNotationStyle: { color: "var(--board-light)" },
            lightSquareNotationStyle: { color: "var(--board-dark)" },
            squareStyles: move ? { [move.from]: lastMove, [move.to]: lastMove } : {},
          }}
        />
        </div>
        <Player game={game} colour={bottom} at={at} />
        <TimeStrip moves={game.moves.slice(0, last)} myColour={game.myColour} at={at} onPosition={onPosition} />
        <div className="board-buttons">
          <button onClick={() => onPosition(0)} disabled={at === 0}>Start</button>
          <button onClick={() => onPosition(at - 1)} disabled={at === 0}>Back</button>
          <button onClick={() => onPosition(at + 1)} disabled={at === last}>Next</button>
          <button onClick={() => onPosition(last)} disabled={at === last}>End</button>
          <button onClick={() => setFlipped(!flipped)}>Flip</button>
        </div>
      </div>
      <div className="moves-column">
        <MoveList game={game} count={last} at={at} onPosition={onPosition} />
        {played.cutShort && <p className="quiet">This board only knows standard chess, so it stops where the variant's rules differ.</p>}
        <EnginePanel fen={fen} />
      </div>
    </div>
  );
}

function clockText(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = String(seconds % 60).padStart(2, "0");
  // Tenths matter when the clock is nearly out.
  if (ms < 20_000) return `0:${rest}.${Math.floor(ms / 100) % 10}`;
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

function Player({ game, colour, at }: { game: BoardGame; colour: Colour; at: number }) {
  const mine = colour === game.myColour;
  // This side's clock is what it read after their latest move, or the starting time.
  const turn = game.moves.slice(0, at).findLast((move) => (move.ply % 2 === 1) === (colour === "white"));
  const clock = turn ? turn.clockMs : game.baseSeconds === null ? null : game.baseSeconds * 1000;
  return (
    <div className="player">
      <span className="piece-colour" data-colour={colour} />
      <strong>{mine ? game.myName : game.oppName}</strong>
      <span className="quiet">{mine ? game.myRating : game.oppRating}</span>
      {clock !== null && <span className="clock">{clockText(clock)}</span>}
    </div>
  );
}

function MoveList({ game, count, at, onPosition }: { game: BoardGame; count: number; at: number; onPosition(position: number): void }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Scroll the list itself. scrollIntoView would move the whole page on a phone.
    const current = list.current?.querySelector<HTMLElement>("[aria-current]");
    if (list.current && current) {
      list.current.scrollTop = current.offsetTop - list.current.offsetTop - list.current.clientHeight / 2;
    } else if (list.current) list.current.scrollTop = 0;
  }, [at]);

  if (count === 0) return <p>No moves were played.</p>;
  const rows = new Map<number, React.ReactNode[]>();
  game.moves.slice(0, count).forEach((move, index) => {
    const number = Math.ceil(move.ply / 2);
    const cells = rows.get(number) ?? (move.ply % 2 === 0 ? [<span key="gap">…</span>] : []);
    cells.push(
      <button key={move.ply} aria-current={index + 1 === at ? "step" : undefined} onClick={() => onPosition(index + 1)}>{move.san}</button>,
    );
    rows.set(number, cells);
  });
  return (
    <ol className="move-list" ref={list} aria-label="Moves">
      {[...rows].map(([number, cells]) => <li key={number}><span className="quiet">{number}</span>{cells}</li>)}
    </ol>
  );
}
