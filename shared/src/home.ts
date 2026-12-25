import { z } from "zod";
import { gameSummarySchema, timeClassSchema, type GameSummary } from "./games.ts";
import type { Recap } from "./stats/recap.ts";
import type { YearStory } from "./stats/year.ts";

/** Everything the top of Home needs in one answer. */
export interface Home {
  /** "new" is since the last visit. "last_day" is the last day of play, for when nothing is new. */
  recap: (Recap & { kind: "new" | "last_day" }) | null;
  /** The browser remembers this, and sends it back next time as "since". */
  newestAt: number | null;
  /** The highest rated opponent beaten, per site and time control. */
  wins: GameSummary[];
}
export const homeQuerySchema = z.object({ since: z.coerce.number().int().min(0).optional() });

export const yearSchema = z.coerce.number().int().min(1990).max(2100);
export interface YearAnswer {
  /** Null when nothing was played that year. */
  story: YearStory | null;
  /** The strongest opponent beaten on each site. */
  wins: GameSummary[];
}

/** Every game, oldest first, as three lists of the same length. Small, because someone may have 50,000. */
export const wallSchema = z.object({
  ids: z.array(z.number()),
  /** One letter a game: w, d or l, or a dash when the site gave no result. */
  results: z.string(),
  /** When each ended, in seconds. */
  at: z.array(z.number()),
  /** The player's, the same one their stats use. */
  timeZone: z.string(),
});
export type Wall = z.infer<typeof wallSchema>;

/** The most games the wall can ask about at once. */
export const WALL_GAMES_LIMIT = 400;
export const wallGamesQuerySchema = z.object({
  ids: z.string().regex(/^\d{1,15}(,\d{1,15})*$/).transform((text) => text.split(",").map(Number)).refine((ids) => ids.length <= WALL_GAMES_LIMIT),
});
/** Enough to show who, when and where it ended. */
export const wallGameSchema = gameSummarySchema.pick({
  id: true, source: true, timeClass: true, baseSeconds: true, incrementSeconds: true, myColour: true,
  oppName: true, oppRating: true, result: true, ending: true, openingName: true, plyCount: true,
}).extend({
  /** The pieces, then the last move: "8/8/4k3/... e7e6". Empty for a variant, whose rules we don't know. */
  end: z.string(),
});
export type WallGame = z.infer<typeof wallGameSchema>;

export const onlineEventSchema = z.object({
  id: z.string(), name: z.string(), url: z.string(), timeClass: timeClassSchema,
  baseSeconds: z.number(), incrementSeconds: z.number(), startsAt: z.number(), finishesAt: z.number(), players: z.number(),
  /** Rated games you still need in this time control before the site lets you in. */
  gamesNeeded: z.number(),
});
export type OnlineEvent = z.infer<typeof onlineEventSchema>;

export const boardEventSchema = z.object({
  name: z.string(), from: z.iso.date(), to: z.iso.date(), pace: z.string(), url: z.url(), adultsOnly: z.boolean(),
});
export type BoardEvent = z.infer<typeof boardEventSchema>;

export const tournamentsSchema = z.object({
  /** Null when Lichess didn't answer. */
  online: z.array(onlineEventSchema).nullable(),
  board: z.array(boardEventSchema),
  /** The day a person last read the over-the-board calendar. */
  boardRead: z.iso.date(),
});
export type Tournaments = z.infer<typeof tournamentsSchema>;
/** The part that is the same for everyone, so nobody has to sign in to see it. */
export const boardListSchema = tournamentsSchema.pick({ board: true, boardRead: true });
export type BoardList = z.infer<typeof boardListSchema>;
