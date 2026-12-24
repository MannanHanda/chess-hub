import type { AddressInfo } from "node:net";
import Anthropic from "@anthropic-ai/sdk";
import { createApp } from "../app.ts";
import type { SignIn } from "../auth/sign-in.ts";
import { openDatabase } from "../db/connect.ts";
import { migrate } from "../db/migrate.ts";
import { createChesscomSource } from "../sources/chesscom.ts";
import { createLichessSource } from "../sources/lichess.ts";
import { createPoliteClient } from "../sources/polite-client.ts";
import { createVideoService } from "../videos/service.ts";

/** Pretend sign-in: the cookie "person=ann" means Ann. An unchecked email is "person=ann;unchecked=1". */
export const fakeSignIn: SignIn = {
  handler: (_request, response) => void response.json({ ok: true }),
  async who(request) {
    const name = /person=(\w+)/.exec(request.headers.cookie ?? "")?.[1];
    return name ? { authId: `auth-${name}`, name, email: `${name}@example.com`, emailVerified: !request.headers.cookie!.includes("unchecked") } : null;
  },
};

/** A whole server on a spare port, with an in-memory database and pretend chess sites. */
export async function startTestServer(fetches: { chesscom?: typeof fetch; lichess?: typeof fetch; claude?: typeof fetch; youtube?: typeof fetch; questionsPerDay?: number; signIn?: SignIn | null; ownerEmail?: string; pagesFolder?: string } = {}) {
  const db = openDatabase(":memory:");
  migrate(db);
  const offline = (async () => { throw new Error("Tests must not use the network"); }) as typeof fetch;
  const client = (siteName: string, fakeFetch = offline) =>
    createPoliteClient({ siteName, contactEmail: "test@example.com", fetch: fakeFetch, sleep: async () => {} });
  const chesscom = createChesscomSource(client("Chess.com", fetches.chesscom), () => Date.UTC(2026, 11, 23));
  const lichessClient = client("Lichess", fetches.lichess);
  const lichess = createLichessSource(lichessClient, () => Date.UTC(2026, 11, 23));
  const now = () => Date.UTC(2026, 11, 23, 12);
  const { app, runner } = createApp({
    db, sources: { chesscom, lichess }, lichessClient, appOrigin: "http://app.test", now,
    signIn: fetches.signIn ?? null, ownerEmail: fetches.ownerEmail ?? "", pagesFolder: fetches.pagesFolder ?? null,
    // The real SDK with a pretend network, so tests cover the requests we really send.
    claude: fetches.claude ? new Anthropic({ apiKey: "test", fetch: fetches.claude, maxRetries: 0 }) : null,
    chatSettings: { model: "claude-haiku-5-5", dailyLimit: fetches.questionsPerDay ?? 50 },
    videos: createVideoService({ db, apiKey: fetches.youtube ? "test" : "", fetch: fetches.youtube ?? offline, now }),
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((ready) => {
    const listening = app.listen(0, "127.0.0.1", () => ready(listening));
  });
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    db, runner,
    async call(path: string, method = "GET", body?: unknown, cookie?: string, extra: Record<string, string> = {}) {
      const response = await fetch(address + path, {
        method, redirect: "manual",
        ...(body !== undefined && { body: JSON.stringify(body) }),
        headers: { ...(body !== undefined && { "Content-Type": "application/json" }), ...(cookie && { Cookie: cookie }), ...extra },
      });
      const text = await response.text();
      if (response.headers.get("content-type")?.includes("ndjson")) {
        return { status: response.status, headers: response.headers, body: text.trim().split("\n").map((line) => JSON.parse(line)) };
      }
      return { status: response.status, headers: response.headers, body: text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : null };
    },
    stop() {
      server.close();
      db.close();
    },
  };
}
