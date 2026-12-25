import type { Account } from "@chess-hub/shared";

/** How many games each account had when the page last asked for everything. */
export type Counts = ReadonlyMap<number, number>;
export const countsOf = (accounts: Account[]): Counts => new Map(accounts.map(({ id, gameCount }) => [id, gameCount]));

/**
 * Whether enough has changed to ask for everything again. That takes real work, so while games
 * are arriving it is only worth it each time their number doubles. A new player sees their first
 * stats after one month of games, not after ten years of them.
 */
export function worthRefreshing(before: Counts, accounts: Account[]): boolean {
  if (accounts.length !== before.size) return true;
  return accounts.some(({ id, gameCount, job }) => {
    const had = before.get(id);
    return had === undefined || (gameCount !== had && (job?.status !== "running" || gameCount >= had * 2));
  });
}
