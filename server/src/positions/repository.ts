import {
  choices, KNOWN_DEPTH, SMALL_SAMPLE,
  type Colour, type ChoicesReport, type GameFilter, type GameMemory, type MoveRecord, type MoveResults, type PositionReport, type Tally,
} from "@chess-hub/shared";
import { replay } from "@chess-hub/shared/replay";
import type { Db } from "../db/connect.ts";
import { filterSql, type GameRepository } from "../games/repository.ts";
import { AppError } from "../http/errors.ts";
import type { User } from "../http/user.ts";
import { nameOpening, openingLookup, OPENINGS_VERSION, positionKey } from "../openings/names.ts";
import { fingerprint } from "../openings/positions.ts";
import { quickReplay } from "../openings/quick-replay.ts";
import { createCache } from "../stats/cache.ts";

const RECENT = 6;
const CHOICES_SENT = 40;
/** After ten moves each, no position in 13,000 real games had two moves worth comparing. */
const CHOICE_DEPTH = 20;
/** With this many games in a position, the newest few are found quicker by looking through the newest games. */
const COMMON = 1000;

const tallied = "COUNT(*) AS games, SUM(p.points = 2) AS wins, SUM(p.points = 1) AS draws, SUM(p.points = 0) AS losses";
/** One person may have an account on each site. Their positions are found account by account. */
const mine = "FROM linked_accounts a CROSS JOIN game_positions p ON p.account_id = a.id";
const nothing: Tally = { games: 0, wins: 0, draws: 0, losses: 0 };
const add = (sum: Tally, one: Tally): Tally =>
  ({ games: sum.games + one.games, wins: sum.wins + one.wins, draws: sum.draws + one.draws, losses: sum.losses + one.losses });

/** The positions on the way through a list of moves, or null if one of them isn't legal. */
function positionsOf(moves: readonly string[]): string[] | null {
  const { fens, cutShort } = quickReplay(moves) ?? replay(moves, null);
  return cutShort ? null : fens;
}

