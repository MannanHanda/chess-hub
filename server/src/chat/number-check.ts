import { SMALL_SAMPLE } from "@chess-hub/shared";

/**
 * The rule the whole chat rests on: every number in a sentence must have come from a tool.
 * The AI is good at words and can be wrong about figures, so code checks each one.
 */
export interface Facts {
  numbers: Set<number>;
  /** Dates as "2026", "2026-12" and "2026-12-22". */
  dates: Set<string>;
  /** Text with digits in it, such as a username or "3+2". Fine to repeat word for word. */
  names: Set<string>;
}

export const noFacts = (): Facts => ({ numbers: new Set(), dates: new Set(), names: new Set() });

/** Other people wrote these, so a number inside one is only good as part of the whole name. */
const namesOnly = new Set(["title", "channel", "opponent", "topic"]);

/** Collects every number, date and name in one tool result. */
export function addFacts(facts: Facts, value: unknown, key = ""): void {
  if (typeof value === "number") {
    if (key !== "game_id") facts.numbers.add(Math.abs(value));
  } else if (typeof value === "string") {
    const date = /^(\d{4})(-\d{2})?(-\d{2})?$/.exec(value);
    if (date) {
      facts.dates.add(date[1]!);
      if (date[2]) facts.dates.add(date[1]! + date[2]);
      if (date[3]) facts.dates.add(value);
    } else if (key === "moves") {
      // Allow "Nf3" from the game, but not its move numbers, which would let any small number through.
      for (const move of value.split(" ")) facts.names.add(move.replace(/^\d+\./, ""));
    } else if (/\d/.test(value)) {
      facts.names.add(value);
      if (!namesOnly.has(key)) for (const [text] of value.matchAll(/\d[\d,]*(?:\.\d+)?/g)) facts.numbers.add(Number(text.replace(/,/g, "")));
      for (const [day] of value.matchAll(/\d{4}-\d{2}-\d{2}/g)) addFacts(facts, day);
    }
  } else if (Array.isArray(value)) value.forEach((item) => addFacts(facts, item, key));
  else if (value && typeof value === "object") for (const [name, item] of Object.entries(value)) addFacts(facts, item, name);
}

const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const monthPattern = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${monthPattern}(?:,? (\\d{4}))?(?![a-z])`, "gi");
const monthFirst = new RegExp(`\\b${monthPattern} (\\d{4})\\b`, "gi");
const wordNumbers: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
/** Sums done in words. Nobody computed these, so they aren't allowed either. */
const wordSums = /\b(twice|double[ds]?|triple[ds]?|half|a third|two thirds|a quarter|three quarters|hundreds?|thousands?|dozens?)\b/gi;

/** Returns what is wrong with a sentence, in words the AI can act on. Empty means it is fine. */
export function checkSentence(sentence: string, facts: Facts): string[] {
  const problems: string[] = [];
  let rest = sentence;
  for (const name of [...facts.names].filter((text) => /[a-z]/i.test(text)).sort((a, b) => b.length - a.length)) {
    // Whole words only, so an opponent called "a1" can't excuse part of another word.
    const exact = name.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
    rest = rest.replace(new RegExp(`(?<![\\w])${exact}(?![\\w])`, "gi"), " ");
  }

  const two = (value: number) => String(value).padStart(2, "0");
  rest = rest.replace(/\b\d{4}-\d{2}(-\d{2})?\b/g, (date) => {
    if (!facts.dates.has(date)) problems.push(date);
    return " ";
  });
  rest = rest.replace(dayFirst, (text, day: string, month: string, year?: string) => {
    const ending = `-${two(months.indexOf(month.toLowerCase()) + 1)}-${two(Number(day))}`;
    if (![...facts.dates].some((date) => date.endsWith(ending) && (!year || date.startsWith(year)))) problems.push(text);
    return " ";
  });
  rest = rest.replace(monthFirst, (text, month: string, year: string) => {
    if (!facts.dates.has(`${year}-${two(months.indexOf(month.toLowerCase()) + 1)}`)) problems.push(text);
    return " ";
  });

  for (const [text] of rest.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const plain = text.replace(/,/g, "");
    const value = Number(plain);
    const places = plain.split(".")[1]?.length ?? 0;
    // Allow rounding to the places written: 57 matches 57.3, but 57.4 doesn't.
    const matches = [...facts.numbers].some((fact) => Number(fact.toFixed(places)) === value) || (/^20\d\d$/.test(plain) && facts.dates.has(plain));
    if (!matches) problems.push(text);
  }
  for (const [text] of rest.toLowerCase().matchAll(/\b[a-z]+\b/g)) {
    const value = wordNumbers[text];
    if (value !== undefined && !facts.numbers.has(value)) problems.push(text);
  }
  for (const [text] of rest.matchAll(wordSums)) problems.push(text);

  const wrong = [...new Set(problems)].map((text) => `"${text}" isn't in any result. Use a number exactly as a tool gave it, or leave it out.`);
  if (sentence.includes("%") && !/\d[\d,]*\s+(?:[\w-]+\s+){0,3}(games?|loss(es)?|wins?|draws?)\b/i.test(sentence)) {
    wrong.push("A percentage needs its number of games beside it.");
  }
  if (sentence.includes("%") && !/small sample|not enough|too few/i.test(sentence)) {
    const counts = [...sentence.matchAll(/(\d[\d,]*)\s+(?:[\w-]+\s+){0,3}(?:games?|losses|wins|draws)\b/gi)].map(([, count]) => Number(count!.replace(/,/g, "")));
    if (counts.some((count) => count < SMALL_SAMPLE)) wrong.push('That is under 20 games, so say "small sample".');
  }
  return wrong;
}
