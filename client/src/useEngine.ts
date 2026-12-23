import { useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";

export interface EngineView {
  depth: number;
  /** From White's side: "+0.6" is better for White, "-0.6" for Black, "#3" is mate in 3. */
  score: string;
  line: string[];
}

const DEPTH = 18;

/** Turns the engine's "e2e4 e7e5" into normal move names. */
function readable(fen: string, moves: string[]): string[] {
  const chess = new Chess(fen);
  try {
    return moves.map((move) => chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }).san);
  } catch {
    return [];
  }
}

function readInfo(fen: string, text: string): EngineView | null {
  const match = /\bdepth (\d+).*\bscore (cp|mate) (-?\d+)(?! (?:upper|lower)bound).*? pv (.+)$/.exec(text);
  if (!match) return null;
  const [, depth, kind, value, line] = match;
  // The engine scores for whoever is to move. Turn that into White's point of view.
  const forWhite = Number(value) * (fen.split(" ")[1] === "w" ? 1 : -1);
  const sign = forWhite > 0 ? "+" : forWhite < 0 ? "-" : "";
  const size = Math.abs(forWhite);
  const score = kind === "mate" ? `${forWhite < 0 ? "-" : ""}#${size}` : `${sign}${(size / 100).toFixed(1)}`;
  return { depth: Number(depth), score, line: readable(fen, line!.split(" ").slice(0, 6)) };
}

/**
 * Runs Stockfish on the position shown. It lives in a Web Worker, which is a separate
 * thread: it can think flat out while the page's own thread stays free to draw.
 */
export function useEngine(fen: string, on: boolean) {
  const [view, setView] = useState<{ fen: string; info: EngineView } | null>(null);
  const [failed, setFailed] = useState(false);
  const engine = useRef<{ show(fen: string): void } | null>(null);

  useEffect(() => {
    if (!on) return;
    setFailed(false);
    const worker = new Worker("/engine/stockfish-19-lite-single.js");
    let ready = false;
    let thinkingAbout: string | null = null;
    let wanted: string | null = null;

    function startNext() {
      if (!ready || thinkingAbout || !wanted) return;
      thinkingAbout = wanted;
      wanted = null;
      worker.postMessage(`position fen ${thinkingAbout}`);
      worker.postMessage(`go depth ${DEPTH}`);
    }
    worker.onmessage = ({ data }: MessageEvent<unknown>) => {
      const text = String(data);
      if (text === "uciok") worker.postMessage("isready");
      else if (text === "readyok") { ready = true; startNext(); }
      // "bestmove" ends a search. Only then is it safe to begin another, so an old
      // position's answer is never shown against a new one.
      else if (text.startsWith("bestmove")) { thinkingAbout = null; startNext(); }
      else if (text.startsWith("info") && thinkingAbout && !wanted) {
        const info = readInfo(thinkingAbout, text);
        if (info) setView({ fen: thinkingAbout, info });
      }
    };
    worker.onerror = () => setFailed(true);
    worker.postMessage("uci");
    engine.current = {
      show(next) {
        wanted = next;
        if (thinkingAbout) worker.postMessage("stop");
        else startNext();
      },
    };
    return () => {
      engine.current = null;
      worker.terminate();
    };
  }, [on]);

  useEffect(() => {
    if (!on) return;
    // Wait for a pause, so holding an arrow key doesn't start fifty searches.
    const timer = setTimeout(() => {
      if (!isOver(fen)) engine.current?.show(fen);
    }, 120);
    return () => clearTimeout(timer);
  }, [fen, on]);

  return { info: view?.fen === fen ? view.info : null, failed, over: isOver(fen) };
}

function isOver(fen: string): boolean {
  return new Chess(fen).isGameOver();
}
