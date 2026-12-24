import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { expect, test } from "vitest";
import { readConfig } from "../config.ts";
import { openDatabase } from "../db/connect.ts";
import { migrate } from "../db/migrate.ts";
import { backUp, KEEP_DAYS, restore } from "./backup.ts";
import { copyToAzure, lastCopied } from "./offsite.ts";
import { startTestServer } from "../testing/test-server.ts";

test("a backup can be restored, never overwrites, and those over a week old go", async () => {
  const folder = mkdtempSync(join(tmpdir(), "chess-hub-backup-"));
  const db = openDatabase(join(folder, "live.db"));
  try {
    migrate(db);
    db.prepare("INSERT INTO users (display_name) VALUES ('Ann')").run();
    writeFileSync(join(folder, "my-notes.txt"), "keep");
    let newest = "";
    for (let day = 1; day <= KEEP_DAYS + 3; day++) newest = (await backUp(db, folder, Date.UTC(2026, 11, day))).file;
    db.prepare("DELETE FROM users").run();

    const target = join(folder, "restored.db");
    await restore(newest, target);
    const copy = new Database(target, { readonly: true });
    expect(copy.prepare("SELECT display_name FROM users").pluck().all()).toEqual(["Ann"]);
    copy.close();
    await expect(restore(newest, target)).rejects.toThrow("already exists");

    const files = readdirSync(folder);
    expect(files.filter((name) => name.endsWith(".gz"))).toHaveLength(KEEP_DAYS + 1);
    expect(files.some((name) => /copying|packing/.test(name))).toBe(false);
    expect(existsSync(join(folder, "my-notes.txt"))).toBe(true);
  } finally { db.close(); rmSync(folder, { recursive: true }); }
});

test("a backup is copied to Azure with the server's own identity, and a failure is not marked as done", async () => {
  const folder = mkdtempSync(join(tmpdir(), "chess-hub-azure-"));
  const file = join(folder, "chess-hub-2026-12-24T030000.db.gz");
  writeFileSync(file, "the backup");
  const sent: { url: string; init: RequestInit }[] = [];
  const azure = (status: number) => (async (input, init) => {
    sent.push({ url: String(input), init: init! });
    return String(input).startsWith("http://169.254.169.254/") ? Response.json({ access_token: "pass" }) : new Response(null, { status });
  }) as typeof fetch;
  try {
    await expect(copyToAzure(file, folder, "https://test.blob.core.windows.net/backups", azure(403))).rejects.toThrow("403");
    expect(lastCopied(folder)).toBeNull();
    await copyToAzure(file, folder, "https://test.blob.core.windows.net/backups", azure(201));
    expect(lastCopied(folder)).toBe("chess-hub-2026-12-24T030000.db.gz");
    const { url, init } = sent.at(-1)!;
    expect(url).toBe("https://test.blob.core.windows.net/backups/chess-hub-2026-12-24T030000.db.gz");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer pass");
    expect(await (init.body as Blob).text()).toBe("the backup");
    expect(() => readConfig({ BACKUP_CONTAINER_URL: "https://evil.example/backups" })).toThrow("blob.core.windows.net");
  } finally { rmSync(folder, { recursive: true }); }
});

test("the built pages are sent, and a missing file isn't answered with a page", async () => {
  const folder = mkdtempSync(join(tmpdir(), "chess-hub-pages-"));
  mkdirSync(join(folder, "assets"));
  writeFileSync(join(folder, "index.html"), "<p>the app</p>");
  writeFileSync(join(folder, "assets", "a-123.js"), "1");
  const server = await startTestServer({ pagesFolder: folder });
  try {
    for (const path of ["/", "/games/12", "/places"]) expect((await server.call(path)).headers.get("content-type"), path).toContain("text/html");
    expect((await server.call("/")).headers.get("cache-control")).toBe("private, no-cache");
    expect((await server.call("/assets/a-123.js")).headers.get("cache-control")).toContain("immutable");
    for (const path of ["/assets/old-1.js", "/.env", "/..%2f..%2f.env", "/api/nope"]) expect((await server.call(path)).status, path).toBeGreaterThanOrEqual(400);
  } finally { server.stop(); rmSync(folder, { recursive: true }); }
});
