/**
 * Remembers the last few answers and forgets the one that has gone unused longest. "room" is how
 * much fits. Each answer takes up one, unless "sizeOf" says how big it is.
 */
export function createCache<Value>(room: number, sizeOf: (value: Value) => number = () => 1) {
  const entries = new Map<string, Value>(); // a Map keeps the order things were added
  let used = 0;
  const drop = (key: string) => {
    if (!entries.has(key)) return;
    used -= sizeOf(entries.get(key)!);
    entries.delete(key);
  };
  return (key: string, make: () => Value): Value => {
    const value = entries.has(key) ? entries.get(key)! : make();
    drop(key);
    entries.set(key, value);
    used += sizeOf(value);
    // The newest always stays, even when it is bigger than all the room there is.
    while (used > room && entries.size > 1) drop(entries.keys().next().value!);
    return value;
  };
}
