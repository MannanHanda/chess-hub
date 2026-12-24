import { SMALL_SAMPLE, wallYears, type Wall, type WallYear } from "@chess-hub/shared";
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { Link } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { wallBlock } from "../api.ts";
import { useGameDoor } from "../gameDoor.ts";
import { Count } from "./Count.tsx";
import { WallPanel } from "./WallPanel.tsx";
import { formatNumber, plural } from "../format.ts";
import { blocksAround, gameAt, GUTTER, layout, place } from "../wallLayout.ts";

const paints = { w: "--chart-main", l: "--wall-loss", d: "--wall-draw", "-": "--line" } as const;
const REVEAL_MS = 900;
/** The panel waits until the pointer has stayed on one square this long, so sweeping across the wall doesn't make it flicker. */
const REST_MS = 150;

/** The game last looked at, so coming back from it doesn't lose the place. */
let looked: { id: number; held: boolean } | null = null;
/** The wall fills up once. Coming back to Home finds it already full. */
let revealed = false;

/** Every game ever played, one square each. It is one drawing, because 13,000 real elements would crawl. */
export function GameWall({ wall }: { wall: Wall }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [theme, setTheme] = useState(0);
  const [year, setYear] = useState<WallYear | null>(null);
  // The newest game to begin with, so the panel is never empty.
  const [picked, setPicked] = useState(() => { const place = looked === null ? -1 : wall.ids.indexOf(looked.id); return place < 0 ? wall.ids.length - 1 : place; });
  /** A held game stays, however the pointer moves. */
  const [held, setHeld] = useState(looked?.held ?? false);
  /** The square under the pointer, outlined faintly. */
  const [over, setOver] = useState<number | null>(null);
  const rest = useRef(0);
  useEffect(() => { looked = { id: wall.ids[picked]!, held }; }, [wall, picked, held]);
  const queries = useQueryClient();
  const panel = useRef<HTMLElement>(null);
  const door = useGameDoor();
  const years = useMemo(() => wallYears(wall, Intl.DateTimeFormat().resolvedOptions().timeZone), [wall]);
  const count = wall.ids.length;
  const plan = useMemo(() => layout(years, width), [years, width]);
  const { size, columns, bands, height } = plan;
  const outline = ({ left, top }: { left: number; top: number }) => ({ left: left - 2, top: top - 2, width: size + 3, height: size + 3 });
  // With an arrow key held down, the outline keeps up and the panel may fall a frame behind.
  const calm = useDeferredValue(picked);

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

  useEffect(() => () => clearTimeout(rest.current), []);
  /** Back to how the wall started: nothing held, and the newest game in the panel. */
  const letGo = useCallback(() => { clearTimeout(rest.current); setHeld(false); setPicked(count - 1); }, [count]);
  useEffect(() => {
    if (!held) return;
    const onEscape = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") letGo(); };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [held, letGo]);

  const spot = (event: MouseEvent) => {
    const edge = canvas.current!.getBoundingClientRect();
    return gameAt(plan, event.clientX - edge.left, event.clientY - edge.top);
  };
  const pick = (index: number) => { clearTimeout(rest.current); setPicked(index); };
  const hold = (index: number) => { pick(index); setHeld(true); };
  const onMove = (event: PointerEvent) => {
    const index = spot(event);
    if (event.pointerType !== "mouse" || index === over) return;
    setOver(index);
    clearTimeout(rest.current);
    if (index === null) return;
    // Fetched while the pointer is still moving, so the game is here by the time it stops.
    void queries.prefetchQuery(wallBlock(blocksAround(plan, index)[0]!.map((one) => wall.ids[one]!)));
    if (!held) rest.current = window.setTimeout(() => pick(index), REST_MS);
  };
  const open = (index: number) => { hold(index); void door.open(wall.ids[index]!, "/", panel.current!.querySelector<HTMLElement>(".board-square")); };
  const onKeyDown = (event: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key];
    if (move) {
      event.preventDefault();
      hold(Math.max(0, Math.min(count - 1, picked + move)));
    } else if (event.key === "Enter") open(picked);
  };

  const shown = year ?? tallyOf(years);
  const unknown = shown.games - shown.wins - shown.draws - shown.losses;
  return (
    <section className="panel wall" aria-label="Every game you've played">
      <div className="panel-head">
        <div>
          <h2><Count to={count} name="wall" /> {count === 1 ? "game" : "games"}, one square each</h2>
          <p className="quiet">{year ? `${formatNumber(year.games)} of them in ${year.year}. Press the year again to see them all.` : "Rest on a square to see how that game ended, and press to hold it. Press a year to light it up."}{year && year.games >= SMALL_SAMPLE && <> <Link className="link" to={`/year/${year.year}`}>Look back on {year.year}</Link></>}</p>
        </div>
        <ul className="wall-key">
          <li data-result="win">{formatNumber(shown.wins)} won</li>
          <li data-result="draw">{formatNumber(shown.draws)} drawn</li>
          <li data-result="loss">{formatNumber(shown.losses)} lost</li>
          {unknown > 0 && <li data-result="none">{formatNumber(unknown)} with no result</li>}
        </ul>
      </div>
      <div className="wall-body">
        <div ref={box} className="wall-box" style={{ minHeight: height }}>
          <div className="wall-years" role="group" aria-label="Light up one year">
            {bands.map((band) => <button key={band.year} type="button" style={{ top: band.top }} aria-pressed={year?.year === band.year} title={plural(band.games, "game")} onClick={() => setYear(year?.year === band.year ? null : band)}>{band.year}</button>)}
          </div>
          <div
            className="wall-squares" style={{ marginLeft: GUTTER }} tabIndex={0} role="application" onKeyDown={onKeyDown}
            aria-label={`${plural(count, "game")}, oldest first. Use the arrow keys to move and Enter to open a game.`}
          >
            <canvas
              ref={canvas} style={{ width: columns * size, height }} aria-hidden="true"
              onPointerMove={onMove}
              onPointerLeave={() => { clearTimeout(rest.current); setOver(null); }}
              // The second click of a double click may land a square away, so it opens the game the first one held.
              onClick={(event) => { const index = spot(event); if (event.detail === 2) open(picked); else if (index !== null) hold(index); else if (held) letGo(); }}
            />
            {over !== null && <span className="wall-over" style={outline(place(plan, Math.min(over, count - 1)))} />}
            <span className="wall-mark" data-held={held} style={outline(place(plan, Math.min(picked, count - 1)))} />
          </div>
        </div>
        <WallPanel ref={panel} wall={wall} plan={plan} index={Math.min(calm, count - 1)} held={held} onPick={hold} onLetGo={letGo} />
      </div>
    </section>
  );
}

const tallyOf = (years: WallYear[]) => ({
  games: years.reduce((sum, year) => sum + year.games, 0),
  wins: years.reduce((sum, year) => sum + year.wins, 0), draws: years.reduce((sum, year) => sum + year.draws, 0), losses: years.reduce((sum, year) => sum + year.losses, 0),
});
