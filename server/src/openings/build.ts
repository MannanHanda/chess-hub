// Builds openings.json from the Lichess chess-openings files (public domain).
// Download a.tsv to e.tsv from github.com/lichess-org/chess-openings, then run:
//   npx tsx server/src/openings/build.ts <folder> <commit>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { replay } from "@chess-hub/shared/replay";
import { positionKey } from "./names.ts";

const [folder, commit] = process.argv.slice(2);
if (!folder || !commit) throw new Error("Usage: build.ts <folder> <commit>");

const positions: Record<string, [eco: string, name: string]> = {};
for (const letter of "abcde") {
  for (const line of readFileSync(join(folder, `${letter}.tsv`), "utf8").trim().split("\n").slice(1)) {
    const [eco, name, pgn] = line.trim().split("\t") as [string, string, string];
    const { fens, cutShort } = replay(pgn.split(/\s+/).filter((word) => !/^\d+\.+$/.test(word)), null);
    if (cutShort) throw new Error(`Illegal line: ${name}`);
    positions[positionKey(fens.at(-1)!)] ??= [eco, name];
  }
}
const file = new URL("./openings.json", import.meta.url);
writeFileSync(file, `${JSON.stringify({ source: "github.com/lichess-org/chess-openings", commit, positions }, null, 0)}\n`);
console.log(`Saved ${Object.keys(positions).length} positions`);
