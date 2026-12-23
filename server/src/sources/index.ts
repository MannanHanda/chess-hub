import type { Source } from "@chess-hub/shared";
import type { Config } from "../config.ts";
import { createChesscomSource } from "./chesscom.ts";
import { createPoliteClient } from "./polite-client.ts";
import { SourceError, type GameSource } from "./types.ts";

/** The real chess sites. To add one: write its GameSource, then list it here. */
export function createSources(config: Config): Record<Source, GameSource> {
  return {
    chesscom: createChesscomSource(createPoliteClient({ siteName: "Chess.com", contactEmail: config.contactEmail })),
    lichess: notReady,
  };
}

const notReady: GameSource = {
  id: "lichess",
  name: "Lichess",
  async findPlayer() { throw new SourceError("not_configured", "Lichess arrives in Phase 4"); },
  sync() { throw new SourceError("not_configured", "Lichess arrives in Phase 4"); },
};
