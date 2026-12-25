import { replay } from "@chess-hub/shared/replay";
import { Chess } from "chess.js";
import { expect, test } from "vitest";
import { positionKey } from "./names.ts";
import { quickReplay } from "./quick-replay.ts";

/** chess.js is the judge: both must agree on every position and every square. */
function expectSame(moves: string[]) {
  const judge = replay(moves, null);
  expect(judge.cutShort, moves.join(" ")).toBe(false);
  expect(quickReplay(moves), moves.join(" ")).toEqual({ fens: judge.fens.map(positionKey), squares: judge.squares, cutShort: false });
}

test("the awkward moves come out exactly as in chess.js", () => {
  const games = {
    "castling on both sides": "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O b5 Bb3 Bb7 d3 Qe7 Nc3 O-O-O",
    "a rook taken at home ends that castling": "g3 b6 Bg2 Bb7 Bxb7 Nc6 Bxa8 Nf6 Nf3 e6 O-O Bd6",
    "taking in passing": "e4 a6 e5 d5 exd6 Qxd6",
    "a pawn that jumped but can't be taken": "e4 e5 d4 d5",
    "one of two knights is pinned": "d4 e6 Nf3 Bb4+ Nc3 Nf6 Nd2 d5 a3 O-O e3 Re8 Nf3 h6 Bd3 a6 Nd2 a5 Nf3 b6 Nd2",
    "promotion with a capture and check": "a4 b5 axb5 a6 bxa6 Bb7 axb7 Nc6 bxa8=Q Nb8 Qxb8 Qxb8",
    "two rooks told apart by file, then by rank": "a4 a5 h4 h5 Ra3 Ra6 Rhh3 Rhh6 Rhe3 Rae6 Rad3 Rhg6",
  };
  for (const moves of Object.values(games)) expectSame(moves.split(" "));
});

test("agrees with chess.js on games of random moves", () => {
  // Random play is full of pins, promotions and lost castling rights. A fixed seed gives the same games every time.
  let seed = 20261225;
  const random = (below: number) => (seed = (seed * 48271) % 2147483647) % below;
  for (let game = 0; game < 40; game++) {
    const chess = new Chess();
    const moves: string[] = [];
    while (moves.length < 160 && !chess.isGameOver()) {
      const legal = chess.moves();
      moves.push(legal[random(legal.length)]!);
      chess.move(moves.at(-1)!);
    }
    expectSame(moves);
  }
}, 30_000);

test("gives up on anything it isn't sure of", () => {
  const unsure = ["e4 e5 Ke3", "e4 e5 O-O", "Nf6", "e4 d5 e6", "e4 e5 Qh5 Nc6 Qxf7 Ke7 Kd8", "d4 d5 Nd2 Nf6 Nf3 g6 Nb1 Bg7 Nd2 O-O Nd5", "e4 f5 Qh5+ a6", "hello", "a4 b5 axb5 a6 bxa6 Nc6 a7 Nb8 a8"];
  for (const moves of unsure) expect(quickReplay(moves.split(" ")), moves).toBeNull();
  expect(quickReplay([])?.squares).toEqual([]);
});
