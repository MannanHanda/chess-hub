import { Chess } from "chess.js";
import { useState, type FormEvent } from "react";

const names = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" } as const;

/** Reads a position out, for anyone who can't see the board. */
function inWords(fen: string): string {
  const pieces = new Chess(fen).board().flat().filter((piece) => piece !== null);
  const side = (colour: "w" | "b") => pieces.filter((piece) => piece.color === colour).map((piece) => `${names[piece.type]} ${piece.square}`).join(", ");
  return `White has ${side("w")}. Black has ${side("b")}.`;
}

/** Reads a typed move. "nf3" is fine too, but "bxc3" stays a pawn move if there is one. */
function readMove(fen: string, text: string) {
  for (const spelling of [text, text[0]!.toUpperCase() + text.slice(1)]) {
    try { return new Chess(fen).move(spelling, { strict: false }); } catch { /* try the next spelling */ }
  }
  return null;
}

/** Another way to play: write the move. For the keyboard, screen readers, and anyone who thinks in notation. */
export function TypeMove({ fen, onTry }: { fen: string; onTry(move: { from: string; to: string; san: string }): boolean }) {
  const [text, setText] = useState("");
  const [odd, setOdd] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim() === "") return;
    const move = readMove(fen, text.trim());
    setOdd(!move);
    if (!move) return;
    setText("");
    onTry(move);
  };
  return (
    <form className="type-move" onSubmit={submit}>
      <p className="sr">{inWords(fen)}</p>
      <label htmlFor="type-move">Or type your move</label>
      <span className="type-line">
        <input id="type-move" value={text} onChange={(event) => { setText(event.target.value); setOdd(false); }} placeholder="Nf3" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-describedby={odd ? "type-odd" : undefined} />
        <button type="submit" className="btn">Play</button>
      </span>
      {odd && <p id="type-odd" className="quiet" role="alert">That isn't a legal move here. Knights are N, bishops B, and so on.</p>}
    </form>
  );
}
