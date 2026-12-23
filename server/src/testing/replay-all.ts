// Replays every standard game in the local database and reports any illegal move.
// Run it with: npx tsx server/src/testing/replay-all.ts
import { replay } from "@chess-hub/shared/replay";
import { openDatabase } from "../db/connect.ts";

const db = openDatabase();
const games = db.prepare(`
  SELECT g.id, g.initial_fen AS fen, g.time_class AS timeClass, group_concat(m.san, ' ' ORDER BY m.ply) AS moves
  FROM games g JOIN game_moves m ON m.game_id = g.id WHERE g.variant = 'standard' GROUP BY g.id`);
const checked: Record<string, number> = {};
const broken: number[] = [];
for (const game of games.iterate() as Iterable<{ id: number; fen: string | null; timeClass: string; moves: string }>) {
  checked[game.timeClass] = (checked[game.timeClass] ?? 0) + 1;
  if (replay(game.moves.split(" "), game.fen).cutShort) broken.push(game.id);
}
console.log("Replayed", checked, broken.length === 0 ? "with no illegal moves" : `but these stopped early: ${broken.join(", ")}`);
