import { fileURLToPath } from "node:url";

/** One real month of games. In .gitignore, so tests that use it are skipped elsewhere. */
export const chesscomFixture = fileURLToPath(new URL("../../../fixtures/private/chesscom-2026-12.json", import.meta.url));
