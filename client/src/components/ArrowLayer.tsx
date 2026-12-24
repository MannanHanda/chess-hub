import type { Colour } from "@chess-hub/shared";
import type { Drawn } from "../useArrows.ts";

const START = 0.34; // how far from the middle of its square an arrow begins, so the piece stays clear
const STOP = 0.24; // and how far from the middle of the other square it ends
const HEAD = 0.25;
const HALF_HEAD = 0.14;
const BEND = 0.3;

/** The arrow's line and head, measured in squares from the top left. A knight's arrow turns a corner. */
function shape(from: string, to: string, orientation: Colour) {
  const middle = (square: string) => {
    const [column, row] = [square.charCodeAt(0) - 97, Number(square[1]) - 1];
    return orientation === "white" ? { x: column + 0.5, y: 7.5 - row } : { x: 7.5 - column, y: row + 0.5 };
  };
  const [a, b] = [middle(from), middle(to)];
  const [across, down] = [Math.abs(b.x - a.x), Math.abs(b.y - a.y)];
  const corner = across * down === 2 ? (down > across ? { x: a.x, y: b.y } : { x: b.x, y: a.y }) : null;
  const toward = (p: typeof a, q: typeof a, far: number) => {
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    return { x: p.x + ((q.x - p.x) * far) / length, y: p.y + ((q.y - p.y) * far) / length };
  };
  const at = ({ x, y }: typeof a) => `${x.toFixed(3)} ${y.toFixed(3)}`;
  const last = corner ?? a;
  const start = toward(a, corner ?? b, START);
  const tip = toward(b, last, STOP);
  const neck = toward(b, last, STOP + HEAD);
  const [ux, uy] = [(tip.x - neck.x) / HEAD, (tip.y - neck.y) / HEAD];
  const side = (way: number) => ({ x: neck.x - uy * HALF_HEAD * way, y: neck.y + ux * HALF_HEAD * way });
  const turn = corner ? `L${at(toward(corner, a, BEND))} Q${at(corner)} ${at(toward(corner, b, BEND))} ` : "";
  return { line: `M${at(start)} ${turn}L${at(neck)}`, head: `M${at(side(1))} L${at(tip)} L${at(side(-1))} Z` };
}

/** The arrows over a board. They stop short of the piece they point at, so they never cover it. */
export function ArrowLayer({ arrows, orientation }: { arrows: Drawn[]; orientation: Colour }) {
  if (arrows.length === 0) return null;
  return (
    <svg className="arrow-layer" viewBox="0 0 8 8" aria-hidden="true">
      {arrows.map(({ from, to, second }) => {
        const { line, head } = shape(from, to, orientation);
        return <g key={from + to} data-second={second}><path d={line} fill="none" /><path d={head} /></g>;
      })}
    </svg>
  );
}
