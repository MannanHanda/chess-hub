import { replay } from "@chess-hub/shared/replay";
import { useEffect, useState } from "react";
import { BoardView } from "./BoardView.tsx";

const opera = replay(
  ("e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 " +
    "O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#").split(" "), null,
);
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
