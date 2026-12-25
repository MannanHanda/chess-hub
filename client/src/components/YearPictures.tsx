import type { RatingPoint, YearStory } from "@chess-hub/shared";
import { useEffect, useRef } from "react";
import { formatHour, plural } from "../format.ts";

/** The year's games filling the whole screen, behind the words. */
export function Squares({ results, fill = false }: { results: string; /** Start again at the end until the screen is full. For made-up results only. */ fill?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current!;
    const pen = element.getContext("2d");
    if (!pen || results === "") return;
    const paints = Object.fromEntries(Object.entries({ w: "--chart-main", l: "--wall-loss", d: "--wall-draw", "-": "--line" }).map(([letter, name]) => {
      element.style.color = `var(${name})`;
      return [letter, getComputedStyle(element).color];
    }));
    let frame = 0;
    const paint = () => {
      cancelAnimationFrame(frame);
      const { width, height } = element.getBoundingClientRect();
      const sharp = window.devicePixelRatio || 1;
      element.width = width * sharp;
      element.height = height * sharp;
      pen.scale(sharp, sharp);
      const size = Math.max(4, Math.min(64, Math.sqrt((width * height) / results.length)));
      const columns = Math.ceil(width / size);
      const total = fill ? columns * Math.ceil(height / size) : results.length;
      let shown = 0;
      const each = matchMedia("(prefers-reduced-motion: reduce)").matches ? total : Math.ceil(total / 80);
      const step = () => {
        for (const end = Math.min(total, shown + each); shown < end; shown++) {
          pen.fillStyle = paints[results[shown % results.length]!]!;
          pen.fillRect((shown % columns) * size, Math.floor(shown / columns) * size, size * 0.84, size * 0.84);
        }
        if (shown < total) frame = requestAnimationFrame(step);
      };
      step();
    };
    const watcher = new ResizeObserver(paint);
    watcher.observe(element);
    return () => { watcher.disconnect(); cancelAnimationFrame(frame); };
  }, [results, fill]);
  return <canvas ref={canvas} className="story-squares" aria-hidden="true" />;
}

const DAY_MS = 86_400_000;
const monthLetters = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
/** A square a day, a column a week, darker for more games. */
export function Calendar({ year, days, busiest }: { year: number; days: YearStory["days"]; busiest: YearStory["busiestDay"] }) {
  const start = Date.UTC(year, 0, 1);
  const monday = (new Date(start).getUTCDay() + 6) % 7; // how far into its week the year starts
  const played = new Map(days.map(({ day, games }) => [day, games]));
  const length = Math.round((Date.UTC(year + 1, 0, 1) - start) / DAY_MS);
  const place = (nth: number) => ({ x: Math.floor((nth + monday) / 7) * 12, y: ((nth + monday) % 7) * 12 + 14 });
  return (
    <svg className="story-calendar" viewBox="0 0 646 98" role="img" aria-label={`A calendar of ${year}. You played on ${plural(days.length, "day")}, and most on ${busiest.day}, with ${plural(busiest.games, "game")}.`}>
      {monthLetters.map((letter, month) => <text key={month} x={place(Math.round((Date.UTC(year, month, 1) - start) / DAY_MS)).x + 4} y="8">{letter}</text>)}
      {Array.from({ length }, (_, nth) => {
        const games = played.get(new Date(start + nth * DAY_MS).toISOString().slice(0, 10)) ?? 0;
        // The square root keeps ordinary days visible beside one enormous day.
        return <rect key={nth} {...place(nth)} width="10" height="10" rx="2" opacity={games === 0 ? 0.12 : 0.3 + 0.7 * Math.sqrt(games / busiest.games)} style={{ animationDelay: `${nth * 2}ms` }} />;
      })}
    </svg>
  );
}

export function Hours({ hours }: { hours: number[] }) {
  const most = Math.max(...hours);
  return (
    <div className="story-hours" role="img" aria-label={hours.map((games, hour) => `${formatHour(hour)}: ${games}`).join(", ")}>
      {hours.map((games, hour) => <span key={hour} data-most={games === most}><i style={{ height: `${(games / most) * 100}%`, animationDelay: `${hour * 25}ms` }} />{hour % 6 === 0 && <small>{formatHour(hour)}</small>}</span>)}
    </div>
  );
}

/** One disc is one whole day of thinking. The last one is part full. */
export function Discs({ ms }: { ms: number }) {
  const days = ms / DAY_MS;
  return (
    <div className="story-discs" aria-hidden="true">
      {Array.from({ length: Math.ceil(days) }, (_, nth) => <i key={nth} style={{ "--full": `${Math.min(1, days - nth) * 360}deg`, animationDelay: `${nth * 90}ms` } as React.CSSProperties} />)}
    </div>
  );
}

export function Climb({ points, peak }: { points: RatingPoint[]; peak: RatingPoint }) {
  if (points.length < 2) return null;
  const ratings = [...points.map(({ rating }) => rating), peak.rating];
  const low = Math.min(...ratings);
  const range = Math.max(...ratings) - low || 1;
  const from = points[0]!.at;
  const span = points.at(-1)!.at - from || 1;
  const spot = ({ at, rating }: RatingPoint) => [((at - from) / span) * 100, 100 - ((rating - low) / range) * 100] as const;
  // The line has one point a day, and the peak may have come and gone within one.
  const line = [...points, peak].toSorted((a, b) => a.at - b.at).map((point) => spot(point).join(",")).join(" ");
  const [left, top] = spot(peak);
  return (
    <div className="story-climb" aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points={line} fill="none" stroke="var(--chart-main)" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg>
      <span style={{ left: `${left}%`, top: `${top}%` }} data-side={left > 80 ? "left" : "right"}>{peak.rating}</span>
    </div>
  );
}
