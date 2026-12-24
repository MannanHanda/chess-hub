import type { WallYear } from "@chess-hub/shared";

/** Room at the left for the year's name. */
export const GUTTER = 48;
const BETWEEN_YEARS = 10;
/** A quiet year still needs room for its name. */
const SHORTEST = 20;
const TALLEST = 640;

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

/** What the magnifier shows each way from the game in its middle. */
export const NEAR = { across: 4, down: 2 };
/** The games around one, row by row as on the wall. Null past an edge: a year is never mixed with the next. */
export function gamesNear({ columns, bands }: Layout, index: number): (number | null)[] {
  const band = bands.find((one) => index < one.to)!;
  const column = (index - band.from) % columns;
  const near: (number | null)[] = [];
  for (let down = -NEAR.down; down <= NEAR.down; down++) {
    for (let across = -NEAR.across; across <= NEAR.across; across++) {
      const other = index + down * columns + across;
      const inside = column + across >= 0 && column + across < columns && other >= band.from && other < band.to;
      near.push(inside ? other : null);
    }
  }
  return near;
}

const BLOCK = { across: 40, deep: 8 };
/** The first game of the block a game is in. It stands for the whole block. */
export function blockStart({ columns, bands }: Layout, index: number): number {
  const band = bands.find((one) => index < one.to)!;
  const nth = index - band.from;
  const column = nth % columns;
  const row = Math.floor(nth / columns);
  return band.from + (row - (row % BLOCK.deep)) * columns + column - (column % BLOCK.across);
}
/**
 * The wall is fetched in blocks. This gives the block a game is in and the ones beside it, so that
 * wherever the pointer goes next is already here. A block's first game names it.
 */
export function blocksAround({ columns, bands }: Layout, index: number): number[][] {
  const band = bands.find((one) => index < one.to)!;
  const nth = index - band.from;
  const [x, y] = [Math.floor((nth % columns) / BLOCK.across), Math.floor(nth / columns / BLOCK.deep)];
  return [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]].flatMap(([right, down]) => {
    const [left, top] = [(x + right!) * BLOCK.across, (y + down!) * BLOCK.deep];
    if (left < 0 || left >= columns || top < 0) return [];
    const games: number[] = [];
    for (let row = top; row < top + BLOCK.deep; row++) {
      for (let column = left; column < Math.min(columns, left + BLOCK.across); column++) {
        const game = band.from + row * columns + column;
        if (game < band.to) games.push(game);
      }
    }
    return games.length > 0 ? [games] : [];
  });
}
