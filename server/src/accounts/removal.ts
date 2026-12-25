import type { Db } from "../db/connect.ts";
import { breathe } from "../http/turns.ts";

/** A twentieth of a second's work or so. */
const GAMES_AT_ONCE = 250;

/**
 * Removes a linked account and all its games. Deleting 13,000 games in one go held every
 * other request up for over a second, so they go a few at a time.
 */
export function createRemoval(db: Db) {
  // First of all, forget how far the import got. If we are cut off part-way, the account is
  // still there with some games missing, and the next check for new games reads them all again.
  // It also stops an import that is running now, which looks for its job before each save.
  const start = db.transaction((accountId: number) => {
    db.prepare("DELETE FROM sync_jobs WHERE account_id = ?").run(accountId);
    db.prepare("DELETE FROM sync_state WHERE account_id = ?").run(accountId);
  });
  // In the order they were saved: neighbours share pages of the file, which makes this three times quicker.
  const numbers = db.prepare("SELECT id FROM games WHERE account_id = ? ORDER BY id").pluck();
  // The + keeps SQLite on the range of numbers, instead of looking through the whole account each time.
  const someGames = db.prepare("DELETE FROM games WHERE id BETWEEN ? AND ? AND +account_id = ?");
  const account = db.prepare("DELETE FROM linked_accounts WHERE id = ?"); // takes any last games with it

  return async (accountId: number, { overwrite = false } = {}) => {
    /** With "overwrite", freed space is filled with zeros, so the games can't be read back out of the file. */
    const run = (work: () => unknown) => {
      if (!overwrite) return work();
      db.pragma("secure_delete = ON");
      try { return work(); } finally { db.pragma("secure_delete = OFF"); }
    };
    start(accountId);
    const games = numbers.all(accountId) as number[];
    for (let at = 0; at < games.length; at += GAMES_AT_ONCE) {
      run(() => someGames.run(games[at], games[Math.min(at + GAMES_AT_ONCE, games.length) - 1], accountId));
      await breathe();
    }
    run(() => account.run(accountId));
  };
}
export type RemoveAccount = ReturnType<typeof createRemoval>;
