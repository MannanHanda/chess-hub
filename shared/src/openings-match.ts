import type { FoundOpening } from "./search.ts";
import { openingFamily } from "./stats/openings.ts";

/** Lower case, British spelling to the list's American one, no accents or possessives. */
const words = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/defence/g, "defense").replace(/['’]s\b/g, "").replace(/['’]/g, "").split(/[^a-z0-9]+/).filter(Boolean);

const filler = new Set(["defense", "opening", "game", "attack", "the", "variation", "system"]);
/** Common names players use that the openings list words differently. */
const otherNames: Record<string, string> = { spanish: "ruy lopez", petroff: "petrov", petrof: "petrov" };
/** "Owens" and "Owen", "Kings" and "King" are the same word here. */
const singular = (word: string) => (word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word);

/**
 * Finds the opening someone means among the ones they have played: "Owen's Defence" is
 * "Owen Defense". Names must be sorted most played first, because ties go to the first.
 */
export function matchOpening(asked: string, played: readonly string[]): string | null {
  const tidy = (text: string) => {
    const kept = words(text).filter((word) => !filler.has(word));
    return (kept.length > 0 ? kept : words(text)).flatMap((word) => (otherNames[word] ?? word).split(" ").map(singular));
  };
  const exact = played.find((name) => words(name).join(" ") === words(asked).join(" "));
  if (exact) return exact;
  const wanted = tidy(asked);
  if (wanted.length === 0) return null;
  let best: { name: string; extra: number } | null = null;
  for (const name of played) {
    const has = tidy(name);
    if (!wanted.every((word) => has.includes(word))) continue;
    const extra = has.length - wanted.length;
    if (!best || extra < best.extra) best = { name, extra };
  }
  return best?.name ?? null;
}

/**
 * Openings that fit a few letters, for a search box: "sic naj" finds the Najdorf. Whole openings come
 * before their variations, and more played ones come first.
 */
export function findOpenings(typed: string, played: readonly FoundOpening[], limit: number): FoundOpening[] {
  const wanted = words(typed.toLowerCase().replace(/defenc$/, "defens")).flatMap((word) => (otherNames[word] ?? word).split(" "));
  const optional = (word: string) => [...filler].some((one) => one.startsWith(word));
  // "de" shouldn't find every opening called a Defense, but "defense" typed in full may.
  const onlyFiller = wanted.every((word) => filler.has(word));
  const fits = (name: string) => {
    const has = words(name).filter((word) => onlyFiller || !filler.has(word));
    const found = wanted.filter((word) => has.some((one) => one.startsWith(word) || one.startsWith(singular(word))));
    return found.length > 0 && wanted.every((word) => found.includes(word) || optional(word));
  };
  const families = new Map<string, FoundOpening>();
  for (const line of played) {
    const name = openingFamily(line.name);
    const sum = families.get(name) ?? { name, games: 0, wins: 0, draws: 0, losses: 0 };
    families.set(name, { name, games: sum.games + line.games, wins: sum.wins + line.wins, draws: sum.draws + line.draws, losses: sum.losses + line.losses });
  }
  const best = (list: FoundOpening[]) => list.filter(({ name }) => fits(name)).sort((a, b) => b.games - a.games);
  return [...best([...families.values()]), ...best(played.filter(({ name }) => openingFamily(name) !== name))].slice(0, limit);
}
