import { buildReport, gameFilterSchema, startOfDay, type StatGame, type StatsReport } from "@chess-hub/shared";
import { Router } from "express";
import type { Db } from "../db/connect.ts";
import { currentUser } from "../http/user.ts";
import { createCache } from "./cache.ts";
import type { StatsRepository } from "./repository.ts";

export function statsRoutes({ db, stats }: { db: Db; stats: StatsRepository }) {
  const router = Router();
  // The version is part of the key, so new games simply miss the cache. Nothing to clear.
  const histories = createCache<StatGame[]>(5);
  const reports = createCache<StatsReport>(100);

  router.get("/", (request, response) => {
    const filter = gameFilterSchema.parse(request.query);
    const user = currentUser(db, request);
    const key = `${user.id}|${user.timezone}|${stats.version(user)}`;
    response.json(reports(`${key}|${JSON.stringify(filter)}`, () => buildReport({
      history: histories(key, () => stats.history(user)),
      periodStart: filter.from ? startOfDay(filter.from, user.timezone) : null,
      ...stats.choose(user, filter),
    })));
  });
  return router;
}
