import type { Db } from "../db/connect.ts";
import { backUp, lastBackupAt, newestBackup } from "./backup.ts";
import type { ErrorLog } from "./errors.ts";
import { copyToAzure, lastCopied } from "./offsite.ts";

const DAY = 86_400_000;

/** Throws away what we promised not to keep. The privacy page repeats these numbers. */
export function forgetOldThings(db: Db, now: number) {
  db.prepare("UPDATE ai_usage SET question = NULL, rejected = NULL WHERE created_at < ? AND (question IS NOT NULL OR rejected IS NOT NULL)").run(now - 90 * DAY);
  db.prepare("DELETE FROM visits WHERE day < ?").run(new Date(now - 180 * DAY).toISOString().slice(0, 10));
  db.prepare("DELETE FROM errors WHERE created_at < ?").run(now - 30 * DAY);
  db.prepare("DELETE FROM oauth_attempts WHERE created_at < ?").run(now - DAY);
  const today = new Date(now).toISOString();
  db.prepare('DELETE FROM auth_sessions WHERE "expiresAt" < ?').run(today);
  db.prepare('DELETE FROM auth_verifications WHERE "expiresAt" < ?').run(today);
}

/** Looks once an hour, so a server that restarts often still gets its daily backup. */
export function startHousekeeping({ db, backupFolder, backupContainer, forgetVideos, logError }: { db: Db; backupFolder: string | null; backupContainer: string | null; forgetVideos: () => void; logError: ErrorLog }) {
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    try {
      forgetOldThings(db, Date.now());
      forgetVideos();
      if (backupFolder && Date.now() - (lastBackupAt(backupFolder) ?? 0) >= DAY) await backUp(db, backupFolder, Date.now());
      const newest = backupFolder && newestBackup(backupFolder);
      if (newest && backupContainer && !newest.endsWith(lastCopied(backupFolder) ?? "nothing yet")) await copyToAzure(newest, backupFolder, backupContainer);
    } catch (error) { logError("Daily tidy and backup", error); } finally { busy = false; }
  };
  void run();
  setInterval(() => void run(), 3_600_000).unref();
}
