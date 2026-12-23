import { z } from "zod";
import { sourceSchema } from "./games.ts";

export const linkAccountSchema = z.object({
  source: sourceSchema,
  username: z.string().trim().min(2).max(30).regex(/^[A-Za-z0-9_-]+$/, "Usernames only use letters, numbers, - and _"),
});
export type LinkAccount = z.infer<typeof linkAccountSchema>;

export const syncJobSchema = z.object({
  status: z.enum(["queued", "running", "done", "failed"]),
  done: z.number().int(),
  total: z.number().int().nullable(),
  unit: z.enum(["months", "games"]),
  added: z.number().int(),
  error: z.string().nullable(),
});
export type SyncJob = z.infer<typeof syncJobSchema>;

export const accountSchema = z.object({
  id: z.number().int(),
  source: sourceSchema,
  username: z.string(),
  verified: z.boolean(),
  lastSyncedAt: z.number().nullable(),
  gameCount: z.number().int(),
  /** Variant games: stored, but left out of the stats. */
  variantCount: z.number().int(),
  job: syncJobSchema.nullable(),
});
export type Account = z.infer<typeof accountSchema>;
export const accountListSchema = z.array(accountSchema);
