import type { OwnerReport } from "@chess-hub/shared";
import { Router } from "express";
import type { Db } from "../db/connect.ts";
import { requireOwner } from "../http/user.ts";
import { lastBackupAt, newestBackup } from "./backup.ts";
import { lastCopied } from "./offsite.ts";

/** For the owner only: is anyone using this, and is anything broken? */
export function ownerRoutes({ db, backupFolder, now }: { db: Db; backupFolder: string | null; now: () => number }) {
  const router = Router();
  router.use(requireOwner);
  router.get("/report", (_request, response) => {
    const today = new Date(now()).toISOString().slice(0, 10);
    const one = (sql: string, ...values: unknown[]) => db.prepare(sql).pluck().get(...values) as number;
    const report: OwnerReport = {
      people: one("SELECT COUNT(*) FROM users"),
      withAccount: one("SELECT COUNT(DISTINCT user_id) FROM linked_accounts"),
      activeThisWeek: one("SELECT COUNT(DISTINCT user_id) FROM visits WHERE day > date(?, '-7 days')", today),
      secondWeek: {
        joined: one("SELECT COUNT(*) FROM (SELECT user_id, MIN(day) AS first FROM visits GROUP BY user_id) WHERE first <= date(?, '-14 days')", today),
        cameBack: one(`SELECT COUNT(*) FROM (SELECT user_id, MIN(day) AS first FROM visits GROUP BY user_id) f WHERE first <= date(?, '-14 days')
          AND EXISTS (SELECT 1 FROM visits v WHERE v.user_id = f.user_id AND v.day BETWEEN date(f.first, '+7 days') AND date(f.first, '+13 days'))`, today),
      },
      questions: db.prepare("SELECT question, outcome, created_at AS at FROM ai_usage WHERE question IS NOT NULL ORDER BY id DESC LIMIT 50").all() as OwnerReport["questions"],
      errors: db.prepare("SELECT place, message, COUNT(*) AS times, MAX(created_at) AS last FROM errors GROUP BY place, message ORDER BY last DESC LIMIT 20").all() as OwnerReport["errors"],
      lastBackup: backupFolder ? lastBackupAt(backupFolder) : null,
      copiedAway: backupFolder !== null && lastCopied(backupFolder) !== null && newestBackup(backupFolder)?.endsWith(lastCopied(backupFolder)!) === true,
    };
    response.json(report);
  });
  return router;
}