/** Answers "I've been here before: what did I play, and how did it go?" */
export function createPositionRepository(db: Db, games: GameRepository, version: (user: User) => string) {
  // The + keeps SQLite on the short list of games to go through, which is nearly always empty, and off this player's whole history.
  const waiting = db.prepare("SELECT COUNT(*) FROM games WHERE +user_id = ? AND opening_version < ?").pluck();
  const waitingFor = (user: User) => waiting.get(user.id, OPENINGS_VERSION) as number;

  /** Which rows a filter picks. Games only need looking at when something other than the colour was chosen. */
  function scope(user: User, { colour, ...rest }: GameFilter) {
    const side = colour ? `AND p.as_white = ${colour === "white" ? 1 : 0}` : "";
    if (Object.values(rest).every((value) => value === undefined)) return { from: mine, where: `a.user_id = @userId ${side}`, values: { userId: user.id } };
    const { where, values } = filterSql(user, rest);
    // Picking the games first and then ticking positions off against that list reads the games once, in order.
    // Joining the two looks up a game for every row, all over the file: 9 seconds instead of 1 for 130,000 games.
    return { from: mine, where: `a.user_id = @userId ${side} AND p.game_id IN (SELECT g.id FROM games g WHERE ${where})`, values };
  }

  /** What was played from one position, most often first. A null move is a game that ended there. */
  function played(user: User, filter: GameFilter, position: number) {
    const { from, where, values } = scope(user, filter);
    const rows = db.prepare(`SELECT p.move AS san, ${tallied} ${from} WHERE ${where} AND p.position = @position GROUP BY p.move ORDER BY games DESC, san`)
      .all({ ...values, position }) as (Tally & { san: string | null })[];
    return {
      reached: rows.reduce(add, nothing),
      moves: rows.filter((row): row is MoveRecord => row.san !== null),
      ended: rows.find((row) => row.san === null)?.games ?? 0,
    };
  }

  function newest(user: User, filter: GameFilter, position: number, games: number) {
    const { where, values } = filterSql(user, filter);
    // CROSS JOIN tells SQLite to keep to the order written here.
    const from = games >= COMMON
      ? "FROM games g CROSS JOIN game_positions p ON p.account_id = g.account_id AND p.position = @position AND p.game_id = g.id WHERE"
      : `${mine} AND p.position = @position CROSS JOIN games g ON g.id = p.game_id WHERE a.user_id = @userId AND`;
    return db.prepare(`SELECT g.id, p.ply ${from} ${where} ORDER BY g.played_at DESC, g.id DESC LIMIT ${RECENT}`).all({ ...values, position }) as { id: number; ply: number }[];
  }

  const cached = createCache<Omit<ChoicesReport, "waiting">>(100);
  const lineOf = db.prepare("SELECT san FROM game_moves WHERE game_id = ? AND ply <= ? ORDER BY ply").pluck();
  function findChoices(user: User, filter: GameFilter): Omit<ChoicesReport, "waiting"> {
    const { from, where, values } = scope(user, filter);
    // Only positions where it was the player's turn: White moves after an even number of moves. MIN picks a game that got here soonest, and the game's number comes from that same row.
    const rows = db.prepare(`
      SELECT p.position, p.move, MIN(p.ply) AS ply, p.game_id AS gameId, ${tallied} ${from}
      WHERE ${where} AND p.ply < ${CHOICE_DEPTH} AND p.move IS NOT NULL AND p.ply % 2 = 1 - p.as_white
      GROUP BY p.position, p.move HAVING COUNT(*) >= ${SMALL_SAMPLE}`).all(values) as MoveResults[];
    const { compared, list } = choices(rows);
    return {
      compared, places: list.length,
      list: list.slice(0, CHOICES_SENT).map(({ position: _position, gameId, ply, ...choice }) => ({ ...choice, colour: ply % 2 === 0 ? "white" as const : "black" as const, line: lineOf.all(gameId, ply) as string[] })),
    };
  }

  const oneGame = db.prepare(`SELECT my_colour AS colour, played_at AS playedAt, variant = 'standard' AND initial_fen IS NULL AS usual FROM games WHERE id = ? AND user_id = ?`);
  const movesOf = db.prepare("SELECT san FROM game_moves WHERE game_id = ? ORDER BY ply").pluck();
  const cameBefore = db.prepare(`
    SELECT 1 ${mine} JOIN games g ON g.id = p.game_id
    WHERE a.user_id = @userId AND p.as_white = @asWhite AND p.position = @position AND (g.played_at, g.id) < (@playedAt, @id) LIMIT 1`).pluck();

  return {
    report(user: User, line: readonly string[], filter: GameFilter & { colour: Colour }): PositionReport {
      const fens = positionsOf(line);
      if (!fens) throw new AppError(400, "Those moves can't be played");
      const position = fingerprint(fens.at(-1)!);
      const { reached, moves, ended } = played(user, filter, position);
      const recent = newest(user, filter, position, reached.games);
      const names = openingLookup();
      const summaries = games.summaries(user, recent.map((game) => game.id));
      return {
        opening: nameOpening(fens, names),
        reached, ended,
        moves: moves.map((move) => {
          const after = positionsOf([...line, move.san])?.at(-1);
          return { ...move, opening: (after && names[positionKey(after)]?.[1]) || null };
        }),
        recent: summaries.map((game) => ({ game, ply: recent.find(({ id }) => id === game.id)!.ply })),
        waiting: waitingFor(user),
      };
    },

    choices(user: User, filter: GameFilter): ChoicesReport {
      const left = waitingFor(user);
      const find = () => findChoices(user, filter);
      // Half-finished answers aren't worth keeping.
      return { ...(left > 0 ? find() : cached(`${user.id}|${user.timezone}|${version(user)}|${JSON.stringify(filter)}`, find)), waiting: left };
    },

    /** Sets one game beside all the player's others with the same colour. */
    memory(user: User, id: number): GameMemory {
      const game = oneGame.get(id, user.id) as { colour: Colour; playedAt: number; usual: number } | undefined;
      if (!game) throw new AppError(404, "We can't find that game");
      const fens = game.usual ? positionsOf(movesOf.all(id) as string[])?.slice(0, KNOWN_DEPTH + 1) : null;
      if (!fens) return { steps: [], newFrom: null, waiting: 0 };
      const positions = fens.map(fingerprint);
      const asWhite = game.colour === "white" ? 1 : 0;
      let newFrom = positions.length;
      while (newFrom > 0 && !cameBefore.get({ userId: user.id, asWhite, position: positions[newFrom - 1], playedAt: game.playedAt, id })) newFrom--;
      return {
        steps: positions.map((position) => { const { reached, moves } = played(user, { colour: game.colour }, position); return { reached, moves: moves.slice(0, 4) }; }),
        newFrom: newFrom === positions.length ? null : newFrom, waiting: waitingFor(user),
      };
    },
  };
}
export type PositionRepository = ReturnType<typeof createPositionRepository>;
