import { Chess } from "chess.js";
import { z } from "zod";
import type { Colour, GameDetail } from "./games.ts";
import { replay, sanLine } from "./replay.ts";

/** The games worth checking, newest first. */
export const puzzleGamesSchema = z.object({ ids: z.array(z.number().int()) });

/** One line of the engine's thinking. Its score is for whoever is to move: "cp" is hundredths of a pawn. */
export interface EngineLine { cp: number | null; mate: number | null; moves: string[] }
/** Asks the engine about a position. "lines" is how many different first moves to compare. An empty answer means it was stopped. */
export type AskEngine = (fen: string, how: { nodes: number; lines: number }) => Promise<EngineLine[]>;

export interface Puzzle {
  gameId: number;
  /** How many moves had been played, counting each side's separately. The game opens here. */
  position: number;
  /** The position one move earlier, so the opponent's move can be shown. */
  setupFen: string;
  lastMove: { from: string; to: string };
  fen: string;
  colour: Colour;
  /** What the player did in the game. */
  played: string;
  answer: { from: string; to: string; san: string };
  /** The answer and what would probably follow. */
  line: string[];
  /** The second best move, if it was good too. Worth a kinder message than "no". */
  alsoGood: { from: string; to: string } | null;
}

// How far the engine looks, in positions: a quick glance at every move, and a proper look at the few that matter.
const GLANCE = 10_000;
const PROPER_LOOK = 300_000;
/** The first four moves each are opening knowledge, not something you can work out. */
const SKIP_OPENING = 8;
/** With less time than this, a mistake is about the clock. */
const ENOUGH_TIME_MS = 20_000;
/** Mistakes close together are usually the same idea missed twice. */
const APART = 10;
// Winning chances, out of 100.
const STILL_IN_IT = 40;
const REAL_DROP = 15;
const WORTH_FINDING = 45;
const CLEARLY_BEST = 20;
const STILL_GOOD = 60;

/** Turns a score into a chance of winning out of 100, on the curve Lichess publishes. A pawn matters more in a level game than in a won one. */
export function winChance({ cp, mate }: Pick<EngineLine, "cp" | "mate">): number {
  if (mate !== null) return mate > 0 ? 100 : 0;
  return 100 / (1 + Math.exp(-0.00368208 * (cp ?? 0)));
}

/** Fair only if one move stands out, it leads somewhere, and the player didn't play it. */
export function isFair([best, second]: EngineLine[], playedMove: string): boolean {
  if (!best?.moves[0] || !second || best.moves[0] === playedMove) return false;
  const chance = winChance(best);
  return chance >= WORTH_FINDING && chance - winChance(second) >= CLEARLY_BEST;
}

const squaresOf = (move: string) => ({ from: move.slice(0, 2), to: move.slice(2, 4) });

/** Goes through one game and hands over each puzzle as it is found. The engine is passed in, so tests can pretend to be it. */
export async function findPuzzles(game: Pick<GameDetail, "id" | "myColour" | "moves" | "initialFen">, ask: AskEngine, onFound: (puzzle: Puzzle) => void): Promise<void> {
  const { fens, squares } = replay(game.moves.map((move) => move.san), game.initialFen);
  let lastFound = -APART;
  for (let at = SKIP_OPENING; at < squares.length; at++) {
    const fen = fens[at]!;
    const move = game.moves[at]!;
    if (fen.split(" ")[1] !== game.myColour[0] || at - lastFound < APART) continue;
    if (move.clockMs !== null && move.clockMs < ENOUGH_TIME_MS) continue;
    const after = new Chess(fens[at + 1]);
    if (after.isCheckmate()) continue;

    const [before] = await ask(fen, { nodes: GLANCE, lines: 1 });
    if (!before) return;
    if (winChance(before) < STILL_IN_IT) continue;
    let left = 50; // the engine can't look at a finished game, and one that ended here is a draw
    if (!after.isGameOver()) {
      const [reply] = await ask(fens[at + 1]!, { nodes: GLANCE, lines: 1 });
      if (!reply) return;
      left = 100 - winChance(reply);
    }
    if (winChance(before) - left < REAL_DROP) continue;

    const lines = await ask(fen, { nodes: PROPER_LOOK, lines: 2 });
    if (lines.length === 0) return;
    const promoted = /=([QRBN])/.exec(move.san)?.[1]?.toLowerCase() ?? "";
    if (!isFair(lines, squares[at]!.from + squares[at]!.to + promoted)) continue;
    const [best, second] = lines as [EngineLine, EngineLine];
    const line = sanLine(fen, best.moves.slice(0, 5));
    if (!line[0]) continue;
    lastFound = at;
    onFound({
      gameId: game.id, position: at, setupFen: fens[at - 1]!, lastMove: squares[at - 1]!, fen, colour: game.myColour, played: move.san,
      answer: { ...squaresOf(best.moves[0]!), san: line[0] }, line,
      alsoGood: winChance(second) >= STILL_GOOD && second.moves[0] ? squaresOf(second.moves[0]) : null,
    });
  }
}
