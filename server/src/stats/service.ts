import { buildReport, startOfDay, type GameFilter, type StatGame, type StatsReport } from "@chess-hub/shared";
import type { User } from "../http/user.ts";
import { createCache } from "./cache.ts";
import type { StatsRepository } from "./repository.ts";

/** Every number in the app comes from here, whether the stats page or the chat asks. */
export function createStatsService(stats: StatsRepository) {
  // The version is part of the key, so new games simply miss the cache. Nothing to clear.
  const histories = createCache<StatGame[]>(5);
  const reports = createCache<StatsReport>(100);
  const keyFor = (user: User) => `${user.id}|${user.timezone}|${stats.version(user)}`;
  return {
    /** Every game the stats can use. Shared, so never change it. */
    history: (user: User): readonly StatGame[] => histories(keyFor(user), () => stats.history(user)),
    report(user: User, filter: GameFilter): StatsReport {
      const key = keyFor(user);
      return reports(`${key}|${JSON.stringify(filter)}`, () => buildReport({
        history: histories(key, () => stats.history(user)),
        periodStart: filter.from ? startOfDay(filter.from, user.timezone) : null,
        ...stats.choose(user, filter),
      }));
    },
  };
}
export type StatsService = ReturnType<typeof createStatsService>;
