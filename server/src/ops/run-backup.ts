import { resolve } from "node:path";
import { openDatabase } from "../db/connect.ts";
import { backUp, restore } from "./backup.ts";

// npm run db:backup                      makes a copy now
// npm run db:restore -- <file.db.gz>     unpacks one to data/restored.db
const [task, file] = process.argv.slice(2);
const root = resolve(import.meta.dirname, "../../..");
if (task === "restore") {
  if (!file) throw new Error("Say which backup: npm run db:restore -- data/backups/<name>.db.gz");
  const target = resolve(root, "data/restored.db");
  console.log(`Restored ${await restore(resolve(root, file), target)} games to ${target}.\nTo use it, stop the app and set DATABASE_PATH=../data/restored.db in .env.`);
} else {
  const db = openDatabase();
  const made = await backUp(db, resolve(root, process.env.BACKUP_FOLDER || "data/backups"), Date.now());
  console.log(`Backed up ${made.games} games to ${made.file}`);
  db.close();
}
