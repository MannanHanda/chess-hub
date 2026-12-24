import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";
import Database from "better-sqlite3";
import type { Db } from "../db/connect.ts";

export const KEEP_DAYS = 7;
const MOST = 20; // each new version makes a backup too, so there can be several in a day
const pattern = /^chess-hub-\d{4}-\d{2}-\d{2}T\d{6}\.db\.gz$/;
const nameFor = (at: number) => `chess-hub-${new Date(at).toISOString().slice(0, 19).replaceAll(":", "")}.db.gz`;
const listBackups = (folder: string) => (existsSync(folder) ? readdirSync(folder).filter((name) => pattern.test(name)).sort() : []);
export const newestBackup = (folder: string): string | null => {
  const newest = listBackups(folder).at(-1);
  return newest ? join(folder, newest) : null;
};
export const lastBackupAt = (folder: string): number | null => {
  const newest = newestBackup(folder);
  return newest ? statSync(newest).mtimeMs : null;
};

function check(file: string): number {
  const copy = new Database(file, { readonly: true });
  try {
    const answer = copy.pragma("quick_check", { simple: true });
    if (answer !== "ok") throw new Error(`The copy is damaged: ${String(answer)}`);
    return copy.prepare("SELECT COUNT(*) FROM games").pluck().get() as number;
  } finally { copy.close(); }
}

/**
 * Makes one compressed copy and deletes those over a week old, as the privacy page promises. SQLite's own backup is used because
 * copying the file by hand while the app is writing can give a broken copy.
 */
export async function backUp(db: Db, folder: string, now: number): Promise<{ file: string; games: number }> {
  mkdirSync(folder, { recursive: true });
  const name = nameFor(now);
  const plain = join(folder, `${name}.copying`);
  const packed = join(folder, `${name}.packing`);
  try {
    await db.backup(plain);
    const games = check(plain);
    await pipeline(createReadStream(plain), createGzip({ level: 4 }), createWriteStream(packed));
    renameSync(packed, join(folder, name)); // it only gets its real name once it is whole
    // Names sort by date, so everything before this one is too old.
    const oldest = nameFor(now - KEEP_DAYS * 86_400_000);
    const all = listBackups(folder);
    all.forEach((old, index) => { if (old < oldest || index < all.length - MOST) rmSync(join(folder, old)); });
    return { file: join(folder, name), games };
  } finally {
    for (const leftover of [plain, `${plain}-wal`, `${plain}-shm`, packed]) rmSync(leftover, { force: true });
  }
}

/** Unpacks a backup beside the live database, never over it, and checks it. */
export async function restore(backup: string, target: string): Promise<number> {
  if (existsSync(target)) throw new Error(`${target} already exists. Move it first, so nothing is lost`);
  await pipeline(createReadStream(backup), createGunzip(), createWriteStream(target, { flags: "wx" }));
  return check(target);
}
