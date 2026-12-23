import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";
import { openDatabase } from "./db/connect.ts";
import { migrate } from "./db/migrate.ts";
import { renameOldGames } from "./openings/service.ts";
import { createSites } from "./sources/index.ts";

const config = readConfig();
const db = openDatabase();
migrate(db);
const { app, runner } = createApp({ db, ...createSites(config), appOrigin: config.appOrigin });

// 127.0.0.1 means only this computer can reach the server during development.
app.listen(config.port, "127.0.0.1", (error) => {
  if (error) {
    console.error(`Could not start on port ${config.port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Server ready on http://127.0.0.1:${config.port}`);
  runner.start();
  renameOldGames(db)
    .then((count) => count > 0 && console.log(`Named the openings of ${count} saved games`))
    .catch((error) => console.error("Could not name openings", error));
});
