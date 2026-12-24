import type { WallYear } from "@chess-hub/shared";

/** Room at the left for the year's name. */
export const GUTTER = 48;
const BETWEEN_YEARS = 10;
/** A quiet year still needs room for its name. */
const SHORTEST = 20;
const TALLEST = 520;

interface Band extends WallYear { top: number; height: number }

/** Each year starts its own band. Squares are as big as they can be while the whole wall still fits on a screen. */
export function layout(years: WallYear[], width: number) {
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
export type Layout = ReturnType<typeof layout>;

/** Where a game's square is, from the top left of the squares. */
export function place({ size, columns, bands }: Layout, index: number) {
  const band = bands.find((one) => index < one.to)!;
  const nth = index - band.from;
  return { left: (nth % columns) * size, top: band.top + Math.floor(nth / columns) * size };
}
/** The other way round: which game is at this point? */
export function gameAt({ size, columns, bands }: Layout, x: number, y: number): number | null {
  const column = Math.floor(x / size);
  const band = bands.find((one) => y >= one.top && y < one.top + one.height);
  if (!band || column < 0 || column >= columns) return null;
  const index = band.from + Math.floor((y - band.top) / size) * columns + column;
  return index < band.to ? index : null;
}

/** How big a square is once the pointer has rested on it, and how many are shown each way. */
export const TILE = 30;
const EACH_SIDE = 5;
const EACH_WAY = 2;

/** The squares around one game, laid out as on the wall but big enough to aim at. "left" and "top" are where it goes. */
export interface Lens { left: number; top: number; across: number; deep: number; first: number; rowLength: number; end: number }

/**
 * Opens the lens so that the game under the pointer stays exactly under it.
 * It never reaches past "room", so it shows fewer squares near the sides. A year is never mixed with the next.
 */
export function lensAround({ columns, bands }: Layout, index: number, x: number, y: number, room: { from: number; to: number }): Lens {
  const band = bands.find((one) => index < one.to)!;
  const nth = index - band.from;
  const [column, row] = [nth % columns, Math.floor(nth / columns)];
  const lastRow = Math.floor((band.to - band.from - 1) / columns);
  const fits = (space: number) => Math.max(0, Math.floor(space / TILE - 0.5));
  const before = Math.min(EACH_SIDE, column, fits(x - room.from));
  const after = Math.min(EACH_SIDE, columns - 1 - column, fits(room.to - x));
  const above = Math.min(EACH_WAY, row);
  const below = Math.min(EACH_WAY, lastRow - row);
  return {
    left: x - (before + 0.5) * TILE, top: y - (above + 0.5) * TILE, across: before + 1 + after, deep: above + 1 + below,
    first: index - above * columns - before, rowLength: columns, end: band.to,
  };
}
/** The game in one place of the lens. The last row of a year may stop early. */
export function lensGame({ first, rowLength, end }: Lens, column: number, row: number): number | null {
  const index = first + row * rowLength + column;
  return index < end ? index : null;
}
