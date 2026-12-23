import { chatEventSchema, dashboardSchema, type ChatEvent } from "@chess-hub/shared";
import { afterEach, expect, test } from "vitest";
import { fakeChesscom, fakeGame } from "../testing/fake-chesscom.ts";
import { startTestServer } from "../testing/test-server.ts";
import { dataTools } from "./tools.ts";

type Server = Awaited<ReturnType<typeof startTestServer>>;
let server: Server;
afterEach(() => server.stop());

interface Sent { messages: { role: string; content: unknown }[]; tools: { name: string; strict: boolean; input_schema: unknown }[]; model: string }
type Reply = { tool: string; input: unknown } | { text: string; stop?: string };

/** Pretends to be Claude: gives the next reply each time, and keeps what we sent. */
function fakeClaude(replies: (Reply | ((sent: Sent) => Reply))[]) {
  const sent: Sent[] = [];
  const fetchClaude = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as Sent;
    sent.push(body);
    const next = replies[sent.length - 1];
    if (!next) return new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "no reply left" } }), { status: 500, headers: { "Content-Type": "application/json" } });
    const reply = typeof next === "function" ? next(body) : next;
    const content = "tool" in reply ? [{ type: "tool_use", id: `t${sent.length}`, name: reply.tool, input: reply.input }] : [{ type: "text", text: reply.text }];
    return Response.json({
      id: `m${sent.length}`, type: "message", role: "assistant", model: body.model, content, stop_sequence: null,
      stop_reason: "tool" in reply ? "tool_use" : (reply.stop ?? "end_turn"), usage: { input_tokens: 1000, output_tokens: 50 },
    });
  }) as typeof fetch;
  return { fetch: fetchClaude, sent };
}

const all = { period: "all_time", from: "", to: "", site: "any", time_control: "any", colour: "any", opening: "", rated_only: false };
const show = (sentence: string, ...pieces: [type: string, result: string][]) => ({ tool: "show_pieces", input: { sentence, pieces: pieces.map(([type, result_id]) => ({ type, result_id })) } });

const DEC = Date.UTC(2026, 11, 10) / 1000;
const played = Array.from({ length: 24 }, (_, index) => fakeGame({ id: `g${index}`, endTime: DEC + index * 3000 }));
async function start(options: Parameters<typeof startTestServer>[0]) {
  server = await startTestServer({ chesscom: fakeChesscom({ "2026/12": played }).fetch, ...options });
  await server.call("/api/accounts", "POST", { source: "chesscom", username: "testplayer" });
  await server.runner.idle();
}
const askServer = async (question = "How am I doing?") => {
  const { body } = await server.call("/api/chat", "POST", { question });
  const events = (body as unknown[]).map((event) => chatEventSchema.parse(event));
  const only = <Type extends ChatEvent["type"]>(type: Type) => events.filter((event): event is Extract<ChatEvent, { type: Type }> => event.type === type);
  return { sentence: only("sentence")[0]?.text, pieces: only("piece").map((event) => event.piece), error: only("error")[0]?.text, remaining: only("done")[0]?.remaining };
};
const lastUsage = () => server.db.prepare("SELECT * FROM ai_usage ORDER BY id DESC LIMIT 1").get() as { outcome: string; rejected: string | null; input_tokens: number };

test("an answer's figures come from the same code as the stats page", async () => {
  const claude = fakeClaude([{ tool: "get_overview", input: all }, (sent) => {
    const result = JSON.parse((sent.messages.at(-1)!.content as { content: string }[])[0]!.content);
    return show(`You have ${result.games} games.`, ["results_bar", "r1"]);
  }]);
  await start({ claude: claude.fetch });
  const answer = await askServer();
  const { overall } = (await server.call("/api/stats")).body;
  expect(overall.games).toBeGreaterThan(0);
  expect(answer.sentence).toBe(`You have ${overall.games} games.`);
  expect(answer.pieces).toHaveLength(1);
  expect(answer.pieces[0]).toMatchObject({ type: "results_bar", data: { rows: [{ games: overall.games, wins: overall.wins }, {}, {}] } });
  expect(answer.remaining).toBe(49);
  expect(lastUsage()).toMatchObject({ outcome: "answered", rejected: null, input_tokens: 2000 });
  expect(claude.sent).toHaveLength(2); // showing the answer ends it, with no extra paid round
});

test("every tool is strict and spells out all its fields", async () => {
  const claude = fakeClaude([{ text: "Hello." }]);
  await start({ claude: claude.fetch });
  await askServer();
  expect(claude.sent[0]!.tools.map(({ name }) => name)).toEqual([...Object.keys(dataTools), "show_pieces"]);
  for (const tool of claude.sent[0]!.tools) {
    expect(tool.strict).toBe(true);
    const text = JSON.stringify(tool.input_schema);
    expect(text).toContain('"additionalProperties":false');
    expect(text).not.toMatch(/"(minimum|maximum|minLength|maxLength|pattern)"/); // strict mode refuses these
  }
});

