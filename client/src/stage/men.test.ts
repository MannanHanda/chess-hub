import { describe, expect, it } from "vitest";
import { opera } from "../opera.ts";
import { changeBetween, clearWay, journeys, menOf } from "./men.ts";

const between = (before: string, after: string) => changeBetween(menOf(before), menOf(after));

describe("the pieces on the 3D board", () => {
  it("reads a position", () => {
    const men = menOf(opera.fens[0]!);
    expect(men.size).toBe(32);
    expect([men.get("a1"), men.get("e8"), men.get("d1"), men.get("e4")]).toEqual(["R", "k", "Q", undefined]);
  });

  it("moves one piece for an ordinary move, and takes one away for a capture", () => {
    opera.squares.forEach(({ from, to }, ply) => {
      const { moved, gone, added } = between(opera.fens[ply]!, opera.fens[ply + 1]!);
      expect(moved).toContainEqual({ from, to });
      expect(added).toEqual([]);
      const lost = menOf(opera.fens[ply]!).size - menOf(opera.fens[ply + 1]!).size;
      expect(gone).toEqual(lost === 1 ? [to] : []);
    });
  });

  it("moves the king and the rook when castling", () => {
    const { moved } = between("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "r3k2r/8/8/8/8/8/8/2KR3R b kq - 1 1");
    expect(moved).toHaveLength(2);
    expect(moved).toEqual(expect.arrayContaining([{ from: "e1", to: "c1" }, { from: "a1", to: "d1" }]));
  });

  it("swaps the pawn for a queen when it promotes", () => {
    const { moved, gone, added } = between("8/P7/8/8/8/8/8/k1K5 w - - 0 1", "Q7/8/8/8/8/8/8/k1K5 b - - 0 1");
    expect({ moved, gone, added }).toEqual({ moved: [], gone: ["a7"], added: [{ square: "a8", letter: "Q" }] });
  });

  it("finds room for a mated king to fall", () => {
    // Morphy's mate: d8, f8 and f7 are taken, and d7 and c6 are free.
    expect(clearWay(menOf(opera.fens.at(-1)!), "e8")).toEqual([-1, 1]);
    expect(clearWay(menOf("8/8/8/8/8/8/8/k7 w - - 0 1"), "a1")).toEqual([1, 0]);
  });

  it("can put a finished game back to the start", () => {
    const { moved, gone, added } = between(opera.fens.at(-1)!, opera.fens[0]!);
    expect(gone).toEqual([]);
    const [ending, men] = [menOf(opera.fens.at(-1)!), menOf(opera.fens.at(-1)!)];
    for (const { from } of moved) men.delete(from); // all lifted first, as one may be going where another still stands
    for (const { from, to } of moved) men.set(to, ending.get(from)!);
    for (const { square, letter } of added) men.set(square, letter);
    expect([...men].sort()).toEqual([...menOf(opera.fens[0]!)].sort());
  });
});

describe("journeys", () => {
  const all = journeys(opera.fens);
  it("follows every piece, and agrees with every position of the famous game", () => {
    expect(all).toHaveLength(32);
    opera.fens.forEach((fen, nth) => {
      const standing = all.flatMap(({ letter, squares }) => (squares[nth] ? [[squares[nth], letter] as const] : []));
      expect(new Map(standing)).toEqual(menOf(fen));
      expect(standing).toHaveLength(menOf(fen).size);
    });
  });
  it("keeps a taken piece off the board for good", () => {
    for (const { squares } of all) {
      const taken = squares.indexOf(null);
      if (taken >= 0) expect(squares.slice(taken).every((square) => square === null)).toBe(true);
    }
  });
  it("lets a piece join later, as when a pawn is promoted", () => {
    const [king, , queen] = journeys(["8/P7/8/8/8/8/8/K7 w", "Q7/8/8/8/8/8/8/K7 b"]).sort((a, b) => a.letter.localeCompare(b.letter));
    expect(king).toEqual({ letter: "K", squares: ["a1", "a1"] });
    expect(queen).toEqual({ letter: "Q", squares: [null, "a8"] });
  });
});
