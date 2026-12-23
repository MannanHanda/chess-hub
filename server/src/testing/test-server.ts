import type { AddressInfo } from "node:net";
import { createApp } from "../app.ts";
import { openDatabase } from "../db/connect.ts";
import { migrate } from "../db/migrate.ts";
import { createChesscomSource } from "../sources/chesscom.ts";
import { createLichessSource } from "../sources/lichess.ts";
import { createPoliteClient } from "../sources/polite-client.ts";

/** A whole server on a spare port, with an in-memory database and pretend chess sites. */
export async function startTestServer(fetches: { chesscom?: typeof fetch; lichess?: typeof fetch } = {}) {
  const db = openDatabase(":memory:");
  migrate(db);
  const offline = (async () => { throw new Error("Tests must not use the network"); }) as typeof fetch;
  const client = (siteName: string, fakeFetch = offline) =>
    createPoliteClient({ siteName, contactEmail: "test@example.com", fetch: fakeFetch, sleep: async () => {} });
  const chesscom = createChesscomSource(client("Chess.com", fetches.chesscom), () => Date.UTC(2026, 11, 23));
  const lichessClient = client("Lichess", fetches.lichess);
  const lichess = createLichessSource(lichessClient, () => Date.UTC(2026, 11, 23));
  const { app, runner } = createApp({ db, sources: { chesscom, lichess }, lichessClient, appOrigin: "http://app.test" });

  const server = await new Promise<ReturnType<typeof app.listen>>((ready) => {
    const listening = app.listen(0, "127.0.0.1", () => ready(listening));
  });
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    db, runner,
    async call(path: string, method = "GET", body?: unknown, cookie?: string) {
      const response = await fetch(address + path, {
        method, redirect: "manual",
        ...(body !== undefined && { body: JSON.stringify(body) }),
        headers: { ...(body !== undefined && { "Content-Type": "application/json" }), ...(cookie && { Cookie: cookie }) },
      });
      const text = await response.text();
      return { status: response.status, headers: response.headers, body: text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : null };
    },
    stop() {
      server.close();
      db.close();
    },
  };
}
