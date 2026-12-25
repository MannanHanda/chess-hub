import { findPuzzles, puzzleGamesSchema, type SavedPuzzle, type TryResult } from "@chess-hub/shared/puzzles";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { gameQuery, puzzleList, read, savePuzzles, saveTry } from "./api.ts";
import { startEngine, type Engine } from "./engine.ts";

/** Look this many puzzles ahead, then rest. More would only drain the battery. */
const AHEAD = 4;

export interface Try extends SavedPuzzle {
  /** The opponent's move has been shown once. */
  seen: boolean;
  hinted: boolean;
  wrong: number;
  done: "found" | "shown" | null;
  /** When it comes back, once the server has said. Null is never. */
  dueAt?: number | null;
  unsaved?: boolean;
}
interface Finder {
  tries: Try[];
  /** The puzzle being shown. */
  at: number;
  /** Games searched since the app was opened. */
  checked: number;
  status: "looking" | "resting" | "finished" | "failed";
}

// Kept outside the page, so opening the game and coming back finds the puzzle as it was left.
let finder: Finder = { tries: [], at: 0, checked: 0, status: "looking" };
const listeners = new Set<() => void>();
const listen = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
function change(next: Partial<Finder>) {
  finder = { ...finder, ...next };
  for (const listener of listeners) listener();
}

/** Starts again from what the server has. For when games have been removed, and their puzzles with them. */
export const forgetPuzzles = () => change({ tries: [], at: 0, checked: 0, status: "looking" });
export const nextPuzzle = () => change({ at: finder.at + 1 });
export const updateTry = (id: number, next: Partial<Try>) => change({ tries: finder.tries.map((one) => (one.id === id && one.dueAt === undefined ? { ...one, ...next } : one)) });

/** Ends a puzzle on screen at once, and tells the server behind it. */
export async function finishTry({ id, hinted, wrong }: Try, done: "found" | "shown") {
  updateTry(id, { seen: true, done });
  const result: TryResult = { found: done === "found", hinted, wrong };
  try { updateTry(id, { dueAt: (await saveTry(id, result)).dueAt }); } catch { updateTry(id, { unsaved: true }); }
}

const enough = () => finder.tries.length - finder.at > AHEAD;
/** Waits until the player has moved on, or left. */
const wanted = (signal: AbortSignal) => new Promise<void>((resolve) => {
  const look = () => { if (enough() && !signal.aborted) return; forget(); signal.removeEventListener("abort", look); resolve(); };
  const forget = listen(look);
  signal.addEventListener("abort", look);
  look();
});

/** Adds whatever the server has waiting that isn't on this page already. */
async function topUp() {
  const { puzzles } = await puzzleList(20);
  // One finished a moment ago may still look due to the server.
  const here = new Set(finder.tries.filter((one) => !(one.dueAt && one.dueAt <= Date.now())).map((one) => one.id));
  const fresh = puzzles.filter(({ id }) => !here.has(id)).map((puzzle): Try => ({ ...puzzle, seen: false, hinted: false, wrong: 0, done: null }));
  if (fresh.length > 0) change({ tries: [...finder.tries, ...fresh] });
}

async function look(queries: QueryClient, signal: AbortSignal) {
  let engine: Engine | null = null;
  let ids: number[] = [];
  const gone = () => signal.aborted || finder.status === "failed";
  signal.addEventListener("abort", () => engine?.quit());
  try {
    for (;;) {
      if (!enough()) await topUp();
      if (gone()) return;
      if (enough()) { change({ status: "resting" }); await wanted(signal); continue; }
      if (ids.length === 0) ids = (await read("/puzzles/games", puzzleGamesSchema)).ids;
      if (gone()) return;
      const id = ids.shift();
      if (id === undefined) { change({ status: "finished" }); engine?.quit(); return; }
      if (finder.status !== "looking") change({ status: "looking" });
      // Only started when there is something to search. It is a big download, and saved puzzles don't need it.
      engine ??= startEngine(() => change({ status: "failed" }));
      const finds = await findPuzzles(await queries.fetchQuery(gameQuery(String(id))), engine.search);
      if (finds === null || gone()) return;
      await savePuzzles(id, finds);
      change({ checked: finder.checked + 1 });
    }
  } catch {
    if (!signal.aborted) { change({ status: "failed" }); engine?.quit(); }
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
