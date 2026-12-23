import { replay } from "@chess-hub/shared/replay";
import type { Db } from "../db/connect.ts";
import type { ImportedGame } from "../sources/types.ts";
import { fewestPieces, nameOpening, openingLookup, OPENINGS_VERSION, type OpeningName } from "./names.ts";

type Nameable = Pick<ImportedGame, "variant" | "initialFen"> & { sans: string[] };

const breathe = () => new Promise((next) => setImmediate(next));

/** Only normal games from the normal start have an opening. */
function nameOf(game: Nameable) {
  if (game.variant !== "standard" || game.initialFen) return null;
  return nameOpening(replay(game.sans, null, fewestPieces()).fens, openingLookup());
}

/** Gives freshly imported games our own opening names, so both sites use the same ones. */
export async function nameImported(games: ImportedGame[]): Promise<ImportedGame[]> {
  const named: ImportedGame[] = [];
  for (const game of games) {
    const opening = nameOf({ ...game, sans: game.moves.map((move) => move.san) });
    named.push({ ...game, openingName: opening?.name ?? null, eco: opening?.eco ?? null });
    await breathe(); // replaying takes about 5 ms a game: let web requests in between
  }
  return named;
}

/** Names saved games that were named by an older version, a few at a time. Safe to stop and restart. */
export async function renameOldGames(db: Db): Promise<number> {
  const next = db.prepare(`
    SELECT id, account_id AS accountId, variant, initial_fen AS initialFen,
      (SELECT group_concat(san, ' ' ORDER BY ply) FROM game_moves WHERE game_id = games.id) AS sans
    FROM games WHERE opening_version < ? LIMIT 50`);
  const update = db.prepare("UPDATE games SET opening_name = ?, eco = ?, opening_version = ? WHERE id = ?");
  const changed = db.prepare("UPDATE linked_accounts SET data_version = data_version + 1 WHERE id = ?");
  let count = 0;
  for (;;) {
    if (!db.open) return count;
    const games = next.all(OPENINGS_VERSION) as (Omit<Nameable, "sans"> & { id: number; accountId: number; sans: string | null })[];
    if (games.length === 0) return count;
    const named: { id: number; opening: OpeningName | null }[] = [];
    for (const game of games) {
      named.push({ id: game.id, opening: nameOf({ ...game, sans: game.sans?.split(" ") ?? [] }) });
      await breathe();
    }
    if (!db.open) return count;
    db.transaction(() => {
      for (const { id, opening } of named) update.run(opening?.name ?? null, opening?.eco ?? null, OPENINGS_VERSION, id);
      for (const id of new Set(games.map((game) => game.accountId))) changed.run(id);
    })();
    count += games.length;
  }
}
