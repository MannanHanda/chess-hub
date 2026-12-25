import type { Db } from "../db/connect.ts";
import { breathe } from "../http/turns.ts";

/** A twentieth of a second's work or so. */
const GAMES_AT_ONCE = 250;
const POSITIONS_AT_ONCE = 10_000;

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
  // The remembered positions go before the games. Marking the games first means that if we are
  // cut off, the next start goes through whatever is left again and puts their positions back.
  const mark = db.prepare("UPDATE games SET opening_version = 0 WHERE id BETWEEN ? AND ? AND +account_id = ?");
  const lastOfNext = db.prepare(`SELECT position, game_id AS game FROM game_positions WHERE account_id = ? ORDER BY position, game_id LIMIT 1 OFFSET ${POSITIONS_AT_ONCE}`);
  type Edge = { position: number; game: number } | undefined;
  const somePositions = db.prepare("DELETE FROM game_positions WHERE account_id = ? AND (position, game_id) <= (?, ?)");
  const lastPositions = db.prepare("DELETE FROM game_positions WHERE account_id = ?");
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
    const inSteps = async (size: number, step: (first: number, last: number) => unknown) => {
      for (let at = 0; at < games.length; at += size) {
        step(games[at]!, games[Math.min(at + size, games.length) - 1]!);
        await breathe();
      }
    };
    await inSteps(4 * GAMES_AT_ONCE, (first, last) => mark.run(first, last, accountId));
    for (let next = lastOfNext.get(accountId) as Edge; next; next = lastOfNext.get(accountId) as Edge) {
      run(() => somePositions.run(accountId, next!.position, next!.game));
      await breathe();
    }
    run(() => lastPositions.run(accountId)); // every one of them, before any game goes: a position without its game would still be counted
    await inSteps(GAMES_AT_ONCE, (first, last) => run(() => someGames.run(first, last, accountId)));
    run(() => account.run(accountId));
  };
}
export type RemoveAccount = ReturnType<typeof createRemoval>;
