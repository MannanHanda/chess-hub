import { useEffect, useState } from "react";
import { opera } from "../opera.ts";
import { BoardView } from "./BoardView.tsx";

const last = opera.fens.length - 1;

/** For someone with no games yet: a famous one plays itself. It holds still if they prefer less motion. */
export default function Showcase() {
  const [still] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [at, setAt] = useState(still ? last : 0);
  useEffect(() => {
    if (still) return;
    const timer = setTimeout(() => setAt(at === last ? 0 : at + 1), at === last ? 5000 : 1100);
    return () => clearTimeout(timer);
  }, [at, still]);
  return (
    <figure className="showcase">
      <BoardView id="showcase" fen={opera.fens[at]!} lastMove={opera.squares[at - 1]} />
      <figcaption className="quiet">Paul Morphy against the Duke of Brunswick and Count Isouard, Paris, 1858</figcaption>
    </figure>
  );
}
