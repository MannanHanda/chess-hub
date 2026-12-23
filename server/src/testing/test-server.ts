import type { AddressInfo } from "node:net";
import type { Source } from "@chess-hub/shared";
import { createApp } from "../app.ts";
import { openDatabase } from "../db/connect.ts";
import { migrate } from "../db/migrate.ts";
import { createChesscomSource } from "../sources/chesscom.ts";
import { createPoliteClient } from "../sources/polite-client.ts";
import type { GameSource } from "../sources/types.ts";

/** A whole server on a spare port, with an in-memory database and pretend chess sites. */
export async function startTestServer(fetches: { chesscom?: typeof fetch } = {}, extra: Partial<Record<Source, GameSource>> = {}) {
  const db = openDatabase(":memory:");
  migrate(db);
  const offline = (async () => { throw new Error("Tests must not use the network"); }) as typeof fetch;
  const client = (siteName: string, fakeFetch = offline) =>
    createPoliteClient({ siteName, contactEmail: "test@example.com", fetch: fakeFetch, sleep: async () => {} });
  const chesscom = createChesscomSource(client("Chess.com", fetches.chesscom), () => Date.UTC(2026, 11, 23));
  const { app, runner } = createApp({ db, sources: { chesscom, lichess: chesscom, ...extra } });

  const server = await new Promise<ReturnType<typeof app.listen>>((ready) => {
    const listening = app.listen(0, "127.0.0.1", () => ready(listening));
  });
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    db, runner,
    async call(path: string, method = "GET", body?: unknown) {
      const response = await fetch(address + path, {
        method, redirect: "manual",
        ...(body !== undefined && { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
      });
      const text = await response.text();
      return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
    },
    stop() {
      server.close();
      db.close();
    },
  };
}
