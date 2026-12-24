import type { EngineLine } from "@chess-hub/shared/puzzles";

export type { EngineLine };
interface How {
  /** Stop after this many half-moves ahead, or after looking at this many positions. */
  depth?: number;
  nodes?: number;
  lines?: number;
  /** Hears the best line each time the engine changes its mind or looks deeper. */
  onThought?: (line: EngineLine & { depth: number }) => void;
}
interface Job { fen: string; how: How; lines: EngineLine[]; done(lines: EngineLine[]): void }

function readThought(text: string) {
  const match = /\bdepth (\d+)(?:.*\bmultipv (\d+))?.*\bscore (cp|mate) (-?\d+)(?! (?:upper|lower)bound).*? pv (.+)$/.exec(text);
  if (!match) return null;
  const [, depth, place, kind, value, moves] = match;
  return { place: Number(place ?? 1) - 1, depth: Number(depth), cp: kind === "cp" ? Number(value) : null, mate: kind === "mate" ? Number(value) : null, moves: moves!.trim().split(" ") };
}

/**
 * Runs Stockfish and answers one position at a time. It lives in a Web Worker, which is a
 * separate thread: it can think flat out while the page's own thread stays free to draw.
 */
export function startEngine(onFail: () => void) {
  const worker = new Worker("/engine/stockfish-19-lite-single.js");
  let ready = false;
  let current: Job | null = null;
  let waiting: Job[] = [];

  function startNext() {
    if (!ready || current) return;
    current = waiting.shift() ?? null;
    if (!current) return;
    const { fen, how: { depth, nodes, lines = 1 } } = current;
    worker.postMessage(`setoption name MultiPV value ${lines}`);
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go${depth ? ` depth ${depth}` : ""}${nodes ? ` nodes ${nodes}` : ""}`);
  }
  /** Everyone still waiting is told "no answer", so nothing hangs. */
  function dropAll() {
    for (const job of waiting) job.done([]);
    waiting = [];
    current?.done([]);
  }
  worker.onmessage = ({ data }: MessageEvent<unknown>) => {
    const text = String(data);
    if (text === "uciok") worker.postMessage("isready");
    else if (text === "readyok") { ready = true; startNext(); }
    // "bestmove" ends a search. Only then is it safe to begin another, so an old
    // position's answer is never taken for a new one's.
    else if (text.startsWith("bestmove")) {
      const finished = current;
      current = null;
      finished?.done(finished.lines);
      startNext();
    } else if (text.startsWith("info") && current) {
      const thought = readThought(text);
      if (!thought) return;
      const { place, depth, ...line } = thought;
      current.lines[place] = line;
      if (place === 0) current.how.onThought?.({ ...line, depth });
    }
  };
  worker.onerror = () => { dropAll(); onFail(); };
  worker.postMessage("uci");

  return {
    search: (fen: string, how: How) => new Promise<EngineLine[]>((resolve) => {
      waiting.push({ fen, how, lines: [], done: resolve });
      startNext();
    }),
    /** Gives up on everything asked so far. */
    stop() {
      if (current) worker.postMessage("stop");
      dropAll();
      if (current) current = { ...current, how: {}, done: () => {} };
    },
    quit() {
      dropAll();
      worker.terminate();
    },
  };
}
export type Engine = ReturnType<typeof startEngine>;
