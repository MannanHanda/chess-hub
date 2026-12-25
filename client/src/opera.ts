import type { Puzzle, Step } from "@chess-hub/shared/puzzles";
import { replay } from "@chess-hub/shared/replay";

/*
  Something real to show people who have no games here yet: Paul Morphy against the Duke of Brunswick
  and Count Isouard, Paris, 1858. It is long out of copyright, and ends with a queen sacrifice.
*/
const moves = (
  "e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 " +
  "O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#"
).split(" ");
export const opera = replay(moves, null);

/** Moves played, counting each side's, before the sacrifice. */
const position = moves.indexOf("Qb8+");
export const operaPuzzle: Puzzle = {
  gameId: 0, position, setupFen: opera.fens[position - 1]!, lastMove: opera.squares[position - 1]!, fen: opera.fens[position]!, colour: "white",
  played: moves[position]!, answer: { ...opera.squares[position]!, san: moves[position]! }, line: moves.slice(position), alsoGood: null,
};
/** The sacrifice, the capture and the mate. */
export const operaEnding: Step[] = moves.slice(position).map((san, nth) => ({ san, fen: opera.fens[position + nth + 1]!, lastMove: opera.squares[position + nth]! }));
