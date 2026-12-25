import { z } from "zod";
import { colourSchema, gameFilterSchema, type Colour, type GameSummary } from "./games.ts";
import type { Choice } from "./stats/choices.ts";
import type { Tally } from "./stats/types.ts";

/**
 * How far into a game positions are remembered, counting each side's moves separately. In 13,274
 * real games, by move 12 only one position in 500 had ever come up twice, so 15 is plenty.
 */
export const KNOWN_DEPTH = 30;

/** Moves from the start of a game, as they appear in the address: "e4.c5.Nf3". */
export const lineSchema = z.string().max(600).transform((text) => (text === "" ? [] : text.split(".")))
  .pipe(z.array(z.string().regex(/^[a-hKQRBNO][a-hKQRBNO1-8x=+#-]{1,8}$/)).max(200));
export const writeLine = (moves: readonly string[]) => moves.join(".");

/** Which side you had is always known: a position means something different from the other side of the board. */
export const positionQuerySchema = gameFilterSchema.extend({ colour: colourSchema.default("white"), line: lineSchema.default([]) });
/** Both colours go in one list, so the allowance for luck covers every pair that was looked at. */
export const choicesQuerySchema = gameFilterSchema.omit({ colour: true });

export interface MoveRecord extends Tally { san: string }

/** Everything we know about one position from the player's own games. */
export interface PositionReport {
  /** The last named position on the way here. */
  opening: { eco: string; name: string } | null;
  /** Games that reached this position. One game counts once, even if it came back here. */
  reached: Tally;
  /** What was played next, most often first. Results are always the player's own, whoever moved. */
  moves: (MoveRecord & { opening: string | null })[];
  /** Games that ended right here. */
  ended: number;
  recent: { game: GameSummary; ply: number }[];
  /** Games not gone through yet. Above zero for a minute after an update, and the counts are too low until then. */
  waiting: number;
}

/** One game seen against all the player's others with the same colour. */
export interface GameMemory {
  /** What happened from each position, from the start up to KNOWN_DEPTH. */
  steps: { reached: Tally; moves: MoveRecord[] }[];
  /** The first position after which nothing in this game had come up before, as a number of moves played. Null if it never left. */
  newFrom: number | null;
  waiting: number;
}

export type ShownChoice = Omit<Choice, "position" | "gameId" | "ply"> & { colour: Colour; line: string[] };
export interface ChoicesReport {
  /** How many pairs of moves were compared, and in how many positions. */
  compared: number;
  places: number;
  /** The most telling first. */
  list: ShownChoice[];
  waiting: number;
}
