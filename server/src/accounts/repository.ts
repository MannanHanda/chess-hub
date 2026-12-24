import type { Account, Source } from "@chess-hub/shared";
import type { Db } from "../db/connect.ts";
import type { Checkpoint, SavedCheckpoint } from "../sources/types.ts";

export interface AccountRow { id: number; userId: number; source: Source; username: string }

interface ListRow {
  id: number; source: Source; username: string; verified_at: number | null; last_synced_at: number | null;
  game_count: number; variant_count: number;
  status: "queued" | "running" | "done" | "failed" | null;
  done: number; total: number | null; unit: "months" | "games"; added: number; error: string | null;
}

export function createAccountRepository(db: Db) {
  const columns = "id, user_id AS userId, source, username";
  const list = db.prepare(`
    SELECT a.id, a.source, a.username, a.verified_at, a.last_synced_at,
      (SELECT COUNT(*) FROM games g WHERE g.account_id = a.id) AS game_count,
      (SELECT COUNT(*) FROM games g WHERE g.account_id = a.id AND g.variant <> 'standard') AS variant_count,
      j.status, j.done, j.total, j.unit, j.added, j.error
    FROM linked_accounts a
    LEFT JOIN sync_jobs j ON j.id = (SELECT MAX(id) FROM sync_jobs WHERE account_id = a.id)
    WHERE a.user_id = ? ORDER BY a.id`);
  const byId = db.prepare(`SELECT ${columns} FROM linked_accounts WHERE id = ?`);
  const byName = db.prepare(`SELECT ${columns} FROM linked_accounts WHERE user_id = ? AND source = ? AND username = ?`);
  const insert = db.prepare("INSERT INTO linked_accounts (id, user_id, source, username) VALUES (?, ?, ?, ?)");
  // A removed account's number is never used again, so an import still running for it has nowhere to go.
  const create = db.transaction((userId: number, source: Source, username: string) => {
    const id = db.prepare("INSERT INTO account_numbers DEFAULT VALUES").run().lastInsertRowid;
    db.prepare("DELETE FROM account_numbers WHERE id < ?").run(id);
    insert.run(id, userId, source, username);
  });
  const readCheckpoint = db.prepare(`
    SELECT resource, etag, cursor, complete, game_count AS gameCount, fetched_at AS fetchedAt
    FROM sync_state WHERE account_id = ? AND resource = ?`);
  const writeCheckpoint = db.prepare(`
    INSERT INTO sync_state (account_id, resource, etag, cursor, complete, game_count, fetched_at)
    VALUES (@accountId, @resource, @etag, @cursor, @complete, @gameCount, @fetchedAt)
    ON CONFLICT DO UPDATE SET etag = excluded.etag, cursor = excluded.cursor, complete = excluded.complete,
      game_count = excluded.game_count, fetched_at = excluded.fetched_at`);

  return {
    list(userId: number): Account[] {
      return (list.all(userId) as ListRow[]).map((row) => ({
        id: row.id,
        source: row.source,
        username: row.username,
        verified: row.verified_at !== null,
        lastSyncedAt: row.last_synced_at,
        gameCount: row.game_count,
        variantCount: row.variant_count,
        job: row.status && {
          status: row.status, done: row.done, total: row.total, unit: row.unit, added: row.added, error: row.error,
        },
      }));
    },
    find: (id: number) => byId.get(id) as AccountRow | undefined,
    /** Finds the account or creates it. */
    link(userId: number, source: Source, username: string): AccountRow {
      if (!byName.get(userId, source, username)) create(userId, source, username);
      return byName.get(userId, source, username) as AccountRow;
    },
    unlink: (id: number) => void db.prepare("DELETE FROM linked_accounts WHERE id = ?").run(id),
    markVerified: (id: number) => void db.prepare("UPDATE linked_accounts SET verified_at = ? WHERE id = ?").run(Date.now(), id),
    markSynced: (id: number) => void db.prepare("UPDATE linked_accounts SET last_synced_at = ? WHERE id = ?").run(Date.now(), id),
    markChanged: (id: number) => void db.prepare("UPDATE linked_accounts SET data_version = data_version + 1 WHERE id = ?").run(id),

    checkpoint(accountId: number, resource: string): SavedCheckpoint | undefined {
      const row = readCheckpoint.get(accountId, resource) as (Omit<SavedCheckpoint, "complete"> & { complete: number }) | undefined;
      return row && { ...row, complete: row.complete === 1 };
    },
    saveCheckpoint(accountId: number, checkpoint: Checkpoint) {
      writeCheckpoint.run({
        accountId,
        resource: checkpoint.resource,
        etag: checkpoint.etag ?? null,
        cursor: checkpoint.cursor ?? null,
        complete: checkpoint.complete ? 1 : 0,
        gameCount: checkpoint.gameCount ?? null,
        fetchedAt: Date.now(),
      });
    },
  };
}
export type AccountRepository = ReturnType<typeof createAccountRepository>;
