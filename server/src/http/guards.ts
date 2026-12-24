import type { Request, RequestHandler } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { AppError } from "./errors.ts";
import { currentUser, isSignedIn } from "./user.ts";

const MINUTE = 60_000;
/** Signed-in people are counted by who they are, so a whole club on one wifi isn't counted as one. */
const whoIs = (request: Request) => (isSignedIn(request) ? `user ${currentUser(request).id}` : ipKeyGenerator(request.ip ?? ""));

const limit = (count: number, minutes: number, message: string) => rateLimit({
  windowMs: minutes * MINUTE, limit: count, standardHeaders: "draft-8", legacyHeaders: false, keyGenerator: whoIs,
  handler: (_request, _response, next) => next(new AppError(429, message)),
});

/** Counts are kept in memory, one set per app. A restart clears them, which is fine for one server. */
export const createLimits = () => ({
  everything: limit(300, 1, "That's a lot of requests. Wait a minute and try again"),
  signIn: limit(30, 10, "Too many sign-in attempts. Try again in ten minutes"),
  chat: limit(10, 1, "One moment. You can ask ten questions a minute"),
  linking: limit(20, 10, "That's a lot of accounts. Try again in ten minutes"),
  reports: limit(10, 60, "Thanks, that's plenty for now. Try again in an hour"),
  download: limit(5, 60, "You can download your data five times an hour"),
});

/** Only our own pages may change anything. Browsers always say which site a request came from. */
export const sameSiteOnly = (appOrigin: string): RequestHandler => (request, _response, next) => {
  const { origin } = request.headers;
  if (!["GET", "HEAD"].includes(request.method) && origin && origin !== new URL(appOrigin).origin) throw new AppError(403, "That request came from another site");
  next();
};

export const safeHeaders: RequestHandler = (_request, response, next) => {
  response.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin", "Cache-Control": "private, no-cache" });
  next();
};
