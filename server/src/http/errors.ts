import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import type { ErrorLog } from "../ops/errors.ts";
import { SourceError } from "../sources/types.ts";

/** An error whose message is safe and useful to show the player. */
export class AppError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const sourceStatus = { not_found: 404, rate_limited: 503, unavailable: 502, not_configured: 503 } as const;

export const handleErrors = (logError: ErrorLog): ErrorRequestHandler => (error, request, response, next) => {
  // The answer has already started, so all we can do is cut it off.
  if (response.headersSent) {
    logError(`${request.method} ${request.baseUrl}`, error);
    return next(error);
  }
  if (error instanceof AppError) return void response.status(error.status).json({ error: error.message });
  if (error instanceof SourceError) return void response.status(sourceStatus[error.kind]).json({ error: error.message });
  if (error instanceof ZodError) {
    return void response.status(400).json({ error: error.issues[0]?.message ?? "That request doesn't look right" });
  }
  if (error?.type === "entity.parse.failed") return void response.status(400).json({ error: "That isn't valid JSON" });
  if (error?.type === "entity.too.large") return void response.status(413).json({ error: "That's too much text" });
  logError(`${request.method} ${request.baseUrl}${request.route?.path ?? ""}`, error);
  response.status(500).json({ error: "Something went wrong on our side" });
};
