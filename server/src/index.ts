import { resolve } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { createApp } from "./app.ts";
import { createSignIn } from "./auth/sign-in.ts";
import { readConfig } from "./config.ts";
import { openDatabase } from "./db/connect.ts";
import { migrate } from "./db/migrate.ts";
import { startHousekeeping } from "./ops/housekeeping.ts";
import { replayOldGames } from "./openings/service.ts";
import { createSites } from "./sources/index.ts";
import { createVideoService } from "./videos/service.ts";

const config = readConfig();
const db = openDatabase();
migrate(db);
const videos = createVideoService({ db, apiKey: config.youtubeKey });
const { app, runner, logError } = createApp({
  db, ...createSites(config), appOrigin: config.appOrigin, ownerEmail: config.ownerEmail, trustProxy: config.trustProxy, backupFolder: config.backupFolder,
  signIn: config.signIn && createSignIn(db, config.appOrigin, config.signIn), videos, chatSettings: config.chat,
  pagesFolder: config.sendPages ? resolve(import.meta.dirname, "../../client/dist") : null,
  claude: config.chat.apiKey ? new Anthropic({ apiKey: config.chat.apiKey, timeout: 60_000 }) : null,
});

// 127.0.0.1 means only this computer can reach the server. Online, Caddy runs beside it and passes requests on.
const server = app.listen(config.port, "127.0.0.1", (error) => {
  if (error) {
    console.error(`Could not start on port ${config.port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Server ready on http://127.0.0.1:${config.port}`);
  runner.start();
  startHousekeeping({ db, backupFolder: config.backupFolder, backupContainer: config.backupContainer, forgetVideos: () => void videos.forgetOld(), logError });
  replayOldGames(db)
    .then((count) => count > 0 && console.log(`Played through ${count} saved games again`))
    .catch((error) => console.error("Could not play through saved games", error));
});

// Nobody caught this one, so we can't know what state we're in. Write it down and let the host restart us.
process.on("uncaughtException", (error) => { logError("Outside any request", error); process.exit(1); });

// The host asks us to stop, for a new version or a restart. Finish what is being sent, then go.
// An import that is cut off carries on from its last saved step.
process.on("SIGTERM", () => {
  server.close(() => { db.close(); process.exit(0); });
  setTimeout(() => process.exit(0), 8_000).unref();
});
