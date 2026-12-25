import { expect, test } from "vitest";
import { createCache } from "./cache.ts";

test("the cache forgets whatever has gone unused longest, by how much room each answer takes", () => {
  const made: string[] = [];
  const cache = createCache<number[]>(10, (list) => list.length);
  const ask = (key: string, size: number) => cache(key, () => { made.push(key); return Array<number>(size).fill(0); });
  ask("a", 4); ask("b", 4); ask("a", 4); ask("c", 4); // no room for all three, and b was used longest ago
  ask("a", 4); ask("c", 4);
  expect(made).toEqual(["a", "b", "c"]);
  ask("b", 4);
  expect(made).toEqual(["a", "b", "c", "b"]);
  ask("huge", 50); ask("huge", 50); // bigger than everything, but still worth keeping while it is in use
  ask("c", 4);
  expect(made).toEqual(["a", "b", "c", "b", "huge", "c"]);
});
