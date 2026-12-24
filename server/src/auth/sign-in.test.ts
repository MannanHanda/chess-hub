import type { AddressInfo } from "node:net";
import { afterEach, expect, test, vi } from "vitest";
import { startTestServer } from "../testing/test-server.ts";
import { openDatabase } from "../db/connect.ts";
import { migrate } from "../db/migrate.ts";
import { createSignIn } from "./sign-in.ts";
import express from "express";

const real = globalThis.fetch;
afterEach(() => vi.unstubAllGlobals());
const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const cookies = (response: Response) => response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");

/** The real Better Auth library with a pretend Google. */
test("signing in with Google makes a session, keeps no Google tokens, and signing out ends it", async () => {
  const db = openDatabase(":memory:");
  migrate(db);
  const signIn = createSignIn(db, "http://app.test", { googleId: "id", googleSecret: "secret", secret: "k7Qz!m2P9x".repeat(4) });
  const app = express();
  app.all("/api/auth/*splat", signIn.handler);
  app.get("/who", async (request, response) => void response.json(await signIn.who(request)));
  const server = await new Promise<ReturnType<typeof app.listen>>((ready) => { const made = app.listen(0, "127.0.0.1", () => ready(made)); });
  const home = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith(home)) return real(input, init);
    if (!url.startsWith("https://oauth2.googleapis.com/token")) throw new Error(`Tests must not use the network: ${url}`);
    const now = Math.floor(Date.now() / 1000);
    const idToken = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iss: "https://accounts.google.com", aud: "id", sub: "123", email: "ann@example.com", email_verified: true, name: "Ann", picture: "https://example.com/face.jpg", iat: now, exp: now + 3600 })}.${part("x")}`;
    return Response.json({ access_token: "google-access", refresh_token: "google-refresh", id_token: idToken, expires_in: 3600, token_type: "Bearer", scope: "openid email profile" });
  });
  try {
    const post = (path: string, body: unknown, cookie = "", origin = "http://app.test") =>
      fetch(home + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: origin, ...(cookie && { Cookie: cookie }) }, body: JSON.stringify(body) });
    const comeIn = async () => {
      const begun = await post("/api/auth/sign-in/social", { provider: "google", callbackURL: "/" });
      const google = new URL(((await begun.json()) as { url: string }).url);
      expect(google.hostname).toBe("accounts.google.com");
      expect(google.searchParams.get("redirect_uri")).toBe("http://app.test/api/auth/callback/google");

      const callback = `/api/auth/callback/google?code=abc&state=${google.searchParams.get("state")}`;
      const back = await fetch(home + callback, { redirect: "manual", headers: { Cookie: cookies(begun) } });
      expect(back.status).toBe(302);
      return cookies(back);
    };
    const session = await comeIn();
    const who = async (cookie: string) => (await fetch(`${home}/who`, { headers: { Cookie: cookie } })).json();
    expect(await who(session)).toMatchObject({ name: "Ann", email: "ann@example.com", emailVerified: true });
    expect(await who("")).toBeNull();
    expect(await who(session.replace(/session_token=\w{5}/, "session_token=AAAAA"))).toBeNull();

    const everything = JSON.stringify(["auth_users", "auth_accounts", "auth_sessions"].map((table) => db.prepare(`SELECT * FROM ${table}`).all()));
    expect(everything).toContain("ann@example.com");
    expect(everything).not.toMatch(/google-access|google-refresh|face\.jpg|127\.0\.0\.1/);

    await post("/api/auth/sign-out", {}, session);
    expect(await who(session)).toBeNull();

    // Deleting the person, as "Delete my account" does, ends their session as well.
    const again = await comeIn();
    expect(await who(again)).not.toBeNull();
    db.prepare("DELETE FROM auth_users").run();
    expect(await who(again)).toBeNull();
  } finally { server.close(); db.close(); }
});

test("another website can't change anything, and too many requests are slowed down", async () => {
  const server = await startTestServer();
  try {
    const { status } = await server.call("/api/places/reports", "POST", { placeId: null, message: "Hello there" });
    expect(status).toBe(201);
    const answers = [];
    for (let index = 0; index < 10; index++) answers.push((await server.call("/api/places/reports", "POST", { placeId: null, message: "Hello there" })).status);
    expect(answers.slice(0, 9).every((answer) => answer === 201)).toBe(true);
    expect(answers[9]).toBe(429);
    expect((await server.call("/api/places")).status).toBe(200); // reading still works
    expect((await server.call("/api/places", "POST", {}, undefined, { Origin: "https://evil.example" })).status).toBe(403);
  } finally { server.stop(); }
});
