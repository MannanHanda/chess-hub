import type { Colour, Ending, GameMove, Result, Source, SyncJob, TimeClass } from "@chess-hub/shared";

/** A game in our own shape. After this point nothing knows which site it came from. */
export interface ImportedGame {
  sourceGameId: string;
  url: string | null;
  startedAt: number | null;
  playedAt: number;
  timeClass: TimeClass;
  baseSeconds: number | null;
  incrementSeconds: number | null;
  rated: boolean;
  variant: string;
  initialFen: string | null;
  myColour: Colour;
  /** After the game. */
  myRating: number | null;
  oppName: string;
  oppRating: number | null;
  result: Result | null;
  ending: Ending;
  openingName: string | null;
  eco: string | null;
  pgn: string;
  moves: GameMove[];
}

/** A note of how far one part of an import has got, so it can carry on later. */
export interface Checkpoint {
  resource: string;
  etag?: string | null;
  cursor?: number | null;
  complete: boolean;
  gameCount?: number | null;
}
export interface SavedCheckpoint extends Checkpoint { fetchedAt: number }

/**
 * One step of an import. The runner saves the games, the checkpoint and the progress
 * together, so a crash can never leave them disagreeing.
 */
export interface SyncStep {
  games: ImportedGame[];
  checkpoint?: Checkpoint;
  progress: Pick<SyncJob, "done" | "total" | "unit">;
}

export interface SyncRequest {
  username: string;
  /** Ignore saved checkpoints and read everything again. */
  full: boolean;
  checkpoint(resource: string): SavedCheckpoint | undefined;
}

/** What a chess site must provide. Adding a site means writing one of these. */
export interface GameSource {
  readonly id: Source;
  readonly name: string;
  /** The player's name as the site spells it, or null if there is no such player. */
  findPlayer(username: string): Promise<string | null>;
  sync(request: SyncRequest): AsyncGenerator<SyncStep>;
}

export class SourceError extends Error {
  readonly kind: "not_found" | "rate_limited" | "unavailable" | "not_configured";
  constructor(kind: SourceError["kind"], message: string) {
    super(message);
    this.kind = kind;
  }
}
