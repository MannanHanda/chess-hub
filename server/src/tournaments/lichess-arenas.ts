import { timeClassSchema, type OnlineEvent, type StatGame, type TimeClass } from "@chess-hub/shared";
import { z } from "zod";
import type { PoliteClient } from "../sources/polite-client.ts";

const KEEP_MS = 10 * 60_000;
/** After a failure, leave Lichess alone for a while. */
const RETRY_MS = 60_000;
const SHOWN = 5;
/** A tournament with less than this left isn't worth joining. */
const WORTH_JOINING_MS = 15 * 60_000;

const arenaSchema = z.object({
  id: z.string().regex(/^\w+$/), fullName: z.string(), rated: z.boolean(), nbPlayers: z.number(),
  clock: z.object({ limit: z.number(), increment: z.number() }), variant: z.object({ key: z.string() }), perf: z.object({ key: z.string() }),
  startsAt: z.number(), finishesAt: z.number(),
  minRatedGames: z.object({ nb: z.number() }).optional(), maxRating: z.object({ rating: z.number() }).optional(), minRating: z.object({ rating: z.number() }).optional(),
  onlyTitled: z.boolean().optional(), teamMember: z.string().optional(), private: z.boolean().optional(), teamBattle: z.unknown().optional(),
});
type Arena = z.infer<typeof arenaSchema>;
const listSchema = z.object({ created: z.array(z.unknown()), started: z.array(z.unknown()) });

const speeds: Record<string, TimeClass> = { ultraBullet: "ultrabullet", bullet: "bullet", blitz: "blitz", rapid: "rapid", classical: "classical" };

/** Tournaments this player could really enter, in the time controls they play, soonest first. */
export function suitable(arenas: readonly Arena[], history: readonly StatGame[], now: number): OnlineEvent[] {
  const lichess = history.filter((game) => game.source === "lichess" && game.rated && game.rating !== null);
  const own = Object.fromEntries(timeClassSchema.options.map((speed) => {
    const games = lichess.filter((game) => game.timeClass === speed);
    const last = games.reduce<StatGame | null>((newest, game) => (newest && newest.playedAt >= game.playedAt ? newest : game), null);
    return [speed, { games: games.length, rating: last?.rating ?? null, plays: history.filter((game) => game.timeClass === speed).length >= history.length / 10 }];
  })) as Record<TimeClass, { games: number; rating: number | null; plays: boolean }>;

  return arenas.flatMap((arena): OnlineEvent[] => {
    const timeClass = speeds[arena.perf.key];
    if (!timeClass || arena.variant.key !== "standard") return [];
    if (arena.private || arena.teamMember || arena.teamBattle || arena.onlyTitled) return [];
    if (arena.finishesAt - now < WORTH_JOINING_MS) return [];
    const me = own[timeClass];
    // A rating limit we can't check counts as "no". Lichess has the final say either way.
    if (arena.maxRating && (me.rating === null || me.rating > arena.maxRating.rating)) return [];
    if (arena.minRating && (me.rating === null || me.rating < arena.minRating.rating)) return [];
    if (history.length > 0 && !me.plays) return [];
    return [{
      id: arena.id, name: arena.fullName, url: `https://lichess.org/tournament/${arena.id}`, timeClass,
      baseSeconds: arena.clock.limit, incrementSeconds: arena.clock.increment, startsAt: arena.startsAt, finishesAt: arena.finishesAt, players: arena.nbPlayers,
      gamesNeeded: Math.max(0, (arena.minRatedGames?.nb ?? 0) - me.games),
    }];
  }).sort((a, b) => a.startsAt - b.startsAt)
    // "Hourly Bullet Arena" comes round again and again. Once is enough.
    .filter((event, index, all) => all.findIndex((other) => other.name === event.name) === index).slice(0, SHOWN);
}

/** One copy of Lichess's list for everyone, asked for at most every ten minutes and only when someone looks. */
export function createArenaList(client: PoliteClient, now: () => number) {
  let kept: { arenas: Arena[] | null; until: number } | null = null;
  let asking: Promise<Arena[] | null> | null = null;

  async function ask(): Promise<Arena[] | null> {
    try {
      const { status, body } = await client.get("https://lichess.org/api/tournament", { priority: "interactive", timeoutMs: 10_000, headers: { Accept: "application/json" } });
      if (status !== 200) throw new Error(`Lichess answered ${status}`);
      const { started, created } = listSchema.parse(body);
      // One we can't read is skipped, so a new kind of tournament doesn't lose us the rest.
      const arenas = [...started, ...created].flatMap((item) => { const arena = arenaSchema.safeParse(item); return arena.success ? [arena.data] : []; });
      kept = { arenas, until: now() + KEEP_MS };
      return arenas;
    } catch (error) {
      console.warn("No tournaments from Lichess:", error instanceof Error ? error.message : error);
      kept = { arenas: null, until: now() + RETRY_MS };
      return null;
    } finally { asking = null; }
  }
  return (): Promise<Arena[] | null> => {
    if (kept && kept.until > now()) return Promise.resolve(kept.arenas);
    return (asking ??= ask());
  };
}
