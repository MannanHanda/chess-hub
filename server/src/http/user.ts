import type { Request } from "express";
import type { Db } from "../db/connect.ts";

export interface User { id: number; timezone: string }

/**
 * Who is asking. Until sign-in arrives in Phase 7 there is one local user.
 * Every route goes through here, so sign-in will change this function and nothing else.
 */
export function currentUser(db: Db, _request?: Request): User {
  const find = db.prepare("SELECT id, timezone FROM users ORDER BY id LIMIT 1");
  const user = find.get() as User | undefined;
  if (user) return user;
  db.prepare("INSERT INTO users (display_name) VALUES ('Me')").run();
  return find.get() as User;
}
