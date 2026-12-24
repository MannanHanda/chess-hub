import { SMALL_SAMPLE, wallYears, type Wall, type WallYear } from "@chess-hub/shared";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Link } from "react-router";
import { useGame } from "../api.ts";
import { useGameDoor } from "../gameDoor.ts";
import { Count } from "./Count.tsx";
import { GameLink } from "./GameLink.tsx";
import { formatDate, formatNumber, outcome, plural, resultWords, sourceNames, timeClassNames } from "../format.ts";

const words: Record<string, string> = { w: resultWords.win, d: resultWords.draw, l: resultWords.loss, "-": "No result" };
const paints = { w: "--chart-main", l: "--wall-loss", d: "--wall-draw", "-": "--line" } as const;
const REVEAL_MS = 900;

/** Room at the left for the year's name. */
const GUTTER = 48;
const BETWEEN_YEARS = 10;
/** A quiet year still needs room for its name. */
const SHORTEST = 20;
const TALLEST = 520;

interface Band extends WallYear { top: number; height: number }

/** Each year starts its own band. Squares are as big as they can be while the whole wall still fits on a screen. */
function layout(years: WallYear[], width: number) {
  for (let size = 24; ; size--) {
    const columns = Math.max(1, Math.floor((width - GUTTER) / size));
    let top = 0;
    const bands = years.map((year): Band => {
      const height = Math.max(SHORTEST, Math.ceil(year.games / columns) * size);
      const band = { ...year, top, height };
      top += height + BETWEEN_YEARS;
      return band;
    });
    const height = Math.max(0, top - BETWEEN_YEARS);
    if (height <= TALLEST || size === 3) return { size, columns, bands, height };
  }
}
type Layout = ReturnType<typeof layout>;

/** Where a game's square is, from the top left of the squares. */
function place({ size, columns, bands }: Layout, index: number) {
  const band = bands.find((one) => index < one.to)!;
  const nth = index - band.from;
  return { left: (nth % columns) * size, top: band.top + Math.floor(nth / columns) * size };
}
/** The other way round: which game is at this point? */
function gameAt({ size, columns, bands }: Layout, x: number, y: number): number | null {
  const column = Math.floor(x / size);
  const band = bands.find((one) => y >= one.top && y < one.top + one.height);
  if (!band || column < 0 || column >= columns) return null;
  const index = band.from + Math.floor((y - band.top) / size) * columns + column;
  return index < band.to ? index : null;
}

/** The wall fills up once. Coming back to Home finds it already full. */
let revealed = false;

