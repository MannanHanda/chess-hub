import type { RatingMove } from "@chess-hub/shared";

// The highest rating already celebrated in each time control on each site. Kept by this browser, like the last visit.
type Bests = Record<string, number>;
const keyFor = (accountId: number) => `celebrated-${accountId}`;
const poolOf = ({ source, timeClass }: RatingMove) => `${source}/${timeClass}`;

/** What had been celebrated before the app was opened, so the news stays up until it is closed or reloaded. */
const before = new Map<number, Bests>();
const done = new Set<string>();
function load(accountId: number): Bests {
  let bests = before.get(accountId);
  if (!bests) {
    try { bests = JSON.parse(localStorage.getItem(keyFor(accountId)) ?? "{}") as Bests; } catch { bests = {}; }
    before.set(accountId, bests);
  }
  return bests;
}

export type NewBest = RatingMove & { peak: NonNullable<RatingMove["peak"]> };
export const newBests = (accountId: number, ratings: RatingMove[]) =>
  ratings.filter((move): move is NewBest => move.peak !== null && move.peak.rating > (load(accountId)[poolOf(move)] ?? 0));

export function rememberBests(accountId: number, bests: NewBest[]) {
  const all = { ...load(accountId), ...Object.fromEntries(bests.map((move) => [poolOf(move), move.peak.rating])) };
  try { localStorage.setItem(keyFor(accountId), JSON.stringify(all)); } catch { /* private windows may refuse: it is celebrated again next time */ }
}
export function closeBests(accountId: number, bests: NewBest[]) {
  before.set(accountId, { ...load(accountId), ...Object.fromEntries(bests.map((move) => [poolOf(move), move.peak.rating])) });
}

const SQUARES = 70;
const LASTS_MS = 1500;
/** Throws the wall's little squares up from an element, once for each name. Nothing happens for people who prefer less motion. */
export function throwSquares(from: HTMLElement, name: string) {
  if (done.has(name)) return;
  done.add(name);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = document.createElement("canvas");
  canvas.className = "thrown-squares";
  const pen = canvas.getContext("2d");
  if (!pen) return;
  const sharp = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * sharp;
  canvas.height = window.innerHeight * sharp;
  pen.scale(sharp, sharp);
  document.body.append(canvas);
  const colours = ["--accent", "--chart-main", "--wall-loss", "--wall-draw", "--good"].map((colour) => {
    canvas.style.color = `var(${colour})`;
    return getComputedStyle(canvas).color;
  });
  const edge = from.getBoundingClientRect();
  const squares = Array.from({ length: SQUARES }, (_, index) => ({
    x: edge.left + Math.random() * edge.width, y: edge.top + edge.height / 2,
    across: (Math.random() - 0.5) * 620, up: 260 + Math.random() * 460,
    size: 6 + Math.random() * 8, turn: (Math.random() - 0.5) * 9, colour: colours[index % colours.length]!,
  }));
  let started = 0;
  const step = (time: number) => {
    started ||= time;
    const seconds = (time - started) / 1000;
    pen.clearRect(0, 0, window.innerWidth, window.innerHeight);
    pen.globalAlpha = Math.min(1, (LASTS_MS / 1000 - seconds) * 2.5);
    for (const { x, y, across, up, size, turn, colour } of squares) {
      pen.save();
      pen.translate(x + across * seconds, y - up * seconds + 620 * seconds * seconds); // thrown up, then pulled down
      pen.rotate(turn * seconds);
      pen.fillStyle = colour;
      pen.fillRect(-size / 2, -size / 2, size, size);
      pen.restore();
    }
    if (time - started < LASTS_MS) requestAnimationFrame(step);
    else canvas.remove();
  };
  requestAnimationFrame(step);
}
