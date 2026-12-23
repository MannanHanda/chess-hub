import { expect, test } from "vitest";
import { createPoliteClient } from "./polite-client.ts";

function setUp(answers: (() => Response | Promise<Response>)[]) {
  let time = 0;
  const slept: number[] = [];
  const headers: Headers[] = [];
  const client = createPoliteClient({
    siteName: "Test site", contactEmail: "test@example.com", now: () => time,
    sleep: async (ms) => { slept.push(ms); time += ms; },
    fetch: (async (_url, init) => { headers.push(new Headers(init?.headers)); return answers.shift()!(); }) as typeof fetch,
  });
  return { client, slept, headers };
}

test("only one request runs at a time, and people go ahead of background work", async () => {
  let running = 0, most = 0;
  const order: string[] = [];
  const answer = (name: string) => async () => {
    order.push(name);
    most = Math.max(most, ++running);
    await new Promise((done) => setTimeout(done, 5));
    running--;
    return Response.json({});
  };
  const { client } = setUp([answer("first"), answer("second"), answer("third")]);
  await Promise.all([
    client.get("https://x/a").then(() => order.push("a")),
    client.get("https://x/b").then(() => order.push("b")),
    client.get("https://x/c", { priority: "interactive" }).then(() => order.push("c")),
  ]);
  expect(most).toBe(1);
  expect(order.filter((name) => name.length === 1)).toEqual(["a", "c", "b"]);
});

test("waits at least a minute after a 429, or longer if told to, and names a contact", async () => {
  const busy = (after?: string) => () => new Response(null, { status: 429, headers: after ? { "retry-after": after } : {} });
  const { client, slept, headers } = setUp([busy(), busy("90"), () => Response.json({ ok: 1 })]);
  expect((await client.get("https://x")).body).toEqual({ ok: 1 });
  expect(slept).toEqual([60_000, 90_000]);
  expect(headers[0]!.get("user-agent")).toBe("ChessHub/0.1 (contact: test@example.com)");
});

test("a person is told straight away instead of waiting a minute", async () => {
  const { client, slept } = setUp([() => new Response(null, { status: 429 })]);
  await expect(client.get("https://x", { priority: "interactive" })).rejects.toThrow("slow down");
  await expect(client.get("https://x", { priority: "interactive" })).rejects.toThrow("slow down");
  expect(slept).toEqual([]);
});

test("refuses to call out without a contact address", async () => {
  const client = createPoliteClient({ siteName: "Test site", contactEmail: "" });
  await expect(client.get("https://x")).rejects.toThrow("CONTACT_EMAIL");
});
