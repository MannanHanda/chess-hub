import { gameFilterSchema, type GameFilter } from "@chess-hub/shared";
import { useMemo } from "react";
import { useSearchParams } from "react-router";

/**
 * The filter lives in the page address, so it survives a refresh, works with the back
 * button and can be shared. Games and stats read it the same way.
 */
export function useGameFilter() {
  const [params, setParams] = useSearchParams();
  const text = params.toString();
  const filter = useMemo<GameFilter>(() => {
    const result: Record<string, string> = {};
    for (const [key, schema] of Object.entries(gameFilterSchema.shape)) {
      const parsed = schema.safeParse(new URLSearchParams(text).get(key) ?? undefined);
      if (parsed.success && parsed.data) result[key] = parsed.data; // ignore anything odd in the address
    }
    return result as GameFilter;
  }, [text]);

  const change = (changes: Partial<Record<keyof GameFilter, string | undefined>>) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    }, { replace: true });

  return { filter, change };
}
