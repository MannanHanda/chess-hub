import { openDatabase } from "./connect.ts";
import { databaseVersion, migrate } from "./migrate.ts";

const db = openDatabase();
const applied = migrate(db);
console.log(
  applied.length > 0 ? `Applied: ${applied.join(", ")}` : "Nothing to apply.",
  `Database is at version ${databaseVersion(db)}.`,
);
db.close();
