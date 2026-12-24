import Anthropic from "@anthropic-ai/sdk";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { localDay, pieceTypeSchema, type ChatEvent, type Piece, type PieceType, type Recipe } from "@chess-hub/shared";
import { ZodError, z } from "zod";
import type { chatRequestSchema } from "@chess-hub/shared";
import type { Db } from "../db/connect.ts";
import type { User } from "../http/user.ts";
import { instructions } from "./instructions.ts";
import { addFacts, checkSentence, noFacts } from "./number-check.ts";
import { dataTools, runDataTool, ToolInputError, type DataToolName, type ToolContext, type ToolResult } from "./tools.ts";
import { createUsage } from "./usage.ts";

const MAX_ROUNDS = 6;
/** Covers the AI's thinking as well as its answer. */
const MAX_TOKENS = 3000;
const MAX_SENTENCE = 420;

const showSchema = z.object({
  sentence: z.string().describe("The answer, in one or two short sentences."),
  pieces: z.array(z.object({ type: pieceTypeSchema, result_id: z.string() })).describe("What to draw, best first. At most four."),
});

interface Options { db: Db; client: Anthropic | null; model: string; dailyLimit: number; tools: ToolContext }
type Emit = (event: ChatEvent) => void;

/** Turns one part of a tool result into something the browser can draw. The data is ours, never the AI's. */
export function makePiece(result: ToolResult, recipe: Recipe): Piece | null {
  const made = result.pieces[recipe.type];
  return made ? ({ type: recipe.type, title: made.title, recipe, data: made.data } as Piece) : null;
}

