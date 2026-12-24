import type { Colour } from "@chess-hub/shared";
import { defaultPieces } from "react-chessboard";

/** One drawing of each piece, made once. React skips anything it has already drawn, so changing position is only moving boxes. */
const drawings = Object.fromEntries(Object.entries(defaultPieces).map(([name, draw]) => [name, draw()]));

/** Where a square is, as steps right and down from the top left corner. */
function spotOf(file: number, rank: number, orientation: Colour) {
  const [right, down] = orientation === "white" ? [file, 7 - rank] : [7 - file, rank];
  return { left: `${right * 12.5}%`, top: `${down * 12.5}%` };
}

/** Reads "8/5k2/..." into pieces and where they stand. */
function readPieces(placement: string) {
  return placement.split("/").flatMap((row, fromTop) => {
    let file = 0;
    return [...row].flatMap((letter) => {
      if (letter >= "1" && letter <= "8") { file += Number(letter); return []; }
      const name = `${letter === letter.toUpperCase() ? "w" : "b"}${letter.toUpperCase()}`;
      return [{ name, file: file++, rank: 7 - fromTop }];
    });
  });
}

/** A picture of a position. Far lighter than BoardView, for a board that changes as fast as the pointer moves. */
export default function StillBoard({ placement, orientation, lastMove }: { placement: string; orientation: Colour; lastMove: string | undefined }) {
  const marks = lastMove ? [lastMove.slice(0, 2), lastMove.slice(2, 4)] : [];
  return (
    <div className="board-square still-board">
      {marks.map((square, end) => <span key={end} className="still-mark" style={spotOf(square.charCodeAt(0) - 97, Number(square[1]) - 1, orientation)} />)}
      {readPieces(placement).map(({ name, file, rank }) => <span key={`${name}${file}${rank}`} data-piece={name} style={spotOf(file, rank, orientation)}>{drawings[name]}</span>)}
    </div>
  );
}
