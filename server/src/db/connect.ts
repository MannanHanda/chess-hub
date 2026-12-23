import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { localClock } from "@chess-hub/shared";
import Database from "better-sqlite3";

const serverFolder = fileURLToPath(new URL("../../", import.meta.url));

export type Db = Database.Database;

/** Opens the database file, creating it if needed. Pass ":memory:" in tests. */
export function openDatabase(
  path = process.env.DATABASE_PATH ?? "../data/chess-hub.db",
): Db {
  const file = path === ":memory:" ? path : resolve(serverFolder, path);
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });

  const db = new Database(file);
  db.pragma("journal_mode = WAL"); // reading and writing can overlap
  db.pragma("foreign_keys = ON"); // SQLite ignores foreign keys unless asked

  // SQLite can't work in someone's time zone, so queries borrow our own function for it.
  const clocks = new Map<string, ReturnType<typeof localClock>>();
  db.function("local_hour", { deterministic: true }, (at: unknown, timezone: unknown) => {
    const zone = String(timezone);
    if (!clocks.has(zone)) clocks.set(zone, localClock(zone));
    return clocks.get(zone)!(Number(at)).hour;
  });
  return db;
}
