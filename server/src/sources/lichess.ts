import { withTimeSpent, type Colour, type Ending, type Result, type TimeClass } from "@chess-hub/shared";
import { replay } from "@chess-hub/shared/replay";
import { z } from "zod";
import { pgnHeader } from "./pgn.ts";
import type { PoliteClient } from "./polite-client.ts";
import { SourceError, type GameSource, type ImportedGame, type SyncRequest, type SyncStep } from "./types.ts";

const API = "https://lichess.org/api";
/** Games per request. Small enough that a person waiting for Lichess gets a turn in between. */
const PAGE = 300;
/** Games saved at a time, so memory use stays the same however many games there are. */
const BATCH = 50;
/** Lichess finds games by when they began, so look back a little for ones that ended late. */
const OVERLAP_MS = 3 * 86_400_000;

const userSchema = z.object({
  username: z.string(),
  disabled: z.boolean().optional(),
  count: z.object({ all: z.number() }).optional(),
});
const sideSchema = z.object({
  user: z.object({ name: z.string(), id: z.string() }).optional(),
  aiLevel: z.number().optional(),
  rating: z.number().optional(),
  ratingDiff: z.number().optional(),
});
export const lichessGameSchema = z.object({
  id: z.string(),
  rated: z.boolean(),
  variant: z.string(),
  speed: z.string(),
  createdAt: z.number(),
  lastMoveAt: z.number(),
  status: z.string(),
  players: z.object({ white: sideSchema, black: sideSchema }),
  winner: z.enum(["white", "black"]).optional(),
  initialFen: z.string().optional(),
  moves: z.string().default(""),
  clocks: z.array(z.number()).optional(),
  clock: z.object({ initial: z.number(), increment: z.number() }).optional(),
  pgn: z.string().default(""),
});
type LichessGame = z.infer<typeof lichessGameSchema>;

/** UltraBullet has its own rating on Lichess, so it stays separate from bullet. */
const timeClasses: Record<string, TimeClass> = {
  ultraBullet: "ultrabullet", bullet: "bullet", blitz: "blitz", rapid: "rapid", classical: "classical", correspondence: "daily",
};
const endings: Record<string, Ending> = {
  mate: "checkmate", resign: "resignation", outoftime: "time", timeout: "abandoned", noStart: "abandoned",
  stalemate: "stalemate", insufficientMaterialClaim: "insufficient", draw: "agreement",
  cheat: "other", variantEnd: "other", aborted: "other", unknownFinish: "other",
};
const drawn = new Set(["draw", "stalemate", "outoftime", "insufficientMaterialClaim"]);

function readResult(game: LichessGame, mine: Colour, moves: string[]): { result: Result | null; ending: Ending } {
  let ending = endings[game.status];
  if (!ending) console.warn(`Unknown Lichess status: ${game.status}`);
  if (game.winner) return { result: game.winner === mine ? "win" : "loss", ending: ending ?? "other" };
  if (!drawn.has(game.status)) return { result: null, ending: ending ?? "other" };
  // Lichess calls most draws just "draw". The final position says which kind.
  if (game.status === "draw" && game.variant === "standard") ending = replay(moves, null).draw ?? "agreement";
  // Out of time, but the other side couldn't have given checkmate.
  if (game.status === "outoftime") ending = "insufficient";
  return { result: "draw", ending: ending ?? "other" };
}

export function toImportedGame(game: LichessGame, username: string): ImportedGame | null {
  const timeClass = timeClasses[game.speed];
  if (!timeClass) return null;
  const mine: Colour = game.players.white.user?.id === username.toLowerCase() ? "white" : "black";
  const me = game.players[mine];
  const opponent = game.players[mine === "white" ? "black" : "white"];
  const moves = game.moves.split(" ").filter(Boolean);
  // Lichess gives the rating before the game and the change. We store the rating after.
  const after = (side: typeof me) => (side.rating === undefined ? null : side.rating + (side.ratingDiff ?? 0));

  return {
    sourceGameId: game.id,
    url: `https://lichess.org/${game.id}${mine === "black" ? "/black" : ""}`,
    startedAt: game.createdAt,
    playedAt: game.lastMoveAt,
    timeClass,
    baseSeconds: game.clock?.initial ?? null,
    incrementSeconds: game.clock?.increment ?? null,
    rated: game.rated,
    variant: game.variant,
    initialFen: game.initialFen ?? null,
    myColour: mine,
    myRating: after(me),
    oppName: opponent.user?.name ?? (opponent.aiLevel ? `Stockfish level ${opponent.aiLevel}` : "Anonymous"),
    oppRating: after(opponent),
    ...readResult(game, mine, moves),
    openingName: pgnHeader(game.pgn, "Opening"),
    eco: pgnHeader(game.pgn, "ECO"),
    pgn: game.pgn,
    moves: withTimeSpent(
      moves.map((san, index) => {
        const hundredths = game.clocks?.[index];
        return { san, clockMs: hundredths === undefined ? null : hundredths * 10 };
      }),
      {
        baseMs: game.clock ? game.clock.initial * 1000 : null,
        incrementMs: (game.clock?.increment ?? 0) * 1000,
        blackStarts: game.initialFen?.split(" ")[1] === "b",
      },
    ),
  };
}

