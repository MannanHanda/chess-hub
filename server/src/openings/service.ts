import { replay } from "@chess-hub/shared/replay";
import type { Db } from "../db/connect.ts";
import type { ImportedGame } from "../sources/types.ts";
import { nameOpening, openingLookup, OPENINGS_VERSION, type OpeningName } from "./names.ts";
import { quickReplay } from "./quick-replay.ts";

type Playable = Pick<ImportedGame, "variant" | "initialFen"> & { sans: string[] };
/** An imported game after we have played it through ourselves. */
export type ReplayedGame = ImportedGame & { endPosition: string };

const breathe = () => new Promise((next) => setImmediate(next));

/** Plays a game through once, for its opening's name and where it ended. We only know the rules of normal chess. */
function playThrough(game: Playable): { opening: OpeningName | null; endPosition: string } {
  if (game.variant !== "standard") return { opening: null, endPosition: "" };
  // chess.js takes over for a game from another start, or with a move the quick way isn't sure of.
  const { fens, squares, cutShort } = (game.initialFen ? null : quickReplay(game.sans)) ?? replay(game.sans, game.initialFen);
  const last = squares.at(-1);
  const pieces = fens.at(-1)?.split(" ", 1)[0] ?? "";
  return {
    // Only a game from the normal start has an opening.
    opening: game.initialFen ? null : nameOpening(fens, openingLookup()),
    endPosition: cutShort ? "" : last ? `${pieces} ${last.from}${last.to}` : pieces,
  };
}

/** Gives freshly imported games our own opening names, so both sites use the same ones, and the position they ended in. */
export async function replayImported(games: ImportedGame[]): Promise<ReplayedGame[]> {
  const replayed: ReplayedGame[] = [];
  for (const game of games) {
    const { opening, endPosition } = playThrough({ ...game, sans: game.moves.map((move) => move.san) });
    replayed.push({ ...game, openingName: opening?.name ?? null, eco: opening?.eco ?? null, endPosition });
    await breathe(); // a busy month is hundreds of games: let web requests in between
  }
  return replayed;
}

/** Does the same for saved games that an older version played through, a few at a time. Safe to stop and restart. */
export async function replayOldGames(db: Db): Promise<number> {
  const next = db.prepare(`
    SELECT id, account_id AS accountId, variant, initial_fen AS initialFen, opening_name AS oldName,
      (SELECT group_concat(san, ' ' ORDER BY ply) FROM game_moves WHERE game_id = games.id) AS sans
    FROM games WHERE opening_version < ? LIMIT 50`);
  const update = db.prepare("UPDATE games SET opening_name = ?, eco = ?, end_position = ?, opening_version = ? WHERE id = ?");
  const changed = db.prepare("UPDATE linked_accounts SET data_version = data_version + 1 WHERE id = ?");
  type Row = Omit<Playable, "sans"> & { id: number; accountId: number; oldName: string | null; sans: string | null };
  let count = 0;
  for (;;) {
    if (!db.open) return count;
    const games = next.all(OPENINGS_VERSION) as Row[];
    if (games.length === 0) return count;
    const replayed: (ReturnType<typeof playThrough> & Row)[] = [];
    for (const game of games) {
      replayed.push({ ...game, ...playThrough({ ...game, sans: game.sans?.split(" ") ?? [] }) });
      await breathe();
    }
    if (!db.open) return count;
    db.transaction(() => {
      for (const { id, opening, endPosition } of replayed) update.run(opening?.name ?? null, opening?.eco ?? null, endPosition, OPENINGS_VERSION, id);
      // The stats only need working out again if a name really changed.
      const renamed = replayed.filter((game) => (game.opening?.name ?? null) !== game.oldName);
      for (const id of new Set(renamed.map((game) => game.accountId))) changed.run(id);
    })();
    count += games.length;
  }
}
