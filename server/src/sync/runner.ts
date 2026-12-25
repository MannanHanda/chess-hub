import type { Source } from "@chess-hub/shared";
import type { AccountRepository } from "../accounts/repository.ts";
import type { Db } from "../db/connect.ts";
import type { GameRepository } from "../games/repository.ts";
import { replayImported, type ReplayedGame } from "../openings/service.ts";
import { SourceError, type GameSource, type SyncStep } from "../sources/types.ts";
import type { Job, JobQueue } from "./jobs.ts";

interface Parts {
  db: Db;
  accounts: AccountRepository;
  games: GameRepository;
  jobs: JobQueue;
  sources: Record<Source, GameSource>;
}

/**
 * Works through the import queue. Each site has its own lane: one import at a time
 * within a site, while different sites run side by side.
 */
export function createSyncRunner({ db, accounts, games, jobs, sources }: Parts) {
  const lanes = new Map<Source, Promise<void>>();

  /** Saves one step whole or not at all. Returns false if the account has been removed. */
  const saveStep = db.transaction((job: Job, step: SyncStep & { games: ReplayedGame[] }): boolean => {
    const account = accounts.find(job.accountId);
    if (!account || !jobs.exists(job.id)) return false;
    const added = games.saveNew(account, step.games);
    if (step.checkpoint) accounts.saveCheckpoint(account.id, step.checkpoint);
    if (added > 0) accounts.markChanged(account.id);
    jobs.progress(job.id, step.progress, added);
    return true;
  });

  async function run(source: GameSource, job: Job) {
    const account = accounts.find(job.accountId);
    if (!account) return;
    try {
      const steps = source.sync({
        username: account.username,
        full: job.full,
        checkpoint: (resource) => accounts.checkpoint(account.id, resource),
      });
      for await (const step of steps) {
        const fresh = await replayImported(games.onlyNew(account, step.games));
        if (!saveStep(job, { ...step, games: fresh })) return;
        // Let waiting web requests in between steps, so the site stays responsive.
        await new Promise((next) => setImmediate(next));
      }
      accounts.markSynced(account.id);
      jobs.finish(job.id, null);
    } catch (error) {
      if (!(error instanceof SourceError)) console.error(`Import ${job.id} failed`, error);
      jobs.finish(job.id, error instanceof SourceError ? error.message : "The import stopped unexpectedly. Try again.");
    }
  }

  async function drain(source: GameSource) {
    for (let job = jobs.claim(source.id); job; job = jobs.claim(source.id)) await run(source, job);
  }

  /** Starts any lane that has work and isn't already running. */
  function wake() {
    for (const source of Object.values(sources)) {
      if (lanes.has(source.id)) continue;
      lanes.set(source.id, drain(source)
        // Only the database itself failing gets here. Left alone, it would bring the whole server down.
        .catch((error: unknown) => console.error(`The ${source.name} imports stopped`, error))
        .finally(() => lanes.delete(source.id)));
    }
  }

  return {
    wake,
    start() {
      jobs.recover();
      wake();
    },
    /** Resolves when nothing is running. For tests. */
    async idle() {
      while (lanes.size > 0) await Promise.all(lanes.values());
    },
  };
}
export type SyncRunner = ReturnType<typeof createSyncRunner>;
