import { betterAuth, type BetterAuthOptions } from "better-auth";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import type { Request, RequestHandler } from "express";
import type { Db } from "../db/connect.ts";

export interface Person { authId: string; name: string; email: string; emailVerified: boolean }

/** All the rest of the server needs from sign-in. Tests hand over a pretend one. */
export interface SignIn {
  handler: RequestHandler;
  who(request: Request): Promise<Person | null>;
}
export interface SignInKeys { googleId: string; googleSecret: string; secret: string }

/** "Sign in with Google", done by the Better Auth library. We never see or keep a password. */
export function createSignIn(db: Db, appOrigin: string, keys: SignInKeys) {
  const options = {
    database: db, baseURL: appOrigin, secret: keys.secret, telemetry: { enabled: false },
    socialProviders: { google: { clientId: keys.googleId, clientSecret: keys.googleSecret, prompt: "select_account" } },
    user: { modelName: "auth_users" }, session: { modelName: "auth_sessions", expiresIn: 60 * 60 * 24 * 30 },
    // Google's tokens could be used to act as someone on Google. We only need to know who they are.
    account: { modelName: "auth_accounts", updateAccountOnSignIn: false }, verification: { modelName: "auth_verifications" },
    databaseHooks: {
      account: { create: { before: async (account) => ({ data: { ...account, accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null } }) } },
      session: { create: { before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }) } },
      user: { create: { before: async (user) => ({ data: { ...user, image: null } }) } },
    },
    advanced: { useSecureCookies: appOrigin.startsWith("https:"), ipAddress: { disableIpTracking: true } },
    rateLimit: { enabled: false }, // ours covers every address, this one included
  } satisfies BetterAuthOptions;
  const auth = betterAuth(options);

  const signIn: SignIn = {
    handler: (request, response, next) => { toNodeHandler(auth)(request, response).catch(next); },
    async who(request) {
      const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
      return session && { authId: session.user.id, name: session.user.name, email: session.user.email, emailVerified: session.user.emailVerified };
    },
  };
  return { ...signIn, auth };
}
