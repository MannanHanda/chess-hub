// Replays every standard game in the local database with chess.js, reports any illegal move,
// and checks that the quick way used for imports gives exactly the same positions.
// Run it with: npx tsx server/src/testing/replay-all.ts
// It takes a minute or two. To share the work, run parts side by side: "0 4", "1 4", "2 4" and "3 4".
import { replay } from "@chess-hub/shared/replay";
import { openDatabase } from "../db/connect.ts";
import { positionKey } from "../openings/names.ts";
import { quickReplay } from "../openings/quick-replay.ts";

const [part = 0, parts = 1] = process.argv.slice(2).map(Number);
const db = openDatabase();
const games = db.prepare(`
  SELECT g.id, g.initial_fen AS fen, g.time_class AS timeClass, group_concat(m.san, ' ' ORDER BY m.ply) AS moves
  FROM games g JOIN game_moves m ON m.game_id = g.id WHERE g.variant = 'standard' AND g.id % ? = ? GROUP BY g.id`);
const checked: Record<string, number> = {};
const broken: number[] = [];
const different: number[] = [];
let [positions, slow] = [0, 0];
for (const game of games.iterate(parts, part) as Iterable<{ id: number; fen: string | null; timeClass: string; moves: string }>) {
  checked[game.timeClass] = (checked[game.timeClass] ?? 0) + 1;
  const moves = game.moves.split(" ");
  const judge = replay(moves, game.fen);
  if (judge.cutShort) broken.push(game.id);
  const quick = game.fen ? null : quickReplay(moves);
  positions += judge.fens.length;
  if (!quick) slow++;
  else if (judge.cutShort || quick.fens.join() !== judge.fens.map(positionKey).join() || JSON.stringify(quick.squares) !== JSON.stringify(judge.squares)) different.push(game.id);
}
console.log("Replayed", checked, broken.length === 0 ? "with no illegal moves" : `but these stopped early: ${broken.join(", ")}`);
console.log(`The quick way left ${slow} to chess.js.`, different.length === 0 ? `On the rest, all ${positions} positions match` : `These differ: ${different.join(", ")}`);
