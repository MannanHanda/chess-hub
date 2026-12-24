import type { GameDetail } from "@chess-hub/shared";
import { findPuzzles, puzzleGamesSchema, type Puzzle } from "@chess-hub/shared/puzzles";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { gameQuery, read } from "./api.ts";
import { startEngine } from "./engine.ts";

/** Look this many puzzles ahead, then rest. More would only drain the battery. */
const AHEAD = 4;

export interface Try { puzzle: Puzzle; game: GameDetail; seen: boolean; hinted: boolean; done: "found" | "shown" | null }
interface Finder {
  tries: Try[];
  /** The puzzle being shown. */
  at: number;
  checked: number;
  status: "looking" | "resting" | "finished" | "failed";
}

// Kept outside the page, so opening the game and coming back finds the puzzle as it was left.
let finder: Finder = { tries: [], at: 0, checked: 0, status: "looking" };
let gameIds: number[] | null = null;
const checked = new Set<number>();
const listeners = new Set<() => void>();
const listen = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
function change(next: Partial<Finder>) {
  finder = { ...finder, ...next };
  for (const listener of listeners) listener();
}

export const nextPuzzle = () => change({ at: finder.at + 1 });
export const updateTry = (next: Partial<Pick<Try, "seen" | "hinted" | "done">>) =>
  change({ tries: finder.tries.map((one, index) => (index === finder.at ? { ...one, ...next } : one)) });

const enough = () => finder.tries.length - finder.at > AHEAD;
/** Waits until the player has moved on, or left. */
const wanted = (signal: AbortSignal) => new Promise<void>((resolve) => {
  const look = () => { if (enough() && !signal.aborted) return; forget(); signal.removeEventListener("abort", look); resolve(); };
  const forget = listen(look);
  signal.addEventListener("abort", look);
  look();
});

async function look(queries: QueryClient, signal: AbortSignal) {
  const engine = startEngine(() => change({ status: "failed" }));
  signal.addEventListener("abort", engine.quit);
  try {
    gameIds ??= (await read("/puzzles/games", puzzleGamesSchema)).ids;
    for (const id of gameIds) {
      if (checked.has(id)) continue;
      if (enough()) { change({ status: "resting" }); await wanted(signal); }
      if (signal.aborted || finder.status === "failed") return;
      if (finder.status !== "looking") change({ status: "looking" });
      const game = await queries.fetchQuery(gameQuery(String(id)));
      if (signal.aborted) return;
      await findPuzzles(game, engine.search, (puzzle) => {
        // Leaving halfway means this game is started again, so some may be here already.
        if (finder.tries.some((one) => one.puzzle.gameId === id && one.puzzle.position === puzzle.position)) return;
        change({ tries: [...finder.tries, { puzzle, game, seen: false, hinted: false, done: null }] });
      });
      if (signal.aborted || (finder.status as Finder["status"]) === "failed") return;
      checked.add(id);
      change({ checked: checked.size });
    }
    change({ status: "finished" });
    engine.quit();
  } catch {
    if (!signal.aborted) change({ status: "failed" });
  }
}

/** Looks for puzzles while the page using this is open, and stops when it closes. */
export function useFinder(): Finder {
  const queries = useQueryClient();
  useEffect(() => {
    const leave = new AbortController();
    change({ status: "looking" });
    void look(queries, leave.signal);
    return () => leave.abort();
  }, [queries]);
  return useSyncExternalStore(listen, () => finder);
}
