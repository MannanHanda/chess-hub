import type { Colour } from "@chess-hub/shared";
import { defaultPieces } from "react-chessboard";
import { shade, spotOf } from "../squares.ts";

/** One drawing of each piece, made once. React skips anything it has already drawn, so changing position is only moving boxes. */
const drawings = Object.fromEntries(Object.entries(defaultPieces).map(([name, draw]) => [name, draw()]));

/** Reads "8/5k2/..." into pieces and where they stand. */
function readPieces(placement: string) {
  return placement.split("/").flatMap((row, fromTop) => {
    let file = 0;
    return [...row].flatMap((letter) => {
      if (letter >= "1" && letter <= "8") { file += Number(letter); return []; }
      const name = `${letter === letter.toUpperCase() ? "w" : "b"}${letter.toUpperCase()}`;
      return [{ name, square: `${String.fromCharCode(97 + file++)}${8 - fromTop}` }];
    });
  });
}

/** A picture of a position. Far lighter than BoardView, for a board that changes as fast as the pointer moves. */
export default function StillBoard({ placement, orientation, lastMove }: { placement: string; orientation: Colour; lastMove: string | undefined }) {
  const marks = lastMove ? [lastMove.slice(0, 2), lastMove.slice(2, 4)] : [];
  return (
    <div className="board-square still-board">
      {marks.map((square, end) => <span key={end} style={{ ...spotOf(square, orientation), background: shade("moved", square) }} />)}
      {readPieces(placement).map(({ name, square }) => <span key={name + square} data-piece={name} style={spotOf(square, orientation)}>{drawings[name]}</span>)}
    </div>
  );
}
