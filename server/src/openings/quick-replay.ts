import type { Replay } from "@chess-hub/shared/replay";

/**
 * Plays a normal game through about 25 times faster than chess.js, for imports of thousands of games.
 *
 * chess.js lists every legal move, twice, for each move played. The sites have already checked
 * their games, so here we only ask "which of my knights can go there?". Whenever the answer
 * isn't exactly one piece we give up and return null, and the caller asks chess.js instead.
 *
 * Squares are numbered 0 to 63 from a1, along each rank. Capitals are White's pieces, "" is empty.
 */
export function quickReplay(moves: readonly string[]): Pick<Replay, "fens" | "squares" | "cutShort"> | null {
  const board = [..."RNBQKBNRPPPPPPPP", ...Array<string>(32).fill(""), ..."pppppppprnbqkbnr"];
  const kings = { white: 4, black: 60 };
  let rights = "KQkq";
  let passed = -1; // the square a pawn has just jumped over
  let white = true;
  const fens = [describe(board, white, rights, passed)];
  const squares: Replay["squares"] = [];

  /** Makes the move if it leaves my own king safe, and otherwise leaves the board as it was. */
  function tryMove(from: number, to: number, becomes = board[from]!): boolean {
    const [mover, taken] = [board[from]!, board[to]!];
    const beside = isPawn(mover) && to === passed ? to + (white ? -8 : 8) : -1; // taken in passing
    const pawn = beside < 0 ? "" : board[beside]!;
    const side = white ? "white" : "black";
    const home = kings[side];
    board[from] = "";
    if (beside >= 0) board[beside] = "";
    board[to] = becomes;
    if (mover === "K" || mover === "k") kings[side] = to;
    if (!attacked(board, kings[side], !white)) return true;
    kings[side] = home;
    board[from] = mover;
    board[to] = taken;
    if (beside >= 0) board[beside] = pawn;
    return false;
  }

  for (const san of moves) {
    const castle = /^O-O(-O)?[+#]?$/.exec(san);
    let [from, to] = [-1, -1];
    let jumped = -1;

    if (castle) {
      from = white ? 4 : 60;
      const [step, corner, right] = castle[1] ? [-1, from - 4, "Q"] : [1, from + 3, "K"];
      to = from + 2 * step;
      if (!rights.includes(white ? right : right.toLowerCase())) return null;
      for (let square = from + step; square !== corner; square += step) if (board[square]) return null;
      for (const square of [from, from + step, to]) if (attacked(board, square, !white)) return null;
      board[to] = board[from]!;
      board[to - step] = board[corner]!;
      board[from] = board[corner] = "";
      kings[white ? "white" : "black"] = to;
    } else {
      const read = /^([KQRBN])?([a-h])?([1-8])?x?([a-h])([1-8])(?:=([QRBN]))?[+#]?$/.exec(san);
      if (!read) return null;
      const [, kind, fromFile, fromRank, file, rank, promoted] = read;
      to = squareAt(file!, rank!);
      if (board[to] && isWhite(board[to]!) === white) return null;

      if (kind) {
        if (promoted) return null;
        const piece = white ? kind : kind.toLowerCase();
        const able = reaching(board, to, piece).filter((square) =>
          (!fromFile || square % 8 === files.indexOf(fromFile)) && (!fromRank || square >> 3 === Number(fromRank) - 1));
        // Two knights may look able to go there while one of them is pinned to its king.
        const free = able.length < 2 ? able : able.filter((square) => {
          const [mover, taken] = [board[square]!, board[to]!];
          if (!tryMove(square, to)) return false;
          board[square] = mover;
          board[to] = taken;
          return true;
        });
        if (free.length !== 1 || !tryMove(free[0]!, to)) return null;
        from = free[0]!;
      } else {
        const pawn = white ? "P" : "p";
        const ahead = white ? 8 : -8;
        if ((to >> 3 === (white ? 7 : 0)) !== Boolean(promoted)) return null;
        if (fromFile && fromFile !== file) {
          from = to - ahead + files.indexOf(fromFile) - files.indexOf(file!);
          if (Math.abs(files.indexOf(fromFile) - files.indexOf(file!)) !== 1 || (!board[to] && to !== passed)) return null;
        } else {
          if (board[to]) return null;
          from = to - ahead;
          if (!board[from] && to >> 3 === (white ? 3 : 4)) {
            jumped = from;
            from -= ahead;
          }
        }
        if (board[from] !== pawn || !tryMove(from, to, promoted ? (white ? promoted : promoted.toLowerCase()) : pawn)) return null;
      }
    }

    // A king or rook that leaves home, or a rook taken there, ends that castling for good.
    if (rights) for (const [right, king, rook] of castles) if ([from, to].some((square) => square === king || square === rook)) rights = rights.replace(right, "");
    white = !white;
    passed = jumped;
    // Written down only if it can really be taken, as chess.js does. Two games can then share a position's name.
    if (passed >= 0 && !canTakeInPassing()) passed = -1;
    fens.push(describe(board, white, rights, passed));
    squares.push({ from: nameOf(from), to: nameOf(to) });
  }
  return { fens, squares, cutShort: false };

  function canTakeInPassing(): boolean {
    const beside = passed + (white ? -8 : 8);
    for (const from of [beside - 1, beside + 1]) {
      if (from >> 3 !== beside >> 3 || board[from] !== (white ? "P" : "p")) continue;
      const pawn = board[beside]!;
      if (!tryMove(from, passed)) continue;
      board[from] = board[passed]!;
      board[passed] = "";
      board[beside] = pawn;
      return true;
    }
    return false;
  }
}

const files = "abcdefgh";
const castles = [["K", 4, 7], ["Q", 4, 0], ["k", 60, 63], ["q", 60, 56]] as const;
const straight = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const diagonal = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const everyWay = [...straight, ...diagonal];
const hops = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] as const;
/** How each piece moves, and whether it keeps going. */
const ways: Record<string, { steps: readonly (readonly [number, number])[]; slides: boolean }> = {
  N: { steps: hops, slides: false }, K: { steps: everyWay, slides: false },
  B: { steps: diagonal, slides: true }, R: { steps: straight, slides: true }, Q: { steps: everyWay, slides: true },
};
/** For each piece and square, the squares it sees in each direction, nearest first. Worked out once. */
const sights = Object.fromEntries(Object.entries(ways).map(([kind, { steps, slides }]) => [kind, Array.from({ length: 64 }, (_, square) =>
  steps.map(([across, up]) => {
    const line: number[] = [];
    let [x, y] = [square % 8 + across, (square >> 3) + up];
    while (x >= 0 && x < 8 && y >= 0 && y < 8) {
      line.push(y * 8 + x);
      if (!slides) break;
      x += across;
      y += up;
    }
    return line;
  }).filter((line) => line.length > 0))]));

const isWhite = (piece: string) => piece < "a";
const isPawn = (piece: string) => piece === "P" || piece === "p";
const squareAt = (file: string, rank: string) => (Number(rank) - 1) * 8 + files.indexOf(file);
const nameOf = (square: number) => `${files[square % 8]}${(square >> 3) + 1}`;

/** Where the pieces of one kind and colour stand that could go to this square. Pieces move the same both ways, so we look outwards from it. */
function reaching(board: readonly string[], to: number, piece: string): number[] {
  const found: number[] = [];
  for (const line of sights[piece.toUpperCase()]![to]!) {
    for (const square of line) {
      if (!board[square]) continue;
      if (board[square] === piece) found.push(square);
      break;
    }
  }
  return found;
}

function attacked(board: readonly string[], square: number, byWhite: boolean): boolean {
  const below = square + (byWhite ? -8 : 8);
  for (const from of [below - 1, below + 1]) if (from >= 0 && from < 64 && from >> 3 === below >> 3 && board[from] === (byWhite ? "P" : "p")) return true;
  for (const kind of "NBRQK") if (reaching(board, square, byWhite ? kind : kind.toLowerCase()).length > 0) return true;
  return false;
}

/** The first four parts of a FEN, the standard one-line way to write a position. Its move counters are left out. */
function describe(board: readonly string[], white: boolean, rights: string, passed: number): string {
  let text = "";
  for (let rank = 7; rank >= 0; rank--) {
    let empty = 0;
    for (let square = rank * 8; square < rank * 8 + 8; square++) {
      const piece = board[square]!;
      if (!piece) { empty++; continue; }
      if (empty) text += empty;
      empty = 0;
      text += piece;
    }
    if (empty) text += empty;
    if (rank) text += "/";
  }
  return `${text} ${white ? "w" : "b"} ${rights || "-"} ${passed < 0 ? "-" : nameOf(passed)}`;
}
