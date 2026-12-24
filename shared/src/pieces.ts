import { z } from "zod";
import { colourSchema, endingSchema, gameDetailSchema, gameFilterSchema, gameSummarySchema, sourceSchema, timeClassSchema } from "./games.ts";
import { placeSchema } from "./places.ts";
import { clockBands, moveBlocks } from "./stats/time.ts";

/**
 * The things the chat can draw. The AI only ever names a type and a result.
 * Our server fills in the data below, so a chart can't show an invented number.
 */
const share = z.number().min(0).max(1);
const count = z.number().int().min(0);
const tally = { games: count, wins: count, draws: count, losses: count, score: share.nullable() };
const point = z.object({ at: z.number(), rating: z.number() });

export const ratingProgressSchema = z.object({
  accountId: z.number(), source: sourceSchema, timeClass: timeClassSchema, games: count,
  first: point, last: point, change: z.number(),
  periodChange: z.object({ value: z.number(), from: z.enum(["before", "first"]) }),
  peak: point, bestMonth: z.object({ month: z.string(), change: z.number() }).nullable(),
  points: z.array(point),
});

export const videoSchema = z.object({
  youtubeId: z.string().regex(/^[\w-]{11}$/), title: z.string(), channel: z.string(),
  openingName: z.string().nullable(), source: z.enum(["picked", "search"]),
});
export type Video = z.infer<typeof videoSchema>;

export const pieceTypes = [
  "stat_tiles", "results_bar", "rating_chart", "opening_table", "time_profile", "hour_chart", "game_list", "board", "videos", "map",
] as const;
export const pieceTypeSchema = z.enum(pieceTypes);
export type PieceType = z.infer<typeof pieceTypeSchema>;

/** How to make a piece again. Saved dashboards keep these, so they stay up to date. */
export const recipeSchema = z.object({
  type: pieceTypeSchema, tool: z.string().max(40), input: z.record(z.string(), z.unknown()),
});
export type Recipe = z.infer<typeof recipeSchema>;

const shapes = {
  stat_tiles: z.object({ tiles: z.array(z.object({ label: z.string(), value: z.string(), detail: z.string() })) }),
  /** "games" is the filter that lists the row's games, when there is one. */
  results_bar: z.object({ rows: z.array(z.object({ label: z.string(), ...tally, filter: gameFilterSchema.nullable() })) }),
  rating_chart: z.object({ ratings: z.array(ratingProgressSchema) }),
  opening_table: z.object({
    filter: gameFilterSchema,
    rows: z.array(z.object({ name: z.string(), colour: colourSchema, ...tally, score: share, ratingChange: z.partialRecord(sourceSchema, z.number()) })),
  }),
  time_profile: z.object({
    filter: gameFilterSchema,
    use: z.array(z.object({
      timeClass: timeClassSchema, games: count,
      blocks: z.array(z.object({ block: z.enum(moveBlocks), share })),
      byMove: z.array(z.object({ move: count, seconds: z.number(), games: count })),
    })),
    byClock: z.array(z.object({ band: z.enum(clockBands), ...tally })),
    losses: z.object({ losses: count, endings: z.array(z.object({ ending: endingSchema, games: count, share })) }),
  }),
  hour_chart: z.object({ filter: gameFilterSchema, rows: z.array(z.object({ hour: count, ...tally })) }),
  game_list: z.object({ games: z.array(gameSummarySchema), total: count, filter: gameFilterSchema }),
  board: z.object({ game: gameDetailSchema, position: count }),
  videos: z.object({ videos: z.array(videoSchema) }),
  map: z.object({ places: z.array(placeSchema) }),
};
export type PieceData = { [Type in PieceType]: z.infer<(typeof shapes)[Type]> };

const piece = <Type extends PieceType>(type: Type) =>
  z.object({ type: z.literal(type), title: z.string(), recipe: recipeSchema, data: shapes[type] });
export const pieceSchema = z.discriminatedUnion("type", [
  piece("stat_tiles"), piece("results_bar"), piece("rating_chart"), piece("opening_table"), piece("time_profile"),
  piece("hour_chart"), piece("game_list"), piece("board"), piece("videos"), piece("map"),
]);
export type Piece = z.infer<typeof pieceSchema>;

/** An earlier question in the same conversation, so "and as White?" makes sense. */
export const chatTurnSchema = z.object({ question: z.string().max(500), sentence: z.string().max(1500), recipes: z.array(recipeSchema).max(4) });
export const chatRequestSchema = z.object({
  question: z.string().trim().min(2, "Type a question first").max(500, "Please keep questions under 500 characters"),
  earlier: z.array(chatTurnSchema).max(4).default([]),
});
export type ChatRequest = z.input<typeof chatRequestSchema>;

/** The answer arrives as one of these per line, so progress shows while the AI works. */
export const chatEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("status"), text: z.string() }),
  z.object({ type: z.literal("piece"), piece: pieceSchema }),
  z.object({ type: z.literal("sentence"), text: z.string() }),
  z.object({ type: z.literal("error"), text: z.string() }),
  z.object({ type: z.literal("done"), remaining: count }),
]);
export type ChatEvent = z.infer<typeof chatEventSchema>;

export const chatInfoSchema = z.object({ enabled: z.boolean(), remaining: count, suggestions: z.array(z.string()) });
export type ChatInfo = z.infer<typeof chatInfoSchema>;

export const newDashboardSchema = z.object({ title: z.string().trim().min(1, "Give it a name").max(120), recipes: z.array(recipeSchema).min(1).max(12) });
export type NewDashboard = z.infer<typeof newDashboardSchema>;
export const dashboardListSchema = z.array(z.object({ id: z.number(), title: z.string(), pieces: count, createdAt: z.number() }));
export const dashboardSchema = z.object({ id: z.number(), title: z.string(), pieces: z.array(pieceSchema), missing: count });
export type Dashboard = z.infer<typeof dashboardSchema>;
