import { chatRequestSchema, localDay, periodRange, suggestQuestions, type ChatEvent, type ChatInfo } from "@chess-hub/shared";
import { Router } from "express";
import type { Db } from "../db/connect.ts";
import { currentUser } from "../http/user.ts";
import type { StatsService } from "../stats/service.ts";
import type { Chat } from "./service.ts";

export function chatRoutes({ db, chat, stats, now }: { db: Db; chat: Chat; stats: StatsService; now: () => number }) {
  const router = Router();

  router.get("/", (request, response) => {
    const user = currentUser(db, request);
    // Recent games make better questions. Someone who hasn't played lately gets their whole history.
    const recent = stats.report(user, periodRange("last_90_days", localDay(now(), user.timezone)));
    const info: ChatInfo = {
      enabled: chat.enabled, remaining: chat.remaining(user),
      suggestions: suggestQuestions(recent.overall.games > 0 ? recent : stats.report(user, {})),
    };
    response.json(info);
  });

  /** Sends one JSON object per line as each part is ready, instead of making the player wait for all of it. */
  router.post("/", async (request, response) => {
    const body = chatRequestSchema.parse(request.body);
    const user = currentUser(db, request);
    const gone = new AbortController();
    response.on("close", () => gone.abort()); // the page was closed, so stop paying for an answer
    response.setHeader("Content-Type", "application/x-ndjson");
    response.setHeader("Cache-Control", "no-store");
    const emit = (event: ChatEvent) => void (response.writable && response.write(`${JSON.stringify(event)}\n`));
    await chat.ask(user, body, emit, gone.signal);
    response.end();
  });

  return router;
}
