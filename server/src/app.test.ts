import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, expect, test } from "vitest";
import { healthSchema } from "@chess-hub/shared";
import { createApp } from "./app.ts";
import { openDatabase } from "./db/connect.ts";
import { migrate } from "./db/migrate.ts";

const db = openDatabase(":memory:");
let server: Server;
let address: string;

beforeAll(async () => {
  migrate(db);
  await new Promise<void>((ready) => {
    server = createApp(db).listen(0, "127.0.0.1", () => ready());
  });
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
  db.close();
});

test("health reports ok and the database version", async () => {
  const response = await fetch(`${address}/api/health`);
  expect(response.status).toBe(200);
  expect(healthSchema.parse(await response.json()).databaseVersion).toBeGreaterThan(0);
});

test("an unknown API address returns 404 as JSON", async () => {
  const response = await fetch(`${address}/api/nope`);
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: "No such address" });
});