export function createChat({ db, client, model, dailyLimit, tools: context }: Options) {
  const usage = createUsage(db, dailyLimit, context.now);

  async function ask(user: User, { question, earlier }: z.output<typeof chatRequestSchema>, emit: Emit, signal: AbortSignal): Promise<void> {
    if (!client) return emit({ type: "error", text: "The chat needs an AI key. Everything else works without one." });
    const id = usage.start(user, model, question);
    if (id === null) return emit({ type: "error", text: `That's all ${dailyLimit} questions for today. They start again at midnight.` });

    const facts = noFacts();
    const results = new Map<string, { result: ToolResult; name: string; input: Record<string, unknown> }>();
    const tokens = { inputTokens: 0, outputTokens: 0 };
    const shown = new Set<string>();
    const state = { finished: false, sentence: "", rejected: [] as string[], tries: 0 };

    const data = (Object.keys(dataTools) as DataToolName[]).map((name) => {
      const { description, input: inputSchema, doing } = dataTools[name];
      return betaZodTool({
        name, description, inputSchema: inputSchema as z.ZodType<Record<string, unknown>>, strict: true,
        async run(input) {
          emit({ type: "status", text: doing });
          try {
            const result = await runDataTool(context, user, name, input);
            const resultId = `r${results.size + 1}`;
            results.set(resultId, { result, name, input });
            addFacts(facts, result.forAi);
            return JSON.stringify({ result_id: resultId, can_draw: Object.keys(result.pieces), ...result.forAi });
          } catch (error) {
            // The AI can put these right. Anything else is our bug, and its details stay here.
            if (error instanceof ToolInputError) throw error;
            if (error instanceof ZodError) throw new ToolInputError("That input isn't valid.");
            console.error(`Chat tool ${name} failed`, error);
            throw new ToolInputError("That tool isn't working right now.");
          }
        },
      });
    });

    const drawPieces = (wanted: { type: PieceType; result_id: string }[]) => {
      const problems: string[] = [];
      for (const { type, result_id: resultId } of wanted) {
        if (shown.size >= 4) break;
        const source = results.get(resultId);
        const piece = source && makePiece(source.result, { type, tool: source.name, input: source.input });
        if (!piece) {
          problems.push(source ? `${resultId} can't be drawn as ${type}. It can be: ${Object.keys(source.result.pieces).join(", ") || "nothing"}.` : `There is no result ${resultId}.`);
        } else if (!shown.has(`${resultId}/${type}`)) {
          shown.add(`${resultId}/${type}`);
          emit({ type: "piece", piece });
        }
      }
      return problems;
    };

    const show = betaZodTool({
      name: "show_pieces", inputSchema: showSchema, strict: true,
      description: "Shows the player your sentence and draws the pieces from results you already have. Call it once, last.",
      run({ sentence, pieces }) {
        const text = sentence.trim();
        const wrong = text === "" ? ["Write a sentence."] : checkSentence(text, facts);
        if (text.length > MAX_SENTENCE) wrong.push("Keep it to two short sentences.");
        if (wrong.length === 0) {
          state.sentence = text;
          emit({ type: "sentence", text });
        } else state.rejected.push(text);

        const missing = drawPieces(pieces);
        state.tries++;
        // One chance to put it right. After that the pieces stand on their own.
        if (state.tries >= 2 || (wrong.length === 0 && missing.length === 0)) {
          state.finished = true;
          return "Shown.";
        }
        throw new ToolInputError([...wrong, ...missing, "Call show_pieces again."].join(" "));
      },
    });

    let outcome = "failed";
    try {
      const today = localDay(context.now(), user.timezone);
      const before = earlier.map((turn) => `<earlier_question>${turn.question}</earlier_question>\n<you_answered>${turn.sentence}</you_answered>\n<tools_used>${turn.recipes.map(({ tool, input }) => `${tool} ${JSON.stringify(input)}`).join("; ")}</tools_used>`).join("\n");
      const runner = client.beta.messages.toolRunner({
        model, max_tokens: MAX_TOKENS, max_iterations: MAX_ROUNDS, thread: false,
        output_config: { effort: "low" },
        cache_control: { type: "ephemeral" },
        system: instructions,
        tools: [...data, show],
        messages: [{ role: "user", content: `${before ? `Earlier in this conversation. Get any numbers again with a tool.\n${before}\n\n` : ""}Today is ${today}.\n<question>${question}</question>` }],
      }, { signal });

      emit({ type: "status", text: "Reading your question" });
      outcome = "unfinished";
      for await (const message of runner) {
        const { input_tokens: fresh, cache_read_input_tokens: read, cache_creation_input_tokens: written, output_tokens: output } = message.usage;
        tokens.inputTokens += fresh + (read ?? 0) + (written ?? 0);
        tokens.outputTokens += output;
        if (message.stop_reason === "refusal") { outcome = "refused"; break; }
        // Cut off or malformed: its tool calls may be half written, so leave before they run.
        if (message.stop_reason !== "tool_use" && message.stop_reason !== "end_turn") { outcome = String(message.stop_reason); break; }
        if (message.stop_reason === "end_turn") {
          // It answered in plain text instead of using show_pieces. The same check applies.
          const text = message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join(" ").trim();
          if (text && text.length <= MAX_SENTENCE && checkSentence(text, facts).length === 0) {
            state.sentence = text;
            emit({ type: "sentence", text });
          } else if (text) state.rejected.push(text);
          break;
        }
        await runner.generateToolResponse(); // runs the tools now, so we can stop without paying for another round
        if (state.finished) break;
      }

      if (state.sentence) outcome = "answered";
      else if (shown.size > 0) {
        outcome = "pieces_only";
        emit({ type: "sentence", text: "Here's what your games show." });
      } else {
        // Nothing usable came back, but we may still have results worth showing.
        const [resultId, latest] = [...results].at(-1) ?? [];
        const type = latest && (Object.keys(latest.result.pieces)[0] as PieceType | undefined);
        if (resultId && type) {
          drawPieces([{ type, result_id: resultId }]);
          emit({ type: "sentence", text: "I couldn't put this into words, but here's what your games show." });
        } else emit({ type: "error", text: outcome === "refused" ? "I can't help with that one. Try a question about your games." : "I couldn't answer that. Try asking it another way." });
      }
    } catch (error) {
      if (signal.aborted) outcome = "stopped";
      else {
        outcome = tokens.inputTokens > 0 ? "error" : "failed";
        emit({ type: "error", text: explain(error) });
      }
    } finally {
      if (state.rejected.length > 0) console.warn(`Chat question ${id}: a sentence failed the number check`);
      usage.finish(id, { ...tokens, outcome, ...(state.rejected.length > 0 && { rejected: state.rejected.join("\n") }) });
      if (!signal.aborted) emit({ type: "done", remaining: usage.remaining(user) });
    }
  }

  return { ask, enabled: client !== null, remaining: usage.remaining };
}
export type Chat = ReturnType<typeof createChat>;

/** What to tell the player. The details go to our log, without the request itself. */
function explain(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    console.error("Claude refused our key. Check ANTHROPIC_API_KEY in .env.");
    return "The AI key isn't working. Check it in .env, then restart.";
  }
  if (error instanceof Anthropic.RateLimitError) return "The AI is busy. Try again in a minute.";
  if (error instanceof Anthropic.APIError) {
    console.error(`Claude answered ${error.status}: ${error.message}`);
    return "The AI isn't available right now. Try again soon.";
  }
  console.error("Chat failed", error);
  return "Something went wrong on our side.";
}
