import { Chess } from "chess.js";
import { z } from "zod";
import type { Colour, GameDetail, TimeClass } from "./games.ts";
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

const engineMove = z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
/** What the search hands over. Everything else about a puzzle is worked out again from the game. */
const findSchema = z.object({
  position: z.number().int().min(1).max(1000),
  /** The best move and what would probably follow, in the engine's own spelling: "e2e4". */
  line: z.array(engineMove).min(1).max(5),
  alsoGood: engineMove.nullable(),
});
export type Find = z.infer<typeof findSchema>;
export const checkedGameSchema = z.object({ gameId: z.number().int(), finds: z.array(findSchema).max(20) });

export interface SavedPuzzle {
  id: number;
  puzzle: Puzzle;
  oppName: string;
  timeClass: TimeClass;
  playedAt: number;
  /** They have tried this one before. */
  again: boolean;
}
export interface PuzzleList { puzzles: SavedPuzzle[]; ready: number; total: number }

export const tryResultSchema = z.object({ found: z.boolean(), hinted: z.boolean(), wrong: z.number().int().min(0).max(1000) });
export type TryResult = z.infer<typeof tryResultSchema>;

export const DAY_MS = 86_400_000;
const SOON = 3 * DAY_MS;
/** Each time it is found without help it waits longer. After the last one it is known, and stays away. */
const LATER = [21 * DAY_MS, 60 * DAY_MS];
/** One slip is allowed. */
const SLIPS = 1;

/** Decides when a puzzle comes back. Null means never. */
export function nextTry({ found, hinted, wrong }: TryResult, foundInRow: number, now: number): { foundInRow: number; dueAt: number | null } {
  if (!found || hinted || wrong > SLIPS) return { foundInRow: 0, dueAt: now + SOON };
  const wait = LATER[foundInRow];
  return { foundInRow: foundInRow + 1, dueAt: wait === undefined ? null : now + wait };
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

type SearchedGame = Pick<GameDetail, "id" | "myColour" | "moves" | "initialFen">;

/** Makes the puzzle from the game and what the search found. Null if the two don't fit together. */
export function buildPuzzle(game: SearchedGame, { position, line, alsoGood }: Find): Puzzle | null {
  const { fens, squares } = replay(game.moves.slice(0, position + 1).map((move) => move.san), game.initialFen);
  const fen = fens[position];
  const [setupFen, lastMove, played] = [fens[position - 1], squares[position - 1], game.moves[position]];
  if (!fen || !setupFen || !lastMove || !played || fen.split(" ")[1] !== game.myColour[0]) return null;
  const names = sanLine(fen, line);
  if (!names[0]) return null;
  return {
    gameId: game.id, position, setupFen, lastMove, fen, colour: game.myColour, played: played.san,
    answer: { ...squaresOf(line[0]!), san: names[0] }, line: names, alsoGood: alsoGood === null ? null : squaresOf(alsoGood),
  };
}

export interface Step { fen: string; lastMove?: { from: string; to: string }; san: string }

/**
 * Everything there is to step through once a puzzle is over: the game up to it, then how it might have gone.
 * "puzzleAt" is where the puzzle itself sits. Until the game has arrived, only the opponent's last move comes before it.
 */
export function reviewSteps(puzzle: Puzzle, game: Pick<GameDetail, "moves" | "initialFen"> | undefined): { steps: Step[]; puzzleAt: number } {
  const listed = (sans: string[], fen: string | null): Step[] => {
    const { fens, squares } = replay(sans, fen);
    return fens.map((one, index) => ({ fen: one, lastMove: squares[index - 1], san: sans[index - 1] ?? "" }));
  };
  const before = game
    ? listed(game.moves.slice(0, puzzle.position).map((move) => move.san), game.initialFen)
    : [{ fen: puzzle.setupFen, san: "" }, { fen: puzzle.fen, lastMove: puzzle.lastMove, san: "" }];
  return { steps: [...before, ...listed(puzzle.line, puzzle.fen).slice(1)], puzzleAt: before.length - 1 };
}

/** Goes through one game with the engine. The engine is passed in, so tests can pretend to be it. Null means it was stopped before the end. */
export async function findPuzzles(game: SearchedGame, ask: AskEngine): Promise<Find[] | null> {
  const finds: Find[] = [];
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
    if (!before) return null;
    if (winChance(before) < STILL_IN_IT) continue;
    let left = 50; // the engine can't look at a finished game, and one that ended here is a draw
    if (!after.isGameOver()) {
      const [reply] = await ask(fens[at + 1]!, { nodes: GLANCE, lines: 1 });
      if (!reply) return null;
      left = 100 - winChance(reply);
    }
    if (winChance(before) - left < REAL_DROP) continue;

    const lines = await ask(fen, { nodes: PROPER_LOOK, lines: 2 });
    if (lines.length === 0) return null;
    const promoted = /=([QRBN])/.exec(move.san)?.[1]?.toLowerCase() ?? "";
    if (!isFair(lines, squares[at]!.from + squares[at]!.to + promoted)) continue;
    const [best, second] = lines as [EngineLine, EngineLine];
    lastFound = at;
    finds.push({ position: at, line: best.moves.slice(0, 5), alsoGood: winChance(second) >= STILL_GOOD ? (second.moves[0] ?? null) : null });
  }
  return finds;
}