test("an invented number is sent back once, and the corrected sentence is shown", async () => {
  await start({ claude: fakeClaude([{ tool: "get_overview", input: all }, show("You score 99% of 4321 games.", ["results_bar", "r1"]), show("Here are your results.", ["results_bar", "r1"])]).fetch });
  const answer = await askServer();
  expect(answer.sentence).toBe("Here are your results.");
  expect(answer.pieces).toHaveLength(1); // not drawn twice
  expect(lastUsage()).toMatchObject({ outcome: "answered", rejected: "You score 99% of 4321 games." });
});

test("a sentence that is still wrong is dropped, and the pieces stay", async () => {
  await start({ claude: fakeClaude([{ tool: "get_overview", input: all }, show("4321 games!", ["results_bar", "r1"]), show("Fine, 4322 games.", ["results_bar", "r1"])]).fetch });
  const answer = await askServer();
  expect(answer.sentence).not.toMatch(/\d/);
  expect(answer.pieces).toHaveLength(1);
  expect(lastUsage().outcome).toBe("pieces_only");
});

test("plain text gets the same check", async () => {
  await start({ claude: fakeClaude([{ text: "The best ever is rated 2882." }]).fetch });
  const answer = await askServer();
  expect(answer.sentence).toBeUndefined();
  expect(answer.error).toBeTruthy();
});

test("half-finished and refused answers never run a tool", async () => {
  await start({ claude: fakeClaude([{ text: "", stop: "refusal" }, { text: "You have", stop: "max_tokens" }]).fetch });
  expect((await askServer()).error).toMatch(/can't help/);
  expect((await askServer()).error).toBeTruthy();
  expect(lastUsage().outcome).toBe("max_tokens");
});

test("a mistake in a tool's input goes back to the AI to fix", async () => {
  const claude = fakeClaude([{ tool: "get_overview", input: { ...all, opening: "Nonsense Gambit" } }, show("You haven't played that.")]);
  await start({ claude: claude.fetch });
  expect((await askServer()).sentence).toBe("You haven't played that.");
  expect(JSON.stringify(claude.sent[1]!.messages.at(-1))).toMatch(/no games we've named/);
});

test("the daily limit holds, and a failed call doesn't use a question", async () => {
  await start({ questionsPerDay: 1, claude: fakeClaude([() => { throw new Error("offline"); }, { text: "Hello." }, { text: "Hello again." }]).fetch });
  expect((await askServer()).remaining).toBe(1);
  expect((await askServer()).sentence).toBe("Hello.");
  expect((await askServer()).error).toMatch(/That's all 1 questions/);
});

test("without a key the chat says so and the rest works", async () => {
  await start({});
  const info = (await server.call("/api/chat")).body;
  expect(info.enabled).toBe(false);
  expect(info.suggestions).toHaveLength(4);
  expect((await askServer()).error).toMatch(/needs an AI key/);
  expect((await server.call("/api/stats")).status).toBe(200);
});

test("a dashboard is rebuilt from the latest games, and can be deleted", async () => {
  await start({});
  const recipes = [{ type: "results_bar", tool: "get_overview", input: all }];
  expect((await server.call("/api/dashboards", "POST", { title: "Mine", recipes: [{ ...recipes[0], type: "board" }] })).status).toBe(400);
  const { id } = (await server.call("/api/dashboards", "POST", { title: "Mine", recipes })).body;
  const opened = dashboardSchema.parse((await server.call(`/api/dashboards/${id}`)).body);
  expect(opened).toMatchObject({ title: "Mine", missing: 0, pieces: [{ type: "results_bar" }] });
  expect((await server.call("/api/dashboards")).body).toMatchObject([{ id, pieces: 1 }]);
  expect((await server.call(`/api/dashboards/${id}`, "DELETE")).status).toBe(204);
  expect((await server.call(`/api/dashboards/${id}`)).status).toBe(404);
});

test("the hour, result and ending filters agree between the list and the stats", async () => {
  await start({});
  const { habits, losses } = (await server.call("/api/stats")).body;
  const busiest = habits.byHour.toSorted((a: { games: number }, b: { games: number }) => b.games - a.games)[0];
  expect((await server.call(`/api/stats?hour=${busiest.hour}`)).body.overall.games).toBe(busiest.games);
  const lost = (await server.call("/api/stats?result=loss")).body.overall;
  expect(lost).toMatchObject({ games: losses.losses, wins: 0 });
});
