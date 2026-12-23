import { createApp } from "./app.ts";
import { openDatabase } from "./db/connect.ts";
import { migrate } from "./db/migrate.ts";

const port = Number(process.env.PORT ?? 3001);
const db = openDatabase();
migrate(db);

// 127.0.0.1 means only this computer can reach the server during development.
createApp(db).listen(port, "127.0.0.1", (error) => {
  if (error) {
    console.error(`Could not start on port ${port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Server ready on http://127.0.0.1:${port}`);
});
