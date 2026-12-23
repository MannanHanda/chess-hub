import { SourceError } from "./types.ts";

type Priority = "interactive" | "background";

interface RequestOptions {
  headers?: Record<string, string>;
  /** "interactive" means a person is waiting: it goes ahead of background work. */
  priority?: Priority;
  timeoutMs?: number;
  method?: string;
  body?: URLSearchParams;
}

interface ClientOptions {
  siteName: string;
  contactEmail: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const RATE_LIMIT_WAIT_MS = 60_000;
const MAX_TRIES = 4;

/** A response that still holds the site's single request slot. Always close it. */
export interface OpenResponse { response: Response; close(): Promise<void> }
export type PoliteClient = ReturnType<typeof createPoliteClient>;

/**
 * Talks to one chess site the way it asks: one request at a time, saying who we are,
 * and waiting at least a minute after a 429 ("too many requests").
 */
export function createPoliteClient(options: ClientOptions) {
  const doFetch = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms) => new Promise((wake) => setTimeout(wake, ms)));
  const userAgent = `ChessHub/0.1 (contact: ${options.contactEmail})`;

  const waiting: Record<Priority, (() => void)[]> = { interactive: [], background: [] };
  let busy = false;
  let pausedUntil = 0;

  async function takeSlot(priority: Priority) {
    if (busy) await new Promise<void>((ready) => waiting[priority].push(ready));
    busy = true;
  }
  function freeSlot() {
    const next = waiting.interactive.shift() ?? waiting.background.shift();
    // Pass the slot straight on, so nobody can slip in between.
    if (next) next();
    else busy = false;
  }

  async function open(url: string, request: RequestOptions = {}): Promise<OpenResponse> {
    if (!options.contactEmail) {
      throw new SourceError("not_configured", `Set CONTACT_EMAIL in .env, then restart. ${options.siteName} asks apps to say who runs them.`);
    }
    const { priority = "background", timeoutMs = 60_000 } = request;

    for (let attempt = 1; ; attempt++) {
      if (pausedUntil > now()) {
        if (priority === "interactive") {
          throw new SourceError("rate_limited", `${options.siteName} asked us to slow down. Try again in a minute.`);
        }
        await sleep(pausedUntil - now());
      }
      await takeSlot(priority);
      if (pausedUntil > now()) {
        freeSlot();
        attempt--;
        continue;
      }

      let response: Response;
      try {
        response = await doFetch(url, {
          method: request.method,
          body: request.body,
          headers: { "User-Agent": userAgent, ...request.headers },
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        freeSlot();
        if (attempt < MAX_TRIES && priority === "background") {
          await sleep(2 ** attempt * 1000);
          continue;
        }
        throw new SourceError("unavailable", `${options.siteName} isn't answering. Try again soon.`);
      }

      if (response.status !== 429 && response.status < 500) {
        let closed = false;
        return {
          response,
          async close() {
            if (closed) return;
            closed = true;
            if (response.body && !response.bodyUsed) await response.body.cancel().catch(() => {});
            freeSlot();
          },
        };
      }

      await response.body?.cancel().catch(() => {});
      if (response.status === 429) {
        const asked = Number(response.headers.get("retry-after")) * 1000 || 0;
        pausedUntil = now() + Math.max(RATE_LIMIT_WAIT_MS, asked);
      }
      freeSlot();
      if (attempt >= MAX_TRIES || priority === "interactive") {
        if (response.status === 429) throw new SourceError("rate_limited", `${options.siteName} asked us to slow down. Try again in a minute.`);
        throw new SourceError("unavailable", `${options.siteName} is having problems. Try again soon.`);
      }
      if (response.status !== 429) await sleep(2 ** attempt * 1000);
    }
  }

  return {
    open,
    /** For ordinary, complete answers. Reads the body, then frees the slot. */
    async get(url: string, request?: RequestOptions) {
      const opened = await open(url, request);
      try {
        const { response } = opened;
        const body: unknown = response.status === 200 ? await response.json() : null;
        return { status: response.status, etag: response.headers.get("etag"), body };
      } catch {
        throw new SourceError("unavailable", `${options.siteName} sent an answer we couldn't read. Try again soon.`);
      } finally {
        await opened.close();
      }
    },
  };
}
