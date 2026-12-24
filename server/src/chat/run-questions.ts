import Anthropic from "@anthropic-ai/sdk";
import { localDay, periodRange, type ChatEvent, type Piece } from "@chess-hub/shared";
import { readConfig } from "../config.ts";
import { openDatabase } from "../db/connect.ts";
import { createGameRepository } from "../games/repository.ts";
import { currentUser } from "../http/user.ts";
import { createPlaceRepository } from "../places/repository.ts";
import { createStatsRepository } from "../stats/repository.ts";
import { createStatsService } from "../stats/service.ts";
import { createVideoService } from "../videos/service.ts";
import { testQuestions, type Truth } from "./questions.ts";
import { createChat } from "./service.ts";
import { runDataTool, type ToolContext } from "./tools.ts";

/**
 * Asks the 30 test questions about your own games and marks the answers.
 *   npm run chat:test               asks Claude, which costs a few pence at most
 *   npm run chat:test -- --no-ai    only checks the right answers themselves, for free
 */
const config = readConfig();
const db = openDatabase();
const user = currentUser(db);
const now = Date.now;
const games = createGameRepository(db);
const stats = createStatsService(createStatsRepository(db));
const context: ToolContext = { stats, games, now, places: createPlaceRepository(db, Date.now), videos: createVideoService({ db, apiKey: config.youtubeKey }) };
const truth: Truth = {
  report: (filter) => stats.report(user, filter),
  count: (filter) => games.page(user, filter, undefined, 1).total,
  range: (period) => periodRange(period, localDay(now(), user.timezone)),
};

if (process.argv.includes("--no-ai")) {
  let wrong = 0;
  for (const test of testQuestions) {
    if (!test.tool) continue;
    const { forAi } = await runDataTool(context, user, test.tool, test.input);
    const [found, expected] = [test.read!(forAi), test.truth!(truth)];
    const ok = found === expected || (expected === undefined && forAi.games === 0);
    if (!ok) wrong++;
    console.log(`${ok ? "ok   " : "WRONG"} ${test.question} -> ${String(found)}${ok ? "" : `, expected ${String(expected)}`}`);
  }
  console.log(wrong === 0 ? `All ${testQuestions.length} questions are sound.` : `${wrong} wrong.`);
  process.exit(wrong === 0 ? 0 : 1);
}
if (!config.chat.apiKey) {
  console.error("Set ANTHROPIC_API_KEY in .env first, or add -- --no-ai to check the questions without it.");
  process.exit(1);
}

const model = config.chat.model;
const chat = createChat({ db, client: new Anthropic({ apiKey: config.chat.apiKey, timeout: 60_000 }), model, dailyLimit: Infinity, tools: context });
const firstId = db.prepare("SELECT COALESCE(MAX(id), 0) FROM ai_usage").pluck().get() as number;

async function mark(test: (typeof testQuestions)[number]) {
  const events: ChatEvent[] = [];
  const began = performance.now();
  await chat.ask(user, { question: test.question, earlier: [] }, (event) => events.push(event), new AbortController().signal);
  const seconds = (performance.now() - began) / 1000;
  const sentence = events.flatMap((event) => (event.type === "sentence" ? [event.text] : [])).join(" ");
  const pieces = events.flatMap((event): Piece[] => (event.type === "piece" ? [event.piece] : []));
  const error = events.find((event) => event.type === "error");

  let right = !error && !(test.mustNotMatch?.test(sentence) ?? false);
  if (right && test.tool) {
    // Make the shown pieces' results again and read the number the question is about.
    const expected = test.truth!(truth);
    // Every order lists the same games, so a "best win" must also be sorted the right way.
    const sorted = test.tool === "find_games" && test.input?.ending === "any";
    const shown = await Promise.all(pieces.filter(({ recipe }) => recipe.tool === test.tool && (!sorted || recipe.input.sort === test.input!.sort)).map((piece) => runDataTool(context, user, piece.recipe.tool, piece.recipe.input)));
    right = expected === undefined || expected === 0 ? sentence !== "" : shown.some(({ forAi }) => test.read!(forAi) === expected);
  }
  return { test, sentence: sentence || (error?.type === "error" ? `(${error.text})` : ""), right, piece: pieces.length > 0, seconds };
}

const marks: Awaited<ReturnType<typeof mark>>[] = [];
const waiting = [...testQuestions];
// Three at a time finishes sooner without running into Claude's rate limits.
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let test = waiting.shift(); test; test = waiting.shift()) {
    const result = await mark(test);
    marks.push(result);
    console.log(`${result.right ? "ok   " : "WRONG"} ${result.piece ? "piece" : "     "} ${result.seconds.toFixed(1)}s  ${test.question}\n        ${result.sentence}`);
  }
}));

const usage = db.prepare("SELECT COUNT(*) AS asked, SUM(input_tokens) AS input, SUM(output_tokens) AS output, SUM(rejected IS NOT NULL) AS caught FROM ai_usage WHERE id > ?").get(firstId) as
  { asked: number; input: number; output: number; caught: number };
const sorted = marks.map(({ seconds }) => seconds).toSorted((a, b) => a - b);
console.log(`
Right tool and number: ${marks.filter(({ right }) => right).length} of ${marks.length} (need 27)
With a visual piece:   ${marks.filter(({ piece }) => piece).length} of ${marks.length} (need 25)
Sentences caught by the number check before anyone saw them: ${usage.caught}
Middle answer time: ${sorted[Math.floor(sorted.length / 2)]?.toFixed(1)}s
Tokens per question: ${Math.round(usage.input / usage.asked)} in, ${Math.round(usage.output / usage.asked)} out (${model})`);
