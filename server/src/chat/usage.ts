import { localDay, startOfDay } from "@chess-hub/shared";
import type { Db } from "../db/connect.ts";
import type { User } from "../http/user.ts";

export interface Outcome { inputTokens: number; outputTokens: number; outcome: string; rejected?: string }

/** Counts questions and tokens. A question is counted before the AI is called. */
export function createUsage(db: Db, dailyLimit: number, now: () => number) {
  const used = db.prepare("SELECT COUNT(*) FROM ai_usage WHERE user_id = ? AND created_at >= ? AND outcome <> 'failed'").pluck();
  const insert = db.prepare("INSERT INTO ai_usage (user_id, model, question, created_at) VALUES (?, ?, ?, ?)");
  const update = db.prepare("UPDATE ai_usage SET input_tokens = @inputTokens, output_tokens = @outputTokens, outcome = @outcome, rejected = @rejected WHERE id = @id");

  const remaining = (user: User) =>
    Math.max(0, dailyLimit - (used.get(user.id, startOfDay(localDay(now(), user.timezone), user.timezone)) as number));
  return {
    remaining,
    /** Null when today's questions have run out. */
    start: db.transaction((user: User, model: string, question: string): number | null =>
      remaining(user) === 0 ? null : Number(insert.run(user.id, model, question, now()).lastInsertRowid)),
    finish: (id: number, outcome: Outcome) => void update.run({ rejected: null, ...outcome, id }),
  };
}
