import type { Colour } from "@chess-hub/shared";

/** a1 is dark, and the colours take turns from there. */
export const isDark = (square: string) => (square.charCodeAt(0) - 97 + Number(square[1])) % 2 === 1;

/** A colour that comes in two shades, one for each kind of square. One see-through colour over both is always faint on one of them. */
export const shade = (name: string, square: string) => `var(--${name}-on-${isDark(square) ? "dark" : "light"})`;

/** Where a square is on the board, as distances from its top left corner. */
export function spotOf(square: string, orientation: Colour) {
  const [file, rank] = [square.charCodeAt(0) - 97, Number(square[1]) - 1];
  const [right, down] = orientation === "white" ? [file, 7 - rank] : [7 - file, rank];
  return { left: `${right * 12.5}%`, top: `${down * 12.5}%` };
}