/** Reads one line at a time as they arrive, instead of waiting for (and holding) the lot. */
export async function* readLines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of body) {
    rest += decoder.decode(chunk, { stream: true });
    const lines = rest.split("\n");
    rest = lines.pop()!;
    for (const line of lines) if (line.trim()) yield line;
  }
  rest += decoder.decode();
  if (rest.trim()) yield rest;
}

interface Batch { games: ImportedGame[]; seen: number; oldest: number; newest: number }

export function createLichessSource(client: PoliteClient, now = Date.now): GameSource {
  const user = (username: string) => `${API}/user/${encodeURIComponent(username)}`;

  /** One request's worth of games, handed over in small batches while still downloading. */
  async function* page(username: string, query: Record<string, string>): AsyncGenerator<Batch> {
    const search = new URLSearchParams({ clocks: "true", opening: "true", pgnInJson: "true", max: String(PAGE), ...query });
    const { response, close } = await client.open(`${API}/games/user/${encodeURIComponent(username)}?${search}`, {
      headers: { Accept: "application/x-ndjson" },
      timeoutMs: 300_000,
    });
    try {
      if (response.status === 404) return;
      if (response.status !== 200 || !response.body) throw new SourceError("unavailable", "Lichess is having problems. Try again soon.");
      let batch: Batch = { games: [], seen: 0, oldest: Infinity, newest: 0 };
      for await (const line of readLines(response.body)) {
        const parsed = lichessGameSchema.safeParse(JSON.parse(line));
        batch.seen++;
        if (parsed.success) {
          batch.oldest = Math.min(batch.oldest, parsed.data.createdAt);
          batch.newest = Math.max(batch.newest, parsed.data.createdAt);
          const game = toImportedGame(parsed.data, username);
          if (game) batch.games.push(game);
        } else console.warn("Skipped a Lichess game we couldn't read", parsed.error.issues);
        if (batch.seen === BATCH) {
          yield batch;
          batch = { games: [], seen: 0, oldest: Infinity, newest: 0 };
        }
      }
      if (batch.seen > 0) yield batch;
    } catch (error) {
      if (error instanceof SourceError) throw error;
      console.error("Lichess stream stopped", error);
      throw new SourceError("unavailable", "The connection to Lichess stopped part-way.");
    } finally {
      await close();
    }
  }

  /**
   * Two directions. "older" works back from the day of the first import until there is
   * nothing left. "newer" picks up what has been played since. Each remembers its place.
   */
  async function* sync({ username, full, checkpoint }: SyncRequest): AsyncGenerator<SyncStep> {
    const profile = await client.get(user(username));
    const listed = profile.status === 200 ? (userSchema.parse(profile.body).count?.all ?? null) : null;
    const older = full ? undefined : checkpoint("older");
    const newer = full ? undefined : checkpoint("newer");
    const progress = (done: number, finished = false) => ({
      done, total: finished || listed === null ? (finished ? done : null) : Math.max(listed, done), unit: "games" as const,
    });

    let done = older?.gameCount ?? 0;
    if (!older?.complete) {
      let until = older?.cursor ?? now();
      yield {
        games: [], progress: progress(done),
        // Written down first, so games played during a long import are found next time.
        ...(!newer && { checkpoint: { resource: "newer", cursor: until, complete: false } }),
      };
      for (;;) {
        let seen = 0;
        let oldest = until;
        for await (const batch of page(username, { until: String(until), sort: "dateDesc" })) {
          seen += batch.seen;
          done += batch.seen;
          oldest = Math.min(oldest, batch.oldest);
          yield { games: batch.games, progress: progress(done), checkpoint: { resource: "older", cursor: oldest, complete: false, gameCount: done } };
        }
        if (seen < PAGE) break;
        // Asking again from the oldest game repeats that one, and never skips a game that
        // began at the same moment. Repeats are thrown away when saving.
        until = oldest < until ? oldest : until - 1;
      }
      yield { games: [], progress: progress(done), checkpoint: { resource: "older", cursor: until, complete: true, gameCount: done } };
    }

    if (newer) {
      const start = newer.cursor ?? 0;
      let since = start - OVERLAP_MS;
      for (;;) {
        let seen = 0;
        let newest = since;
        for await (const batch of page(username, { since: String(since), sort: "dateAsc" })) {
          seen += batch.seen;
          newest = Math.max(newest, batch.newest);
          yield { games: batch.games, progress: progress(done), checkpoint: { resource: "newer", cursor: Math.max(start, newest), complete: false } };
        }
        if (seen < PAGE) break;
        since = newest > since ? newest : since + 1;
      }
    }
    yield { games: [], progress: progress(done, true) };
  }

  return {
    id: "lichess",
    name: "Lichess",
    async findPlayer(username) {
      const { status, body } = await client.get(user(username), { priority: "interactive" });
      if (status !== 200) return null;
      const found = userSchema.parse(body);
      return found.disabled ? null : found.username;
    },
    sync,
  };
}
