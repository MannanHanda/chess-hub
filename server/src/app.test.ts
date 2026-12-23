import { afterAll, beforeAll, expect, test } from "vitest";
import { healthSchema } from "@chess-hub/shared";
import { startTestServer } from "./testing/test-server.ts";

let server: Awaited<ReturnType<typeof startTestServer>>;
beforeAll(async () => { server = await startTestServer(); });
afterAll(() => server.stop());

test("health reports ok and the database version", async () => {
  const { status, body } = await server.call("/api/health");
  expect(status).toBe(200);
  expect(healthSchema.parse(body).databaseVersion).toBeGreaterThan(0);
});

test("an unknown API address returns 404 as JSON", async () => {
  expect(await server.call("/api/nope")).toMatchObject({ status: 404, body: { error: "No such address" } });
});
