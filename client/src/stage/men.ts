/** Where every piece stands: a square, and the piece's letter as FEN writes it (capitals are White's). */
export type Men = Map<string, string>;

/** Reads the first part of a FEN, which lists the board from a8 to h1. */
export function menOf(fen: string): Men {
  const men: Men = new Map();
  fen.split(" ")[0]!.split("/").forEach((row, down) => {
    let file = 0;
    for (const letter of row) {
      if (/\d/.test(letter)) { file += Number(letter); continue; }
      men.set("abcdefgh"[file]! + (8 - down), letter);
      file += 1;
    }
  });
  return men;
}

/** Which way a piece could fall without landing on another: one step across and down the board, as White sees it. Towards White if it can. */
export function clearWay(men: Men, square: string): [across: number, down: number] {
  const [file, rank] = ["abcdefgh".indexOf(square[0]!), Number(square[1])];
  const ways: [number, number][] = [[-1, 1], [1, 1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [0, -1]];
  const room = ([across, down]: [number, number]) => {
    let free = 0;
    while (free < 2) {
      const [toFile, toRank] = ["abcdefgh"[file + across * (free + 1)], rank - down * (free + 1)];
      if (toFile === undefined || toRank < 1 || toRank > 8 || men.has(toFile + toRank)) break;
      free += 1;
    }
    return free;
  };
  return ways.reduce((best, way) => (room(way) > room(best) ? way : best));
}

export interface Change {
  moved: { from: string; to: string }[];
  /** Squares whose piece has left the board. */
  gone: string[];
  added: { square: string; letter: string }[];
}

const apart = (a: string, b: string) => Math.hypot(a.charCodeAt(0) - b.charCodeAt(0), Number(a[1]) - Number(b[1]));

/**
 * What has to happen to turn one position into another. It compares the two boards and knows no rules, so castling,
 * going back a move and setting the pieces up again all work. A piece that is needed elsewhere takes the shortest trip.
 */
export function changeBetween(before: Men, after: Men): Change {
  const spare = new Map([...before].filter(([square, letter]) => after.get(square) !== letter));
  const change: Change = { moved: [], gone: [], added: [] };
  for (const [square, letter] of after) {
    if (before.get(square) === letter) continue;
    const from = [...spare.keys()].filter((other) => spare.get(other) === letter).sort((a, b) => apart(a, square) - apart(b, square))[0];
    if (from === undefined) { change.added.push({ square, letter }); continue; }
    spare.delete(from);
    change.moved.push({ from, to: square });
  }
  change.gone = [...spare.keys()];
  return change;
}

/** One piece's whole game: the square it stands on in each position, or null while it isn't on the board. */
export interface Journey { letter: string; squares: (string | null)[] }
export function journeys(fens: string[]): Journey[] {
  const all: Journey[] = [];
  let before: Men = new Map();
  fens.forEach((fen, nth) => {
    const after = menOf(fen);
    const { moved, gone, added } = changeBetween(before, after);
    for (const { squares } of all) {
      const at = squares[nth - 1] ?? null;
      squares.push(at === null || gone.includes(at) ? null : moved.find(({ from }) => from === at)?.to ?? at);
    }
    for (const { square, letter } of added) all.push({ letter, squares: [...Array<null>(nth).fill(null), square] });
    before = after;
  });
  return all;
}
