import type { Db } from "../db/connect.ts";

/** Keeps unexpected errors where the owner can see them. Never the address, the body or who it was. */
export function createErrorLog(db: Db, now: () => number) {
  const insert = db.prepare("INSERT INTO errors (place, message, stack, created_at) VALUES (?, ?, ?, ?)");
  return (place: string, error: unknown) => {
    console.error(place, error);
    const known = error instanceof Error ? error : new Error(String(error));
    try { insert.run(place, known.message.slice(0, 500), known.stack?.slice(0, 4000) ?? null, now()); } catch { /* the disk may be the problem */ }
  };
}
export type ErrorLog = ReturnType<typeof createErrorLog>;
