import { z } from "zod";

/** Sites we can import from. Over-the-board games ("otb") join in Phase 8. */
export const sourceSchema = z.enum(["chesscom", "lichess"]);
export const timeClassSchema = z.enum(["ultrabullet", "bullet", "blitz", "rapid", "classical", "daily"]);
export const colourSchema = z.enum(["white", "black"]);
export const resultSchema = z.enum(["win", "draw", "loss"]);
export const endingSchema = z.enum([
  "checkmate", "resignation", "time", "agreement", "repetition",
  "stalemate", "insufficient", "fifty_move", "abandoned", "other",
]);

export type Source = z.infer<typeof sourceSchema>;
export type TimeClass = z.infer<typeof timeClassSchema>;
export type Colour = z.infer<typeof colourSchema>;
export type Result = z.infer<typeof resultSchema>;
export type Ending = z.infer<typeof endingSchema>;

const day = z.iso.date();

/**
 * The one definition of "which games", used by the game list and by every stat,
 * so the two can never disagree. Dates are calendar days in the player's time zone.
 */
export const gameFilterSchema = z.object({
  source: sourceSchema.optional(),
  timeClass: timeClassSchema.optional(),
  colour: colourSchema.optional(),
  opening: z.string().max(200).optional(),
  /** A username, in any mix of capitals. The same name on two sites may be two people, so add a site to be sure. */
  opponent: z.string().max(100).optional(),
  from: day.optional(),
  to: day.optional(),
  rated: z.literal("true").optional(),
  result: resultSchema.optional(),
  ending: endingSchema.optional(),
  /** Hour of the day the game started, 0 to 23, in the player's time zone. Text, because it lives in the address. */
  hour: z.string().regex(/^(1?\d|2[0-3])$/).optional(),
});
export type GameFilter = z.infer<typeof gameFilterSchema>;

export const gameSummarySchema = z.object({
  id: z.number().int(),
  source: sourceSchema,
  url: z.string().nullable(),
  playedAt: z.number(),
  timeClass: timeClassSchema,
  baseSeconds: z.number().nullable(),
  incrementSeconds: z.number().nullable(),
  rated: z.boolean(),
  variant: z.string(),
  myColour: colourSchema,
  myName: z.string(),
  myRating: z.number().nullable(),
  oppName: z.string(),
  oppRating: z.number().nullable(),
  /** Null when the site used a result code we don't know. We never guess. */
  result: resultSchema.nullable(),
  ending: endingSchema,
  openingName: z.string().nullable(),
  eco: z.string().nullable(),
  plyCount: z.number().int(),
});
export type GameSummary = z.infer<typeof gameSummarySchema>;

export const gamePageSchema = z.object({
  games: z.array(gameSummarySchema),
  total: z.number().int(),
  /** Pass this back to get the next page. Null on the last page. */
  nextCursor: z.string().nullable(),
});
export type GamePage = z.infer<typeof gamePageSchema>;

export const gameMoveSchema = z.object({
  /** Odd plies are always White's, even if the game started with Black to move. */
  ply: z.number().int(),
  san: z.string(),
  clockMs: z.number().nullable(),
  spentMs: z.number().nullable(),
});
export type GameMove = z.infer<typeof gameMoveSchema>;

export const gameDetailSchema = gameSummarySchema.extend({
  /** Null means the normal starting position. */
  initialFen: z.string().nullable(),
  moves: z.array(gameMoveSchema),
});
export type GameDetail = z.infer<typeof gameDetailSchema>;
