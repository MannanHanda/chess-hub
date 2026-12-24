import { placeInputSchema } from "@chess-hub/shared";
import { openDatabase, type Db } from "../db/connect.ts";
import { migrate } from "../db/migrate.ts";
import { createPlaceRepository } from "./repository.ts";
import { starters } from "./starters.ts";

/** Adds each starter as a draft, unless a place with that name is already there. Safe to run twice. */
export function addStarters(db: Db, now: () => number): string[] {
  const places = createPlaceRepository(db, now);
  const known = new Set(places.all().map((place) => place.name));
  const fresh = starters.filter((starter) => !known.has(starter.name));
  for (const starter of fresh) {
    places.save(placeInputSchema.parse({
      website: "", suits: "", notes: "", beginners: null, boards: null, style: null, closures: [], ...starter, status: "draft", confirmed: false,
    }));
  }
  return fresh.map((starter) => starter.name);
}

if (process.argv[1]?.endsWith("add-starters.ts")) {
  const db = openDatabase();
  migrate(db);
  const added = addStarters(db, Date.now);
  console.log(added.length > 0 ? `Added ${added.length} drafts:\n${added.map((name) => `  ${name}`).join("\n")}` : "Every starter is already there.");
  db.close();
}
