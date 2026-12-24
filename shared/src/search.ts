import { z } from "zod";
import { sourceSchema } from "./games.ts";

export const searchQuerySchema = z.object({ q: z.string().trim().min(1).max(60) });

const count = z.number().int();
const found = z.object({ name: z.string(), games: count, wins: count, draws: count, losses: count });
/** The best few matches among someone's own games. */
export const searchAnswerSchema = z.object({
  /** One name on two sites may be two people, so each site is listed apart. */
  opponents: z.array(found.extend({ source: sourceSchema })),
  openings: z.array(found),
});
export type SearchAnswer = z.infer<typeof searchAnswerSchema>;
export type FoundOpening = SearchAnswer["openings"][number];
