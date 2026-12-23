import type { Source } from "@chess-hub/shared";
import type { Config } from "../config.ts";
import { createChesscomSource } from "./chesscom.ts";
import { createLichessSource } from "./lichess.ts";
import { createPoliteClient, type PoliteClient } from "./polite-client.ts";
import type { GameSource } from "./types.ts";

export interface Sites {
  sources: Record<Source, GameSource>;
  /** Shared with "Log in with Lichess", so everything we ask Lichess goes through one queue. */
  lichessClient: PoliteClient;
}

/** The real chess sites. To add one: write its GameSource, then list it here. */
export function createSites({ contactEmail }: Config): Sites {
  const lichessClient = createPoliteClient({ siteName: "Lichess", contactEmail });
  return {
    lichessClient,
    sources: {
      chesscom: createChesscomSource(createPoliteClient({ siteName: "Chess.com", contactEmail })),
      lichess: createLichessSource(lichessClient),
    },
  };
}
