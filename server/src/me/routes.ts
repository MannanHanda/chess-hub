import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { deleteMeSchema, type Me } from "@chess-hub/shared";
import { Router } from "express";
import type { RemoveAccount } from "../accounts/removal.ts";
import type { Db } from "../db/connect.ts";
import { AppError } from "../http/errors.ts";
import { currentUser, isOwner, isSignedIn } from "../http/user.ts";
import type { createLimits } from "../http/guards.ts";
import { breathe } from "../http/turns.ts";

/** Games in each piece of the download. Unpacking them takes about a thirtieth of a second. */
const PAGE = 500;

/** Your account: who you are, everything we hold about you, and removing all of it. */
export function meRoutes({ db, removeAccount, signInNeeded, limits }: { db: Db; removeAccount: RemoveAccount; signInNeeded: boolean; limits: ReturnType<typeof createLimits> }) {
  const router = Router();
  const profile = db.prepare("SELECT u.display_name AS name, a.email, u.timezone, u.created_at AS joined, u.auth_id AS authId FROM users u LEFT JOIN auth_users a ON a.id = u.auth_id WHERE u.id = ?");
  type Profile = { name: string; email: string | null; timezone: string; joined: string; authId: string | null };

  router.get("/", (request, response) => {
    const me: Me = isSignedIn(request)
      ? { signInNeeded, signedIn: true, owner: isOwner(request), ...(({ name, email }) => ({ name, email }))(profile.get(currentUser(request).id) as Profile) }
      : { signInNeeded, signedIn: false, owner: false, name: null, email: null };
    response.json(me);
  });

  // Sent a page at a time, so a player with 25,000 games doesn't fill the server's memory or hold up everyone else.
  const games = db.prepare(`SELECT g.id, g.source, a.username, g.url, g.played_at, g.time_class, g.rated, g.my_colour, g.my_rating, g.opp_name, g.opp_rating, g.result, g.ending, g.opening_name, unsquash(t.pgn) AS pgn
    FROM games g JOIN linked_accounts a ON a.id = g.account_id LEFT JOIN game_texts t ON t.game_id = g.id WHERE g.user_id = ? AND g.id > ? ORDER BY g.id LIMIT ${PAGE}`);
  router.get("/data", limits.download, async (request, response) => {
    const { id } = currentUser(request);
    const { authId: _authId, ...about } = profile.get(id) as Profile;
    const all = (sql: string) => db.prepare(sql).all(id);
    const rest = {
      about,
      linked_accounts: all("SELECT source, username, verified_at, last_synced_at FROM linked_accounts WHERE user_id = ?"),
      dashboards: (all("SELECT title, pieces_json, created_at FROM dashboards WHERE user_id = ?") as { pieces_json: string }[]).map(({ pieces_json, ...row }) => ({ ...row, pieces: JSON.parse(pieces_json) })),
      puzzles: (all("SELECT game_id, position, puzzle_json, found_in_row, tried_at, due_at FROM puzzles WHERE user_id = ?") as { puzzle_json: string }[]).map(({ puzzle_json, ...row }) => ({ ...row, puzzle: JSON.parse(puzzle_json) })),
      questions: all("SELECT question, model, input_tokens, output_tokens, outcome, rejected AS answer_we_held_back, created_at FROM ai_usage WHERE user_id = ?"),
      days_you_visited: db.prepare("SELECT day FROM visits WHERE user_id = ? ORDER BY day").pluck().all(id),
    };
    response.set({ "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="chess-hub-data.json"' });
    async function* pieces() {
      yield `${JSON.stringify(rest).slice(0, -1)},"games":[`;
      for (let after = 0; ;) {
        const page = games.all(id, after) as { id: number }[];
        if (page.length === 0) break;
        const text = page.map(({ id: _id, ...game }) => JSON.stringify(game)).join(",\n");
        yield `${after === 0 ? "" : ",\n"}${text}`;
        after = page.at(-1)!.id;
        await breathe();
      }
      yield "]}";
    }
    // Asks for the next piece only when their connection has taken the last one, and stops if they leave.
    await pipeline(Readable.from(pieces()), response).catch((error: unknown) => { if (!response.destroyed) throw error; });
  });

  const remove = db.transaction((id: number, authId: string) => {
    db.prepare("DELETE FROM users WHERE id = ?").run(id); // every private table follows it
    db.prepare("DELETE FROM auth_users WHERE id = ?").run(authId); // and so do their sessions
  });
  const accountsOf = db.prepare("SELECT id FROM linked_accounts WHERE user_id = ?").pluck();
  router.delete("/", async (request, response) => {
    deleteMeSchema.parse(request.body);
    const { id } = currentUser(request);
    const { authId } = profile.get(id) as Profile;
    if (!authId) throw new AppError(400, "This copy has no sign-in. Your data is the file data/chess-hub.db on this computer");
    // The games first, a few at a time. If that is cut off, the account is still here to try again.
    for (const accountId of accountsOf.all(id) as number[]) await removeAccount(accountId, { overwrite: true });
    db.pragma("secure_delete = ON");
    try { remove(id, authId); } finally { db.pragma("secure_delete = OFF"); }
    db.pragma("wal_checkpoint(TRUNCATE)");
    response.status(204).end();
  });

  return router;
}
