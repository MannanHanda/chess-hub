import { z } from "zod";

/** What GET /api/health returns. The server builds it and the client checks it. */
export const healthSchema = z.object({
  status: z.literal("ok"),
  /** Number of the newest database migration that has been applied. */
  databaseVersion: z.number().int().nonnegative(),
});

export type Health = z.infer<typeof healthSchema>;
