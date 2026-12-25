import { colourSchema, KNOWN_DEPTH, lineSchema, score, SMALL_SAMPLE, writeLine, type Colour, type GameFilter, type PositionReport, type ShownChoice } from "@chess-hub/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { positionQuery, useAccounts, useChoices, usePosition } from "../api.ts";
import { Bones, Empty, Segments } from "../components/Bits.tsx";
import { BoardView } from "../components/BoardView.tsx";
import { ChoiceCard } from "../components/ChoiceCard.tsx";
import { FilterBar } from "../components/FilterBar.tsx";
import { GameRow } from "../components/GameRow.tsx";
import { Icon, type IconName } from "../components/Icon.tsx";
import { ResultBar, Score } from "../components/Score.tsx";
import { TypeMove } from "../components/TypeMove.tsx";
import { formatNumber, plural } from "../format.ts";
import { nextMove, playLine, toMove, writtenLine } from "../lines.ts";
import { playMove } from "../sound.ts";
import { useGameFilter } from "../useGameFilter.ts";
import { usePicking } from "../usePicking.ts";

/** Rows shown before "Show all". */
const FEW_MOVES = 8;
const FEW_CHOICES = 4;

export default function OpeningsPage() {
  const { filter, change } = useGameFilter();
  const [params, setParams] = useSearchParams();
  const accounts = useAccounts();
  const colour = colourSchema.safeParse(params.get("colour")).data ?? "white";
  const text = params.get("line") ?? "";
  // The line lives in the address, so a position can be bookmarked, and "back" from a game returns to it.
  const { chess, legal: line, lastMove } = useMemo(() => playLine(lineSchema.safeParse(text).data ?? []), [text]);
  const { data, error, isPlaceholderData } = usePosition(line, { ...filter, colour });

  // Two presses can arrive before the page redraws, so moves are added to this and not to "line".
  const latest = useRef(line);
  const [furthest, setFurthest] = useState(line);
  useEffect(() => { latest.current = line; }, [line]);
  const goTo = useCallback((next: string[], as?: Colour) => {
    const [before, longer] = [latest.current, next.length > latest.current.length];
    if (writeLine(before) !== writeLine(next)) playMove(longer ? next.at(-1)! : "");
    latest.current = next;
    // Going back keeps the way forward. Anything new replaces it.
    setFurthest((far) => (next.every((san, index) => far[index] === san) && far.length >= next.length ? far : next));
    setParams((current) => {
      const changed = new URLSearchParams(current);
      if (next.length > 0) changed.set("line", writeLine(next)); else changed.delete("line");
      if (as) changed.set("colour", as);
      return changed;
    }, { replace: true });
  }, [setParams]);

  const usual = isPlaceholderData ? undefined : data?.moves[0]?.san;
  const forward = nextMove(line, furthest, usual);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("input:not([type='checkbox']), select, textarea, dialog")) return;
      const now = latest.current;
      const onward = nextMove(now, furthest, now.length === line.length ? usual : undefined);
      const next = { ArrowLeft: now.slice(0, -1), ArrowRight: onward ? [...now, onward] : now, Home: [], End: furthest }[event.key];
      if (!next) return;
      event.preventDefault();
      goTo(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [furthest, goTo, line.length, usual]);

  const mover = toMove(line.length);
  const picking = usePicking(chess, mover[0] as "w" | "b", (move) => goTo([...line, move.san]));
  const fen = chess.fen();
  const [pointed, setPointed] = useState<string | null>(null);
  const pointer = useMemo(() => {
    const move = pointed === null ? undefined : playLine([...line, pointed]);
    return move && move.legal.length > line.length ? move.lastMove : undefined;
  }, [line, pointed]);
  useEffect(() => setPointed(null), [fen]);

  const top = useRef<HTMLDivElement>(null);
  const open = (choice: ShownChoice) => { goTo(choice.line, choice.colour); top.current?.scrollIntoView({ block: "start" }); };

  if (accounts.data?.length === 0) {
    return <main className="page"><Empty title="No games yet" action={<Link className="btn primary" to="/">Link an account</Link>}>Link Chess.com or Lichess, and every opening you've played appears here on a board.</Empty></main>;
  }
  return (
    <main className="page">
      <header className="page-head">
        <div><h1>Your openings</h1><p>Play a move to see where your own games went from there.</p></div>
        <Segments<Colour> label="Your colour" value={colour} onChange={(value) => change({ colour: value })} options={[["white", "As White"], ["black", "As Black"]]} />
      </header>
      <FilterBar colours={false} />
      {error && <p className="notice bad" role="alert">{error.message}</p>}
      {data && data.waiting > 0 && <p className="notice" role="status">Going through your older games: {formatNumber(data.waiting)} to go. The counts below grow until that's done.</p>}
      <div className="explorer" ref={top}>
        <div className="board-column">
          <BoardView
            id="openings" labels drawing fen={fen} orientation={colour} lastMove={lastMove} mover={mover} marks={picking.marks} pointer={pointer}
            onMove={picking.attempt} onPress={picking.press} onTap={picking.tap}
          />
          <div className="board-buttons">
            <Control name="start" label="Back to the start" onClick={() => goTo([])} disabled={line.length === 0} />
            <Control name="back" label="Take back a move" onClick={() => goTo(line.slice(0, -1))} disabled={line.length === 0} />
            <Control name="next" label={forward ? `Play ${forward}` : "Next move"} onClick={() => forward && goTo([...line, forward])} disabled={!forward} />
          </div>
          <Trail line={line} onPick={(count) => goTo(line.slice(0, count))} />
        </div>
        <div className="panel explorer-side">
          {!data && !error && <Bones heights={[28, 44, 44, 44, 44]} label="Looking through your games" />}
          {data && <Report data={data} stale={isPlaceholderData} line={line} yours={mover === colour} filter={{ ...filter, colour }} onPlay={(san) => goTo([...line, san])} onPoint={setPointed} />}
          <TypeMove fen={fen} onTry={(move) => goTo([...line, move.san])} />
        </div>
      </div>
      {data && line.length > 0 && data.recent.length > 0 && (
        <section className="stat-section" data-stale={isPlaceholderData}>
          <div className="section-head"><h2>Latest games with this position</h2></div>
          <ul className="game-list panel flush">{data.recent.map(({ game, ply }) => <GameRow key={game.id} game={game} move={ply} />)}</ul>
        </section>
      )}
      <ChoiceList filter={filter} onOpen={open} />
    </main>
  );
}

