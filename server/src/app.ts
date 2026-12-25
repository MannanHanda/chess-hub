import type Anthropic from "@anthropic-ai/sdk";
import express from "express";
import type { Health } from "@chess-hub/shared";
import { createRemoval } from "./accounts/removal.ts";
import { createAccountRepository } from "./accounts/repository.ts";
import { accountRoutes } from "./accounts/routes.ts";
import { lichessLogin } from "./auth/lichess.ts";
import type { SignIn } from "./auth/sign-in.ts";
import { chatRoutes } from "./chat/routes.ts";
import { createChat } from "./chat/service.ts";
import type { ToolContext } from "./chat/tools.ts";
import { dashboardRoutes } from "./dashboards/routes.ts";
import type { Db } from "./db/connect.ts";
import { databaseVersion } from "./db/migrate.ts";
import { createGameRepository } from "./games/repository.ts";
import { gameRoutes } from "./games/routes.ts";
import { handleErrors } from "./http/errors.ts";
import { createLimits, safeHeaders, sameSiteOnly } from "./http/guards.ts";
import { builtPages } from "./http/pages.ts";
import { homeRoutes } from "./home/routes.ts";
import { eventsFrom } from "./tournaments/board-events.ts";
import { takeTurns } from "./http/turns.ts";
import { identify, requireSignIn } from "./http/user.ts";
import { meRoutes } from "./me/routes.ts";
import { createErrorLog } from "./ops/errors.ts";
import { ownerRoutes } from "./ops/routes.ts";
import { createPlaceRepository } from "./places/repository.ts";
import { placeRoutes } from "./places/routes.ts";
import type { Sites } from "./sources/index.ts";
import { createPositionRepository } from "./positions/repository.ts";
import { positionRoutes } from "./positions/routes.ts";
import { createStatsRepository } from "./stats/repository.ts";
import { statsRoutes } from "./stats/routes.ts";
import { createStatsService } from "./stats/service.ts";
import { createJobQueue } from "./sync/jobs.ts";
import { createSyncRunner } from "./sync/runner.ts";
import { createPuzzleRepository } from "./puzzles/repository.ts";
import { puzzleRoutes } from "./puzzles/routes.ts";
import type { VideoService } from "./videos/service.ts";

interface Outside extends Sites {
  db: Db;
  appOrigin: string;
  /** Null when there is no AI key. The rest of the app doesn't notice. */
  claude: Anthropic | null;
  chatSettings: { model: string; dailyLimit: number };
  videos: VideoService;
  /** Null on your own computer without a Google key: everyone there is the one local user. */
  signIn: SignIn | null;
  ownerEmail: string;
  /** How many proxies sit in front of us. Trusting too many lets people fake their address. */
  trustProxy?: number;
  backupFolder?: string | null;
  /** Where the built pages are. Null during development, when Vite sends them. */
  pagesFolder?: string | null;
  now?: () => number;
}

/**
 * Connects the parts and builds the server without starting it. Everything from the
 * outside world is passed in, so tests can hand over pretend chess sites.
 */
export function createApp({ db, sources, lichessClient, appOrigin, claude, chatSettings, videos, signIn, ownerEmail, trustProxy = 0, backupFolder = null, pagesFolder = null, now = Date.now }: Outside) {
  const accounts = createAccountRepository(db);
  const removeAccount = createRemoval(db);
  const games = createGameRepository(db);
  const jobs = createJobQueue(db);
  const histories = createStatsRepository(db);
  const stats = createStatsService(histories);
  const places = createPlaceRepository(db, now);
  const tools: ToolContext = { stats, games, videos, places, now };
  const chat = createChat({ db, client: claude, ...chatSettings, tools });
  const runner = createSyncRunner({ db, accounts, games, jobs, sources });

  const logError = createErrorLog(db, now);

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", trustProxy);
  app.use(safeHeaders, sameSiteOnly(appOrigin));
  app.get("/api/health", (_request, response) => {
    const health: Health = { status: "ok", databaseVersion: databaseVersion(db) };
    response.json(health);
  });

  const limits = createLimits();
  const who = identify({ db, signIn, ownerEmail, now });
  app.use("/api/auth/lichess", limits.signIn, who, lichessLogin({ db, accounts, jobs, runner, client: lichessClient, appOrigin }));
  // The sign-in library reads the request itself, so it has to come before express.json().
  if (signIn) app.all("/api/auth/*splat", limits.signIn, signIn.handler);

  // From here on every request is identified, counted, and refused unless signed in.
  app.use("/api", who, limits.everything, requireSignIn, express.json());
  app.use("/api/me", meRoutes({ db, removeAccount, signInNeeded: signIn !== null, limits }));
  app.post("/api/accounts", limits.linking);
  app.use("/api/accounts", accountRoutes({ accounts, removeAccount, jobs, runner, sources }));
  app.use("/api/games", gameRoutes({ games }));
  app.use("/api/puzzles", puzzleRoutes({ puzzles: createPuzzleRepository(db, games, now) }));
  const turns = takeTurns(); // one queue for everything that reads a whole history
  app.use("/api/stats", turns, statsRoutes({ stats }));
  app.use("/api/positions", positionRoutes({ positions: createPositionRepository(db, games, histories.version), turns }));
  app.get("/api/events", (_request, response) => void response.json(eventsFrom(now()))); // for the tour, before anyone signs in
  app.use("/api/home", turns, homeRoutes({ games, stats, lichessClient, now }));
  app.post("/api/chat", limits.chat);
  app.use("/api/chat", turns, chatRoutes({ chat, stats, now }));
  app.use("/api/places", placeRoutes({ places, limits, appOrigin, now }));
  app.use("/api/dashboards", turns, dashboardRoutes({ db, tools }));
  app.use("/api/owner", ownerRoutes({ db, backupFolder, now }));

  app.use("/api", (_request, response) => {
    response.status(404).json({ error: "No such address" });
  });
  if (pagesFolder) app.use(builtPages(pagesFolder));
  app.use(handleErrors(logError));

  return { app, runner, logError };
}
