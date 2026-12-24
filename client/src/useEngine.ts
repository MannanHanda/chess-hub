import { sanLine } from "@chess-hub/shared/replay";
import { Chess } from "chess.js";
import { useEffect, useRef, useState } from "react";
import { startEngine, type Engine, type EngineLine } from "./engine.ts";

export interface EngineView {
  depth: number;
  /** From White's side: "+0.6" is better for White, "-0.6" for Black, "#3" is mate in 3. */
  score: string;
  line: string[];
}

const DEPTH = 18;

function describe(fen: string, { cp, mate, moves, depth }: EngineLine & { depth: number }): EngineView {
  // The engine scores for whoever is to move. Turn that into White's point of view.
  const forWhite = (mate ?? cp ?? 0) * (fen.split(" ")[1] === "w" ? 1 : -1);
  const sign = forWhite > 0 ? "+" : forWhite < 0 ? "-" : "";
  const size = Math.abs(forWhite);
  const score = mate !== null ? `${forWhite < 0 ? "-" : ""}#${size}` : `${sign}${(size / 100).toFixed(1)}`;
  return { depth, score, line: sanLine(fen, moves.slice(0, 6)) };
}

/** What the engine thinks of the position shown, getting better the longer it stays up. */
export function useEngine(fen: string, on: boolean) {
  const [view, setView] = useState<{ fen: string; info: EngineView } | null>(null);
  const [failed, setFailed] = useState(false);
  const engine = useRef<Engine | null>(null);

  useEffect(() => {
    if (!on) return;
    setFailed(false);
    engine.current = startEngine(() => setFailed(true));
    return () => { engine.current?.quit(); engine.current = null; };
  }, [on]);

  useEffect(() => {
    if (!on) return;
    // Wait for a pause, so holding an arrow key doesn't start fifty searches.
    const timer = setTimeout(() => {
      if (isOver(fen)) return;
      engine.current?.stop();
      void engine.current?.search(fen, { depth: DEPTH, onThought: (thought) => setView({ fen, info: describe(fen, thought) }) });
    }, 120);
    return () => clearTimeout(timer);
  }, [fen, on]);

  return { info: view?.fen === fen ? view.info : null, failed, over: isOver(fen) };
}

function isOver(fen: string): boolean {
  return new Chess(fen).isGameOver();
}
