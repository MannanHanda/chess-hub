/** Remembers the last few answers and forgets the one that has gone unused longest. */
export function createCache<Value>(size: number) {
  const entries = new Map<string, Value>(); // a Map keeps the order things were added
  return (key: string, make: () => Value): Value => {
    const value = entries.has(key) ? entries.get(key)! : make();
    entries.delete(key);
    entries.set(key, value);
    if (entries.size > size) entries.delete(entries.keys().next().value!);
    return value;
  };
}
