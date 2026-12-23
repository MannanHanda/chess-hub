import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { openDatabase, type Db } from "./connect.ts";
import { databaseVersion, migrate } from "./migrate.ts";

let db: Db;
let folder: string;

beforeEach(() => {
  db = openDatabase(":memory:");
  folder = mkdtempSync(join(tmpdir(), "chess-hub-"));
});
afterEach(() => {
  db.close();
  rmSync(folder, { recursive: true });
});

test("the real migrations create the users table", () => {
  migrate(db);
  db.prepare("INSERT INTO users (display_name) VALUES (?)").run("Test Player");
  const user = db.prepare("SELECT display_name, timezone FROM users").get();
  expect(user).toEqual({ display_name: "Test Player", timezone: "Europe/London" });
});

test("running migrations twice applies nothing the second time", () => {
  expect(migrate(db).length).toBeGreaterThan(0);
  expect(migrate(db)).toEqual([]);
});

test("a broken migration leaves the database as it was", () => {
  writeFileSync(join(folder, "001_ok.sql"), "CREATE TABLE a (id INTEGER);");
  writeFileSync(join(folder, "002_bad.sql"), "CREATE TABLE b (id INTEGER); NOT SQL;");
  expect(() => migrate(db, folder)).toThrow();
  expect(databaseVersion(db)).toBe(1);
  expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'b'").get()).toBeUndefined();
});

test("a gap in the numbering is refused", () => {
  writeFileSync(join(folder, "002_late.sql"), "CREATE TABLE a (id INTEGER);");
  expect(() => migrate(db, folder)).toThrow(/out of order/);
});
