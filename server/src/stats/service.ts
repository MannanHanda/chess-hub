import { buildReport, startOfDay, yearStory, type GameFilter, type StatGame, type StatsReport, type YearStory } from "@chess-hub/shared";
import type { User } from "../http/user.ts";
import { createCache } from "./cache.ts";
import type { StatsRepository } from "./repository.ts";

/** Ten players with 15,000 games each, or a hundred and fifty with 1,000. About 110 MB of the 600 the server has. */
const GAMES_IN_MEMORY = 150_000;

/** Every number in the app comes from here, whether the stats page or the chat asks. */
export function createStatsService(stats: StatsRepository) {
  // The version is part of the key, so new games simply miss the cache. Nothing to clear.
  const histories = createCache<StatGame[]>(GAMES_IN_MEMORY, (games) => 1 + games.length);
  const reports = createCache<StatsReport>(100);
  const years = createCache<YearStory | null>(50);
  const keyFor = (user: User) => `${user.id}|${user.timezone}|${stats.version(user)}`;
  return {
    /** Every game the stats can use. Shared, so never change it. */
    history: (user: User): readonly StatGame[] => histories(keyFor(user), () => stats.history(user)),
    year: (user: User, year: number): YearStory | null =>
      years(`${keyFor(user)}|${year}`, () => yearStory(histories(keyFor(user), () => stats.history(user)), year, user.timezone)),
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
