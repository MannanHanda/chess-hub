import { withTimeSpent, type Ending, type Result } from "@chess-hub/shared";
import { z } from "zod";
import { pgnHeader, readMoves } from "./pgn.ts";
import type { PoliteClient } from "./polite-client.ts";
import type { GameSource, ImportedGame } from "./types.ts";

const API = "https://api.chess.com/pub";
const NORMAL_START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const DAY_MS = 86_400_000;

const playerSchema = z.object({ username: z.string(), url: z.string() });
const archivesSchema = z.object({ archives: z.array(z.string().startsWith(`${API}/player/`)) });
const sideSchema = z.object({ username: z.string(), rating: z.number().nullish(), result: z.string() });
export const gameSchema = z.object({
  url: z.string(),
  uuid: z.string().optional(),
  pgn: z.string().default(""),
  time_control: z.string(),
  end_time: z.number(),
  rated: z.boolean(),
  time_class: z.enum(["bullet", "blitz", "rapid", "daily"]),
  rules: z.string(),
  initial_setup: z.string().optional(),
  white: sideSchema,
  black: sideSchema,
});
export const monthSchema = z.object({ games: z.array(z.unknown()) });
type ChesscomGame = z.infer<typeof gameSchema>;

/** What each side's result code means. A code not listed here is logged, never guessed. */
const endings: Record<string, Ending> = {
  checkmated: "checkmate", resigned: "resignation", timeout: "time", abandoned: "abandoned",
  agreed: "agreement", repetition: "repetition", stalemate: "stalemate",
  insufficient: "insufficient", timevsinsufficient: "insufficient", "50move": "fifty_move",
  aborted: "other", // cut off part-way, usually when an arena ends. Nobody won, so no result.
};
const draws = new Set(["agreed", "repetition", "stalemate", "insufficient", "timevsinsufficient", "50move"]);
const losses = new Set(["checkmated", "resigned", "timeout", "abandoned"]);

function readResult(mine: string, theirs: string): { result: Result | null; ending: Ending } {
  const code = mine === "win" ? theirs : mine;
  const ending = endings[code];
  if (!ending) console.warn(`Unknown Chess.com result code: ${code}`);
  let result: Result | null = null;
  if (mine === "win") result = "win";
  else if (theirs === "win" || losses.has(mine)) result = "loss";
  else if (draws.has(mine)) result = "draw";
  return { result, ending: ending ?? "other" };
}

/** "60", "180+2", or "1/86400" (one move a day, which has no running clock). */
function readTimeControl(text: string) {
  const match = /^(\d+)(?:\+(\d+))?$/.exec(text);
  return match ? { base: Number(match[1]), increment: Number(match[2] ?? 0) } : { base: null, increment: null };
}

function readStart(pgn: string): number | null {
  const date = pgnHeader(pgn, "UTCDate");
  const time = pgnHeader(pgn, "UTCTime");
  const at = date && time ? Date.parse(`${date.replaceAll(".", "-")}T${time}Z`) : NaN;
  return Number.isNaN(at) ? null : at;
}

/** "…/openings/Caro-Kann-Defense-2.d4" becomes "Caro Kann Defense". A stopgap name. */
function readOpening(pgn: string): string | null {
  const slug = pgnHeader(pgn, "ECOUrl")?.split("/openings/")[1];
  if (!slug) return null;
  return decodeURIComponent(slug).replace(/-?\.{0,3}\d+\..*$/, "").replaceAll("-", " ").trim() || null;
}

export function toImportedGame(game: ChesscomGame, username: string): ImportedGame {
  const iAmWhite = game.white.username.toLowerCase() === username.toLowerCase();
  const me = iAmWhite ? game.white : game.black;
  const opponent = iAmWhite ? game.black : game.white;
  const { base, increment } = readTimeControl(game.time_control);
  const initialFen = game.initial_setup && game.initial_setup !== NORMAL_START ? game.initial_setup : null;

  return {
    sourceGameId: game.uuid ?? game.url,
    url: game.url,
    startedAt: readStart(game.pgn),
    playedAt: game.end_time * 1000,
    timeClass: game.time_class,
    baseSeconds: base,
    incrementSeconds: increment,
    rated: game.rated,
    variant: game.rules === "chess" ? "standard" : game.rules,
    initialFen,
    myColour: iAmWhite ? "white" : "black",
    myRating: me.rating ?? null,
    oppName: opponent.username,
    oppRating: opponent.rating ?? null,
    ...readResult(me.result, opponent.result),
    openingName: readOpening(game.pgn),
    eco: pgnHeader(game.pgn, "ECO"),
    pgn: game.pgn,
    moves: withTimeSpent(readMoves(game.pgn), {
      baseMs: base === null ? null : base * 1000,
      incrementMs: (increment ?? 0) * 1000,
      blackStarts: initialFen?.split(" ")[1] === "b",
    }),
  };
}

/** The moment after which a month's archive has stopped changing (with two days to settle). */
function settledAt(archive: string): number {
  const [year, month] = archive.split("/").slice(-2).map(Number);
  return Date.UTC(year!, month!) + 2 * DAY_MS;
}

export function createChesscomSource(client: PoliteClient, now = Date.now): GameSource {
  const player = (username: string) => `${API}/player/${encodeURIComponent(username.toLowerCase())}`;

  return {
    id: "chesscom",
    name: "Chess.com",

    async findPlayer(username) {
      const { status, body } = await client.get(player(username), { priority: "interactive" });
      if (status !== 200) return null;
      // The profile address keeps the capital letters the player chose.
      const found = playerSchema.parse(body);
      return found.url.split("/").at(-1) ?? found.username;
    },

    async *sync({ username, full, checkpoint }) {
      const list = await client.get(`${player(username)}/games/archives`);
      const archives = list.status === 200 ? archivesSchema.parse(list.body).archives : [];
      const newestFirst = archives.toSorted().reverse();
      const total = newestFirst.length;
      yield { games: [], progress: { done: 0, total, unit: "months" } };

      for (const [index, archive] of newestFirst.entries()) {
        const progress = { done: index + 1, total, unit: "months" as const };
        const saved = full ? undefined : checkpoint(archive);
        if (saved?.complete) {
          yield { games: [], progress };
          continue;
        }

        // The ETag is the site's fingerprint of what we already have. If nothing has
        // changed it answers 304 with no body, which saves downloading it all again.
        const askedAt = now();
        const month = await client.get(archive, { headers: saved?.etag ? { "If-None-Match": saved.etag } : {} });
        const complete = askedAt > settledAt(archive);
        if (month.status === 304) {
          yield {
            games: [], progress,
            checkpoint: { resource: archive, etag: saved?.etag, complete, gameCount: saved?.gameCount },
          };
        } else if (month.status === 200) {
          const { games } = monthSchema.parse(month.body);
          yield {
            games: games.flatMap((raw) => {
              const game = gameSchema.safeParse(raw);
              // One odd game shouldn't stop a whole import. The saved count will show it.
              if (!game.success) console.warn(`Skipped a Chess.com game we couldn't read in ${archive}`, game.error.issues);
              return game.success ? [toImportedGame(game.data, username)] : [];
            }),
            progress,
            checkpoint: { resource: archive, etag: month.etag, complete, gameCount: games.length },
          };
        } else {
          // 404 or 410: the site lists this month but has nothing in it.
          yield { games: [], progress, checkpoint: { resource: archive, complete, gameCount: 0 } };
        }
      }
    },
  };
}
