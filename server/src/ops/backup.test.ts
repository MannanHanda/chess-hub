import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { expect, test } from "vitest";
import { openDatabase } from "../db/connect.ts";
import { migrate } from "../db/migrate.ts";
import { backUp, KEEP_BACKUPS, restore } from "./backup.ts";

test("a backup can be restored, never overwrites, and only the newest are kept", async () => {
  const folder = mkdtempSync(join(tmpdir(), "chess-hub-backup-"));
  const db = openDatabase(join(folder, "live.db"));
  try {
    migrate(db);
    db.prepare("INSERT INTO users (display_name) VALUES ('Ann')").run();
    writeFileSync(join(folder, "my-notes.txt"), "keep");
    let newest = "";
    for (let day = 1; day <= KEEP_BACKUPS + 2; day++) newest = (await backUp(db, folder, Date.UTC(2026, 11, day))).file;
    db.prepare("DELETE FROM users").run();

    const target = join(folder, "restored.db");
    await restore(newest, target);
    const copy = new Database(target, { readonly: true });
    expect(copy.prepare("SELECT display_name FROM users").pluck().all()).toEqual(["Ann"]);
    copy.close();
    await expect(restore(newest, target)).rejects.toThrow("already exists");

    const files = readdirSync(folder);
    expect(files.filter((name) => name.endsWith(".gz"))).toHaveLength(KEEP_BACKUPS);
    expect(files.some((name) => /copying|packing/.test(name))).toBe(false);
    expect(existsSync(join(folder, "my-notes.txt"))).toBe(true);
  } finally { db.close(); rmSync(folder, { recursive: true }); }
});
