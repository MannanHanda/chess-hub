import { useEffect, useState } from "react";
import { healthSchema } from "@chess-hub/shared";

export type ServerStatus = "checking" | "connected" | "disconnected";

const CHECK_EVERY_MS = 3000;

/** Asks the server if it is there, then keeps asking every few seconds. */
export function useServerStatus(): ServerStatus {
  const [status, setStatus] = useState<ServerStatus>("checking");

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    async function check() {
      let next: ServerStatus = "disconnected";
      try {
        const response = await fetch("/api/health", { signal: AbortSignal.timeout(2500) });
        if (response.ok) {
          healthSchema.parse(await response.json());
          next = "connected";
        }
      } catch {
        // No answer, too slow, or not the answer we expected: disconnected.
      }
      if (stopped) return;
      setStatus(next);
      timer = setTimeout(check, CHECK_EVERY_MS);
    }

    void check();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  return status;
}
