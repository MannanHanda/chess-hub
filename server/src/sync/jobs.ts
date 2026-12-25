import type { Source, SyncJob } from "@chess-hub/shared";
import type { Db } from "../db/connect.ts";

export interface Job { id: number; accountId: number; full: boolean }

/** The import queue, kept in the database. */
export function createJobQueue(db: Db, now = Date.now) {
  const claim = db.prepare(`
    UPDATE sync_jobs SET status = 'running', updated_at = @now
    WHERE id = (SELECT id FROM sync_jobs WHERE source = @source AND status = 'queued' ORDER BY id LIMIT 1)
    RETURNING id, account_id AS accountId, full`);

  return {
    /** Does nothing if this account already has a job waiting or running. */
    add(accountId: number, source: Source, full = false) {
      db.prepare(`INSERT INTO sync_jobs (account_id, source, full, unit, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
      ).run(accountId, source, full ? 1 : 0, source === "chesscom" ? "months" : "games", now(), now());
    },
    /** Takes the oldest waiting job. One statement, so two workers can't take the same one. */
    claim(source: Source): Job | undefined {
      const row = claim.get({ source, now: now() }) as { id: number; accountId: number; full: number } | undefined;
      return row && { ...row, full: row.full === 1 };
    },
    progress(id: number, progress: Pick<SyncJob, "done" | "total" | "unit">, added: number) {
      db.prepare("UPDATE sync_jobs SET done = ?, total = ?, unit = ?, added = added + ?, updated_at = ? WHERE id = ?")
        .run(progress.done, progress.total, progress.unit, added, now(), id);
    },
    /** False once the account has been removed, or is on its way out. */
    exists: (id: number) => db.prepare("SELECT 1 FROM sync_jobs WHERE id = ?").get(id) !== undefined,
    finish(id: number, error: string | null) {
      db.prepare("UPDATE sync_jobs SET status = ?, error = ?, updated_at = ? WHERE id = ?")
        .run(error === null ? "done" : "failed", error, now(), id);
    },
    /** Jobs that were running when the server last stopped go back in the queue. */
    recover() {
      db.prepare("UPDATE sync_jobs SET status = 'queued' WHERE status = 'running'").run();
    },
  };
}
export type JobQueue = ReturnType<typeof createJobQueue>;
