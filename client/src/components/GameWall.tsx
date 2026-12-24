import { SMALL_SAMPLE, wallYears, type Wall, type WallYear } from "@chess-hub/shared";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Link } from "react-router";
import { useWallGames } from "../api.ts";
import { useGameDoor } from "../gameDoor.ts";
import { Count } from "./Count.tsx";
import { WallCard } from "./WallCard.tsx";
import { formatNumber, plural } from "../format.ts";
import { gameAt, GUTTER, layout, lensAround, lensGame, place, TILE, type Layout, type Lens } from "../wallLayout.ts";

const paints = { w: "--chart-main", l: "--wall-loss", d: "--wall-draw", "-": "--line" } as const;
const REVEAL_MS = 900;
/** How long the pointer rests before the squares around it open up, and how far it may drift meanwhile. */
const REST_MS = 160;
const DRIFT = 3;
/** Room a card needs above the squares. On a phone its words wrap, so it is taller. */
const cardHeight = (width: number) => (width < 480 ? 290 : 200);
const CARD_WIDTH = 352;
/** Without the lens, games are fetched this many at a time. */
const BATCH = 50;

/** The wall fills up once. Coming back to Home finds it already full. */
let revealed = false;

/** Every game ever played, one square each. It is one drawing, because 13,000 real elements would crawl. */
export function GameWall({ wall }: { wall: Wall }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [theme, setTheme] = useState(0);
  const [year, setYear] = useState<WallYear | null>(null);
  const [picked, setPicked] = useState<{ index: number; pinned: boolean; below: boolean } | null>(null);
  const [lens, setLens] = useState<Lens | null>(null);
  const rest = useRef({ timer: 0, x: 0, y: 0 });
  const mark = useRef<HTMLSpanElement>(null);
  const door = useGameDoor();
  const years = useMemo(() => wallYears(wall, Intl.DateTimeFormat().resolvedOptions().timeZone), [wall]);
  const count = wall.ids.length;
  const plan = useMemo(() => layout(years, width), [years, width]);
  const { size, columns, bands, height } = plan;
  const canZoom = size < TILE - 8;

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

  useEffect(() => { const resting = rest.current; return () => clearTimeout(resting.timer); }, []);

  const spot = (event: PointerEvent) => {
    const edge = canvas.current!.getBoundingClientRect();
    return { x: event.clientX - edge.left, y: event.clientY - edge.top };
  };
  const pick = (index: number, pinned: boolean) => setPicked((now) => {
    if (now?.index === index && now.pinned === pinned) return now;
    // The card goes above, unless the top of the screen is too near.
    return { index, pinned, below: canvas.current!.getBoundingClientRect().top + place(plan, index).top < cardHeight(width) + 2 * TILE };
  });
  const clear = () => { clearTimeout(rest.current.timer); setPicked(null); setLens(null); };
  const zoom = (index: number, x: number, y: number) => {
    if (canZoom) setLens(lensAround(plan, index, x, y, { from: -GUTTER, to: width - GUTTER }));
  };
  const onWallMove = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    const { x, y } = spot(event);
    const index = gameAt(plan, x, y);
    if (index === null) { clear(); return; }
    pick(index, false);
    const resting = rest.current;
    if (resting.timer && Math.hypot(x - resting.x, y - resting.y) < DRIFT) return;
    clearTimeout(resting.timer);
    Object.assign(resting, { x, y, timer: window.setTimeout(() => { resting.timer = 0; zoom(index, x, y); }, REST_MS) });
  };
  const inLens = (event: PointerEvent) => {
    const edge = event.currentTarget.getBoundingClientRect();
    return lens && lensGame(lens, Math.min(lens.across - 1, Math.max(0, Math.floor((event.clientX - edge.left) / TILE))), Math.min(lens.deep - 1, Math.max(0, Math.floor((event.clientY - edge.top) / TILE))));
  };
  // A mouse has already seen the game by pointing, so a click opens it. A finger sees it first.
  const press = (event: PointerEvent, index: number | null) => {
    if (index === null) return;
    if (event.pointerType !== "mouse") pick(index, true);
    else if (event.button === 0) open(index);
  };
  const open = (index: number) => void door.open(wall.ids[index]!, "/", mark.current);
  const batch = picked && (picked.pinned || !canZoom) ? Math.floor(picked.index / BATCH) : null;
  const onKeyDown = (event: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key];
    if (move) {
      event.preventDefault();
      const next = picked ? picked.index + move : count - 1;
      setLens(null);
      pick(Math.max(0, Math.min(count - 1, next)), true);
    } else if (event.key === "Enter" && picked && event.target === event.currentTarget) open(picked.index);
    else if (event.key === "Escape") clear();
  };

  // Sweeping across small squares fetches nothing. Opening the lens fetches all it shows, so its games appear at once.
  const wanted = useMemo(() => {
    if (lens) return Array.from({ length: lens.across * lens.deep }, (_, nth) => lensGame(lens, nth % lens.across, Math.floor(nth / lens.across))).flatMap((index) => (index === null ? [] : [wall.ids[index]!]));
    if (batch === null) return [];
    return wall.ids.slice(batch * BATCH, (batch + 1) * BATCH);
  }, [lens, batch, wall]);
  const { data: near } = useWallGames(wanted);

  const shown = year ?? tallyOf(years);
  const unknown = shown.games - shown.wins - shown.draws - shown.losses;
  return (
    <section className="panel wall" aria-label="Every game you've played">
      <div className="panel-head">
        <div>
          <h2><Count to={count} name="wall" /> {count === 1 ? "game" : "games"}, one square each</h2>
          <p className="quiet">{year ? `${formatNumber(year.games)} of them in ${year.year}. Press the year again to see them all.` : "Rest on a square, or tap it, to look closer and open the game. Press a year to light it up."}{year && year.games >= SMALL_SAMPLE && <> <Link className="link" to={`/year/${year.year}`}>Look back on {year.year}</Link></>}</p>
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
        onKeyDown={onKeyDown} onPointerLeave={(event) => { if (event.pointerType === "mouse") clear(); }}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) clear(); }}
      >
        <canvas
          ref={canvas} style={{ width: columns * size, height }} aria-hidden="true"
          onPointerMove={onWallMove}
          onPointerUp={(event) => {
            const { x, y } = spot(event);
            const index = gameAt(plan, x, y);
            press(event, index);
            if (index !== null && event.pointerType !== "mouse") zoom(index, x, y);
          }}
        />
        {lens && (
          <div
            className="wall-lens" aria-hidden="true" style={{ left: lens.left, top: lens.top, gridTemplateColumns: `repeat(${lens.across}, ${TILE}px)`, gridAutoRows: TILE }}
            onPointerMove={(event) => { const index = inLens(event); if (event.pointerType === "mouse" && index !== null) pick(index, false); }}
            onPointerLeave={(event) => { if (event.pointerType === "mouse") { rest.current.timer = 0; setLens(null); } }}
            onPointerUp={(event) => press(event, inLens(event))}
          >
            {Array.from({ length: lens.across * lens.deep }, (_, nth) => {
              const index = lensGame(lens, nth % lens.across, Math.floor(nth / lens.across));
              return <i key={nth} data-result={index === null ? "gap" : wall.results[index]} />;
            })}
          </div>
        )}
        {picked && picked.index < count && (() => {
          const square = squareOf(plan, lens, picked.index);
          const [edgeTop, edgeBottom] = lens ? [lens.top, lens.top + lens.deep * TILE] : [square.top, square.top + size];
          const middle = lens ? lens.left + (lens.across * TILE) / 2 : square.left;
          const cardWidth = Math.min(CARD_WIDTH, width);
          return (
            <>
              <span ref={mark} className="wall-mark" style={{ left: square.left - 2, top: square.top - 2, width: square.size + 3, height: square.size + 3 }} />
              <div className="wall-tip" data-pinned={picked.pinned} data-below={picked.below} aria-live="polite" style={{ width: cardWidth, left: Math.max(-GUTTER, Math.min(width - GUTTER - cardWidth, middle - cardWidth / 2)), top: picked.below ? edgeBottom + 8 : edgeTop - 8 }}>
                <WallCard id={wall.ids[picked.index]!} result={wall.results[picked.index]!} at={wall.at[picked.index]! * 1000} pinned={picked.pinned} game={near?.find((game) => game.id === wall.ids[picked.index])} />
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

/** Where to draw the outline: round the big tile if the lens is open, or the small square. */
function squareOf(plan: Layout, lens: Lens | null, index: number) {
  if (!lens) return { ...place(plan, index), size: plan.size };
  const nth = index - lens.first;
  return { left: lens.left + (nth % lens.rowLength) * TILE, top: lens.top + Math.floor(nth / lens.rowLength) * TILE, size: TILE };
}
