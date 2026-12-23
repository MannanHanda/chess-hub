import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Db } from "./connect.ts";

const defaultFolder = fileURLToPath(new URL("../../migrations/", import.meta.url));

/** The newest migration applied. SQLite stores this number inside the file. */
export function databaseVersion(db: Db): number {
  return db.pragma("user_version", { simple: true }) as number;
}

/**
 * Applies every migration newer than the database's version, in order.
 * Files are named 001_something.sql, 002_something.sql and so on.
 * Each one runs in a transaction, so a broken file changes nothing.
 */
export function migrate(db: Db, folder = defaultFolder): string[] {
  const files = readdirSync(folder)
    .filter((name) => name.endsWith(".sql"))
    .sort();

  files.forEach((name, index) => {
    if (Number(name.slice(0, 3)) !== index + 1) {
      throw new Error(`Migration ${name} is out of order: expected number ${index + 1}`);
    }
  });

  const pending = files.slice(databaseVersion(db));
  for (const name of pending) {
    const sql = readFileSync(join(folder, name), "utf8");
    db.transaction(() => {
      db.exec(sql);
      db.pragma(`user_version = ${Number(name.slice(0, 3))}`);
    })();
  }
  return pending;
}
