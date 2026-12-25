import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { healthSchema } from "@chess-hub/shared";

export type ServerStatus = "checking" | "connected" | "disconnected";

const CHECK_EVERY_MS = 10_000;
/** After a miss, ask again sooner. */
const TRY_AGAIN_MS = 2000;

/**
 * Asks the server if it is there, then keeps asking while the page is in view. It takes two
 * misses in a row to say so, because one can simply mean the server is busy.
 */
export function useServerStatus(): ServerStatus {
  const [status, setStatus] = useState<ServerStatus>("checking");
  const queries = useQueryClient();

  useEffect(() => {
    let stopped = false;
    let asking = false;
    let misses = 0;
    let timer: ReturnType<typeof setTimeout>;

    async function check() {
      if (asking || document.hidden) return; // looking at the page again starts it off
      asking = true;
      clearTimeout(timer);
      let there = false;
      try {
        const response = await fetch("/api/health", { signal: AbortSignal.timeout(2500) });
        if (response.ok) {
          healthSchema.parse(await response.json());
          there = true;
        }
      } catch {
        // No answer, too slow, or not the answer we expected: a miss.
      }
      asking = false;
      if (stopped) return;
      // Back again: whatever failed while it was away is worth another try.
      if (there && misses >= 2) void queries.invalidateQueries();
      misses = there ? 0 : misses + 1;
      if (there) setStatus("connected");
      else if (misses >= 2) setStatus("disconnected");
      timer = setTimeout(check, there ? CHECK_EVERY_MS : TRY_AGAIN_MS);
    }

    void check();
    const onLook = () => void check();
    document.addEventListener("visibilitychange", onLook);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onLook);
    };
  }, [queries]);

  return status;
}