function Control({ name, label, ...rest }: { name: IconName; label: string; onClick(): void; disabled: boolean }) {
  return <button type="button" className="btn icon-only" aria-label={label} title={label} {...rest}><Icon name={name} /></button>;
}

/** The moves so far. Each one goes back to that point. */
function Trail({ line, onPick }: { line: string[]; onPick(count: number): void }) {
  if (line.length === 0) return <p className="trail quiet">Drag a piece, or press one and then where it goes.</p>;
  return (
    <ol className="trail" aria-label="Moves so far">
      {line.map((san, index) => (
        <li key={index}>{index % 2 === 0 && <span className="quiet">{index / 2 + 1}</span>}<button type="button" aria-current={index === line.length - 1 ? "step" : undefined} onClick={() => onPick(index + 1)}>{san}</button></li>
      ))}
    </ol>
  );
}

interface ReportProps { data: PositionReport; stale: boolean; line: string[]; yours: boolean; filter: GameFilter & { colour: Colour }; onPlay(san: string): void; onPoint(san: string | null): void }
function Report({ data: { opening, reached, moves, ended }, stale, line, yours, filter, onPlay, onPoint }: ReportProps) {
  const queries = useQueryClient();
  const [all, setAll] = useState(false);
  const shown = all ? moves : moves.slice(0, FEW_MOVES);
  return (
    <div className="report" data-stale={stale} onPointerLeave={() => onPoint(null)}>
      <div>
        <h2>{line.length === 0 ? "The first move" : (opening?.name ?? "No named opening yet")}</h2>
        <p>{reached.games > 0 ? <>You score <Score value={score(reached)} games={reached.games} /></> : "None of your games reached this position."}</p>
      </div>
      {line.length > KNOWN_DEPTH && <p className="quiet">We remember the first {KNOWN_DEPTH / 2} moves of each game, so there is nothing to compare this far in.</p>}
      {reached.games === 0 && line.length <= KNOWN_DEPTH && <p className="quiet">Take a move back, try another one, or widen the filters.</p>}
      {moves.length > 0 && (
        <>
          <p className="report-key"><strong>{yours ? "What you played" : "What they played"}</strong><span className="quiet"><i data-part="win" />you won <i data-part="draw" />drew <i data-part="loss" />lost</span></p>
          <ul className="replies">
            {shown.map((move) => (
              <li key={move.san}>
                <button
                  type="button" title={`${formatNumber(move.wins)} won, ${formatNumber(move.draws)} drew, ${formatNumber(move.losses)} lost`} onClick={() => onPlay(move.san)} onFocus={() => onPoint(move.san)} onBlur={() => onPoint(null)}
                  onPointerEnter={() => { onPoint(move.san); void queries.prefetchQuery(positionQuery([...line, move.san], filter)); }}
                >
                  <strong>{move.san}</strong>
                  <span className="reply-bar" data-few={move.games < SMALL_SAMPLE}><ResultBar wins={move.wins} draws={move.draws} losses={move.losses} /></span>
                  <span className="reply-score"><Score value={score(move)} games={move.games} /></span>
                  {move.opening && move.opening !== opening?.name && <span className="reply-name quiet">{move.opening}</span>}
                </button>
              </li>
            ))}
          </ul>
          {moves.length > FEW_MOVES && <button type="button" className="btn small bare" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${moves.length} moves`}</button>}
        </>
      )}
      {ended > 0 && <p className="quiet">{plural(ended, "game")} ended right here.</p>}
    </div>
  );
}

/** Positions where the player has properly tried two moves. */
function ChoiceList({ filter, onOpen }: { filter: GameFilter; onOpen(choice: ShownChoice): void }) {
  const { data, isPlaceholderData } = useChoices(filter);
  const [all, setAll] = useState(false);
  if (!data) return <Bones heights={[120]} label="Comparing your moves" />;
  if (data.places === 0) return null; // too few games to compare anything
  const clear = data.list.filter((choice) => choice.standsOut).length;
  return (
    <section className="stat-section" data-stale={isPlaceholderData}>
      <div className="section-head">
        <div>
          <h2>Two moves, one position</h2>
          <p className="quiet">
            {`In ${plural(data.places, "position")} you have played two or more moves at least 20 times each. `}
            {clear > 0
              ? `${clear === 1 ? "One gap is" : `${clear} gaps are`} bigger than luck usually explains. Treat the others as ideas to test.`
              : "None of the gaps is big enough to rule out luck, so treat these as ideas to test, not answers."}
          </p>
        </div>
      </div>
      <div className="choices">
        {(all ? data.list : data.list.slice(0, FEW_CHOICES)).map((choice) => <ChoiceCard key={`${choice.colour} ${writtenLine(choice.line)}`} choice={choice} onOpen={() => onOpen(choice)} />)}
      </div>
      {data.list.length > FEW_CHOICES && <button type="button" className="btn small more" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${data.list.length - FEW_CHOICES} more`}</button>}
    </section>
  );
}