/** Every game ever played, one square each. It is one drawing, because 13,000 real elements would crawl. */
export function GameWall({ wall }: { wall: Wall }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [theme, setTheme] = useState(0);
  const [year, setYear] = useState<WallYear | null>(null);
  const [picked, setPicked] = useState<{ index: number; pinned: boolean } | null>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const door = useGameDoor();
  const years = useMemo(() => wallYears(wall, Intl.DateTimeFormat().resolvedOptions().timeZone), [wall]);
  const count = wall.ids.length;
  const plan = useMemo(() => layout(years, width), [years, width]);
  const { size, columns, bands, height } = plan;

  // Measured before the first paint, so the page has its full height at once and going back lands in the right place.
  useLayoutEffect(() => setWidth(box.current!.clientWidth), []);
  useEffect(() => {
    const watcher = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    watcher.observe(box.current!);
    const repaint = () => setTheme((times) => times + 1);
    const themes = new MutationObserver(repaint);
    themes.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    const system = matchMedia("(prefers-color-scheme: dark)");
    system.addEventListener("change", repaint);
    return () => { watcher.disconnect(); themes.disconnect(); system.removeEventListener("change", repaint); };
  }, []);

  useEffect(() => {
    const element = canvas.current!;
    const pen = element.getContext("2d");
    if (!pen || width === 0) return;
    const sharp = window.devicePixelRatio || 1;
    element.width = columns * size * sharp;
    element.height = height * sharp;
    pen.scale(sharp, sharp);
    // A canvas can't read our colour names, so ask the page what each one is right now.
    const colours = Object.fromEntries(Object.entries(paints).map(([letter, name]) => {
      element.style.color = `var(${name})`;
      return [letter, getComputedStyle(element).color];
    }));
    element.style.color = "";
    const gap = size > 9 ? 2 : 1;

    const draw = (shown: number) => {
      pen.clearRect(0, 0, columns * size, height);
      for (const [letter, colour] of Object.entries(colours)) {
        pen.fillStyle = colour!;
        for (const lit of [true, false]) {
          pen.globalAlpha = lit ? 1 : 0.16;
          for (const band of bands) {
            if (lit !== (!year || year.year === band.year)) continue;
            for (let index = band.from; index < Math.min(band.to, shown); index++) {
              if (wall.results[index] !== letter) continue;
              const nth = index - band.from;
              pen.fillRect((nth % columns) * size, band.top + Math.floor(nth / columns) * size, size - gap, size - gap);
            }
          }
        }
      }
    };
    if (revealed || matchMedia("(prefers-reduced-motion: reduce)").matches) { revealed = true; draw(count); return; }

    // The first time it is seen, the wall fills up in the order the games were played.
    let frame = 0;
    let started = 0;
    const step = (time: number) => {
      started ||= time;
      const part = Math.min(1, (time - started) / REVEAL_MS);
      draw(Math.ceil(count * part));
      if (part < 1) frame = requestAnimationFrame(step);
      else revealed = true;
    };
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry!.isIntersecting) return;
      seen.disconnect();
      frame = requestAnimationFrame(step);
    }, { threshold: 0.15 });
    seen.observe(element);
    return () => { seen.disconnect(); cancelAnimationFrame(frame); };
  }, [wall, count, width, columns, size, bands, height, theme, year]);

  const at = (event: PointerEvent) => {
    const edge = canvas.current!.getBoundingClientRect();
    return gameAt(plan, event.clientX - edge.left, event.clientY - edge.top);
  };
  const open = (index: number) => void door.open(wall.ids[index]!, "/", mark.current);
  const onKeyDown = (event: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key];
    if (move) {
      event.preventDefault();
      const next = picked ? picked.index + move : count - 1;
      setPicked({ index: Math.max(0, Math.min(count - 1, next)), pinned: true });
    } else if (event.key === "Enter" && picked && event.target === event.currentTarget) open(picked.index);
    else if (event.key === "Escape") setPicked(null);
  };

  const shown = year ?? tallyOf(years);
  const unknown = shown.games - shown.wins - shown.draws - shown.losses;
  return (
    <section className="panel wall" aria-label="Every game you've played">
      <div className="panel-head">
        <div>
          <h2><Count to={count} name="wall" /> {count === 1 ? "game" : "games"}, one square each</h2>
          <p className="quiet">{year ? `${formatNumber(year.games)} of them in ${year.year}. Press the year again to see them all.` : "Press a square to open that game, or a year to light it up."}{year && year.games >= SMALL_SAMPLE && <> <Link className="link" to={`/year/${year.year}`}>Look back on {year.year}</Link></>}</p>
        </div>
        <ul className="wall-key">
          <li data-result="win">{formatNumber(shown.wins)} won</li>
          <li data-result="draw">{formatNumber(shown.draws)} drawn</li>
          <li data-result="loss">{formatNumber(shown.losses)} lost</li>
          {unknown > 0 && <li data-result="none">{formatNumber(unknown)} with no result</li>}
        </ul>
      </div>
      <div ref={box} className="wall-box" style={{ minHeight: height }}>
      <div className="wall-years" role="group" aria-label="Light up one year">
        {bands.map((band) => <button key={band.year} type="button" style={{ top: band.top }} aria-pressed={year?.year === band.year} title={plural(band.games, "game")} onClick={() => setYear(year?.year === band.year ? null : band)}>{band.year}</button>)}
      </div>
      <div
        className="wall-squares" style={{ marginLeft: GUTTER }} tabIndex={0} role="application" aria-label={`${plural(count, "game")}, oldest first. Use the arrow keys to move and Enter to open a game.`}
        onKeyDown={onKeyDown} onPointerLeave={(event) => { if (event.pointerType === "mouse") setPicked(null); }}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPicked(null); }}
      >
        <canvas
          ref={canvas} style={{ width: columns * size, height }} aria-hidden="true"
          onPointerMove={(event) => { if (event.pointerType !== "mouse") return; const index = at(event); if (index !== picked?.index) setPicked(index === null ? null : { index, pinned: false }); }}
          // A mouse has already seen the game by pointing, so a click opens it. A finger sees it first.
          onPointerUp={(event) => { const index = at(event); if (index === null) return; if (event.pointerType === "mouse") { if (event.button === 0) open(index); } else setPicked({ index, pinned: true }); }}
        />
        {picked && picked.index < count && (() => {
          const { left, top } = place(plan, picked.index);
          const result = wall.results[picked.index]!;
          return (
            <>
              <span ref={mark} className="wall-mark" style={{ left: left - 2, top: top - 2, width: size + 3, height: size + 3 }} />
              <div className="wall-tip" data-pinned={picked.pinned} data-below={top < 110} aria-live="polite" style={{ left: Math.max(0, Math.min(width - GUTTER - 240, left - 120)), top: top < 110 ? top + size + 8 : top - 8 }}>
                <Tip key={wall.ids[picked.index]} id={wall.ids[picked.index]!} result={result} at={wall.at[picked.index]! * 1000} pinned={picked.pinned} />
              </div>
            </>
          );
        })()}
      </div>
      </div>
    </section>
  );
}

const tallyOf = (years: WallYear[]) => ({
  games: years.reduce((sum, year) => sum + year.games, 0),
  wins: years.reduce((sum, year) => sum + year.wins, 0), draws: years.reduce((sum, year) => sum + year.draws, 0), losses: years.reduce((sum, year) => sum + year.losses, 0),
});

/** The date and result are known at once. The rest is fetched only if the pointer rests here. */
function Tip({ id, result, at, pinned }: { id: number; result: string; at: number; pinned: boolean }) {
  const [resting, setResting] = useState(false);
  useEffect(() => { const wait = setTimeout(() => setResting(true), 140); return () => clearTimeout(wait); }, []);
  return (
    <>
      <span className="quiet">{formatDate(at)}</span>
      {resting ? <TipGame id={id} fallback={words[result]!} /> : <strong>{words[result]}</strong>}
      {pinned && <GameLink id={id} door="wall" className="link">Open this game</GameLink>}
    </>
  );
}
function TipGame({ id, fallback }: { id: number; fallback: string }) {
  const { data: game } = useGame(String(id));
  if (!game) return <strong>{fallback}</strong>;
  return <><strong>{outcome(game)}</strong><span>against {game.oppName}{game.oppRating !== null && ` (${game.oppRating})`}</span><span className="quiet">{timeClassNames[game.timeClass]} on {sourceNames[game.source]}</span></>;
}
