import { winChance } from "@chess-hub/shared/puzzles";
import { sanLine } from "@chess-hub/shared/replay";
import { Chess } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { startEngine, type Engine, type EngineLine } from "./engine.ts";

export interface EngineView {
  depth: number;
  /** From White's side: "+0.6" is better for White, "-0.6" for Black, "#3" is mate in 3. */
  score: string;
  /** White's chance of winning, out of 100. */
  chance: number;
  line: string[];
}
/** What the bar beside a board shows. "old" is the last position's answer, kept up until the new one arrives. */
export interface Balance { chance: number; score: string; old: boolean }

const DEPTH = 18;
const STORE = "check-with-engine";

/** Whether games open with the engine on. Remembered, so it only has to be asked for once. */
export function useEngineSwitch() {
  const [on, setOn] = useState(() => {
    try { return localStorage.getItem(STORE) === "on"; } catch { return false; }
  });
  const change = (next: boolean) => {
    setOn(next);
    try { localStorage.setItem(STORE, next ? "on" : "off"); } catch { /* the choice lasts until they leave the page */ }
  };
  return [on, change] as const;
}

function describe(fen: string, { cp, mate, moves, depth }: EngineLine & { depth: number }): EngineView {
  // The engine scores for whoever is to move. Turn that into White's point of view.
  const whiteToMove = fen.split(" ")[1] === "w";
  const forWhite = (mate ?? cp ?? 0) * (whiteToMove ? 1 : -1);
  const chance = winChance({ cp, mate });
  const sign = forWhite > 0 ? "+" : forWhite < 0 ? "-" : "";
  const size = Math.abs(forWhite);
  const score = mate !== null ? `${forWhite < 0 ? "-" : ""}#${size}` : `${sign}${(size / 100).toFixed(1)}`;
  return { depth, score, chance: whiteToMove ? chance : 100 - chance, line: sanLine(fen, moves.slice(0, 6)) };
}

/** The result, if the position ends the game. The engine has nothing to say about those. */
function endingOf(fen: string): Balance | null {
  const chess = new Chess(fen);
  if (!chess.isGameOver()) return null;
  if (!chess.isCheckmate()) return { chance: 50, score: "½", old: false };
  return chess.turn() === "w" ? { chance: 0, score: "0-1", old: false } : { chance: 100, score: "1-0", old: false };
}

/** What the engine thinks of the position shown, getting better the longer it stays up. */
export function useEngine(fen: string, on: boolean) {
  const [view, setView] = useState<{ fen: string; info: EngineView } | null>(null);
  const [failed, setFailed] = useState(false);
  const engine = useRef<Engine | null>(null);
  const ending = useMemo(() => endingOf(fen), [fen]);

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
      engine.current?.stop();
      if (ending) return;
      void engine.current?.search(fen, { depth: DEPTH, onThought: (thought) => setView({ fen, info: describe(fen, thought) }) });
    }, 120);
    return () => clearTimeout(timer);
  }, [fen, on, ending]);

  const balance: Balance | null = ending ?? (view && { chance: view.info.chance, score: view.info.score, old: view.fen !== fen });
  return { info: view?.fen === fen ? view.info : null, failed, over: ending !== null, balance };
}
export type EngineState = ReturnType<typeof useEngine>;
