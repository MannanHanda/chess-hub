import { z } from "zod";

export const meSchema = z.object({
  /** False on a copy running on your own computer without a Google key. */
  signInNeeded: z.boolean(), signedIn: z.boolean(), owner: z.boolean(), name: z.string().nullable(), email: z.string().nullable(),
});
export type Me = z.infer<typeof meSchema>;
export const deleteMeSchema = z.object({ confirm: z.literal("delete", { error: "Type delete to confirm" }) });

const count = z.number().int();
/** The owner's page: is anyone using this? Totals only, never a name beside a number. */
export const ownerReportSchema = z.object({
  people: count, withAccount: count, activeThisWeek: count,
  /** Of everyone who joined at least two weeks ago, how many visited in their second week. */
  secondWeek: z.object({ joined: count, cameBack: count }),
  questions: z.array(z.object({ question: z.string(), outcome: z.string(), at: z.number() })),
  errors: z.array(z.object({ place: z.string(), message: z.string(), times: count, last: z.number() })),
  lastBackup: z.number().nullable(),
  /** Has the newest backup also reached Azure? */
  copiedAway: z.boolean(),
});
export type OwnerReport = z.infer<typeof ownerReportSchema>;
