// Puts Stockfish where the browser can load it: separate, unmodified, licence beside it.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const from = dirname(createRequire(import.meta.url).resolve("stockfish/package.json"));
const to = fileURLToPath(new URL("../public/engine/", import.meta.url));
mkdirSync(to, { recursive: true });
for (const file of ["bin/stockfish-19-lite-single.js", "bin/stockfish-19-lite-single.wasm", "Copying.txt"]) {
  copyFileSync(join(from, file), join(to, file.replace("bin/", "")));
}
