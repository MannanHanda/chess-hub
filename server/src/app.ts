import express from "express";
import type { Health } from "@chess-hub/shared";
import { createAccountRepository } from "./accounts/repository.ts";
import { accountRoutes } from "./accounts/routes.ts";
import { lichessLogin } from "./auth/lichess.ts";
import type { Db } from "./db/connect.ts";
import { databaseVersion } from "./db/migrate.ts";
import { createGameRepository } from "./games/repository.ts";
import { gameRoutes } from "./games/routes.ts";
import { handleErrors } from "./http/errors.ts";
import type { Sites } from "./sources/index.ts";
import { createStatsRepository } from "./stats/repository.ts";
import { statsRoutes } from "./stats/routes.ts";
import { createJobQueue } from "./sync/jobs.ts";
import { createSyncRunner } from "./sync/runner.ts";

interface Outside extends Sites { db: Db; appOrigin: string }

/**
 * Connects the parts and builds the server without starting it. Everything from the
 * outside world is passed in, so tests can hand over pretend chess sites.
 */
export function createApp({ db, sources, lichessClient, appOrigin }: Outside) {
  const accounts = createAccountRepository(db);
  const games = createGameRepository(db);
  const jobs = createJobQueue(db);
  const runner = createSyncRunner({ db, accounts, games, jobs, sources });

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json());

  app.get("/api/health", (_request, response) => {
    const health: Health = { status: "ok", databaseVersion: databaseVersion(db) };
    response.json(health);
  });
  app.use("/api/accounts", accountRoutes({ db, accounts, jobs, runner, sources }));
  app.use("/api/auth/lichess", lichessLogin({ db, accounts, jobs, runner, client: lichessClient, appOrigin }));
  app.use("/api/games", gameRoutes({ db, games }));

  app.use("/api/stats", statsRoutes({ db, stats: createStatsRepository(db) }));

  app.use("/api", (_request, response) => {
    response.status(404).json({ error: "No such address" });
  });
  app.use(handleErrors);

  return { app, runner };
}
