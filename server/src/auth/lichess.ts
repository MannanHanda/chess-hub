import { createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import type { AccountRepository } from "../accounts/repository.ts";
import type { Db } from "../db/connect.ts";
import { currentUser } from "../http/user.ts";
import type { PoliteClient } from "../sources/polite-client.ts";
import type { JobQueue } from "../sync/jobs.ts";
import type { SyncRunner } from "../sync/runner.ts";

const LICHESS = "https://lichess.org";
const CLIENT_ID = "chess-hub";
const COOKIE = "lichess_login";
const TEN_MINUTES = 600_000;

const random = () => randomBytes(32).toString("base64url");

interface Parts { db: Db; accounts: AccountRepository; jobs: JobQueue; runner: SyncRunner; client: PoliteClient; appOrigin: string }

/**
 * "Log in with Lichess", to prove an account is yours. It uses OAuth with PKCE:
 *  1. We make up a secret (the verifier) and send Lichess only its fingerprint.
 *  2. You say yes on lichess.org. We never see your password.
 *  3. Lichess sends you back with a one-time code.
 *  4. We swap the code and the secret for a token. A stolen code is useless without the secret.
 * We ask for no permissions, use the token once to read your name, then cancel it.
 */
export function lichessLogin({ db, accounts, jobs, runner, client, appOrigin }: Parts) {
  const router = Router();
  const redirectUri = `${appOrigin}/api/auth/lichess/callback`;
  const cookieOptions = { httpOnly: true, sameSite: "lax", secure: appOrigin.startsWith("https:"), path: "/api/auth/lichess" } as const;

  router.get("/", (request, response) => {
    const state = random();
    const verifier = random();
    db.prepare("DELETE FROM oauth_attempts WHERE created_at < ?").run(Date.now() - TEN_MINUTES);
    db.prepare("INSERT INTO oauth_attempts (state, user_id, verifier, created_at) VALUES (?, ?, ?, ?)")
      .run(state, currentUser(db, request).id, verifier, Date.now());
    // The cookie ties this attempt to this browser, so nobody can finish it for you.
    response.cookie(COOKIE, state, { ...cookieOptions, maxAge: TEN_MINUTES });
    const query = new URLSearchParams({
      response_type: "code", client_id: CLIENT_ID, redirect_uri: redirectUri, state,
      code_challenge_method: "S256", code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    });
    response.redirect(`${LICHESS}/oauth?${query}`);
  });

  router.get("/callback", async (request, response) => {
    const back = (outcome: "linked" | "cancelled" | "failed") => response.redirect(`${appOrigin}/?lichess=${outcome}`);
    const { state, code } = z.object({ state: z.string().optional(), code: z.string().optional() }).parse(request.query);
    const cookie = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(request.headers.cookie ?? "")?.[1];
    response.clearCookie(COOKIE, cookieOptions);
    if (!state || state !== cookie) return back("failed");

    // Removed as it is read, so an attempt can only be used once.
    const attempt = db.prepare("DELETE FROM oauth_attempts WHERE state = ? AND created_at >= ? RETURNING user_id AS userId, verifier")
      .get(state, Date.now() - TEN_MINUTES) as { userId: number; verifier: string } | undefined;
    if (!attempt || attempt.userId !== currentUser(db, request).id) return back("failed");
    if (!code) return back("cancelled");

    try {
      const answer = await client.get(`${LICHESS}/api/token`, {
        method: "POST", priority: "interactive",
        body: new URLSearchParams({
          grant_type: "authorization_code", code, code_verifier: attempt.verifier, redirect_uri: redirectUri, client_id: CLIENT_ID,
        }),
      });
      if (answer.status !== 200) return back("failed");
      const { access_token: token } = z.object({ access_token: z.string() }).parse(answer.body);
      const headers = { Authorization: `Bearer ${token}` };
      const me = await client.get(`${LICHESS}/api/account`, { priority: "interactive", headers });
      const { username } = z.object({ username: z.string() }).parse(me.body);
      await client.get(`${LICHESS}/api/token`, { method: "DELETE", priority: "interactive", headers }).catch(() => {});

      const account = accounts.link(attempt.userId, "lichess", username);
      accounts.markVerified(account.id);
      jobs.add(account.id, "lichess");
      runner.wake();
      return back("linked");
    } catch (error) {
      console.error("Lichess login failed:", error instanceof Error ? error.message : "unknown reason");
      return back("failed");
    }
  });

  return router;
}
