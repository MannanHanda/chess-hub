import type { Piece } from "@chess-hub/shared";
import { useSyncExternalStore } from "react";
import { ApiError, askQuestion } from "./api.ts";

export interface Turn {
  id: number;
  question: string;
  /** What is happening right now. Null once the answer is complete. */
  status: string | null;
  sentence: string;
  pieces: Piece[];
  error: string | null;
}

/**
 * The conversation lives outside the page, so opening a game from an answer and pressing
 * Back brings the answer back. It is gone after a refresh: keep it as a dashboard to save it.
 */
let turns: readonly Turn[] = [];
const listeners = new Set<() => void>();
const publish = (next: readonly Turn[]) => {
  turns = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useTurns = () => useSyncExternalStore(subscribe, () => turns);
export const clearChat = () => publish([]);

export async function ask(question: string, onDone: () => void): Promise<void> {
  if (turns.some((turn) => turn.status !== null)) return; // one at a time
  const earlier = turns.filter((turn) => turn.sentence).slice(-3)
    .map((turn) => ({ question: turn.question, sentence: turn.sentence, recipes: turn.pieces.map((piece) => piece.recipe) }));
  const id = (turns.at(-1)?.id ?? 0) + 1;
  const update = (change: (turn: Turn) => Partial<Turn>) =>
    publish(turns.map((turn) => (turn.id === id ? { ...turn, ...change(turn) } : turn)));

  publish([...turns, { id, question, status: "Reading your question", sentence: "", pieces: [], error: null }]);
  try {
    await askQuestion({ question, earlier }, (event) => update((turn) => {
      switch (event.type) {
        case "status": return { status: event.text };
        case "piece": return { pieces: [...turn.pieces, event.piece] };
        case "sentence": return { sentence: event.text };
        case "error": return { error: event.text };
        case "done": return { status: null };
      }
    }));
    update((turn) => (turn.sentence || turn.error || turn.pieces.length > 0 ? {} : { error: "The answer was cut off. Try again." }));
  } catch (error) {
    update(() => ({ error: error instanceof ApiError ? error.message : "The answer was cut off. Try again." }));
  } finally {
    update(() => ({ status: null }));
    onDone();
  }
}
