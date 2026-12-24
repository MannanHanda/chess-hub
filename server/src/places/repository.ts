import { localDay, PLACES_TIME_ZONE, type NewReport, type Place, type PlaceInput, type PlaceReport } from "@chess-hub/shared";
import type { Db } from "../db/connect.ts";
import { AppError } from "../http/errors.ts";

const MOST_WAITING = 100;

interface Row {
  id: number; name: string; kind: Place["kind"]; lat: number; lng: number; address: string; website: string; suits: string; notes: string;
  beginners: number | null; boards: number | null; style: Place["style"]; status: Place["status"]; source: string; last_checked: string | null;
}
const yesNo = (value: number | null) => (value === null ? null : value === 1);
const asNumber = (value: boolean | null) => (value === null ? null : Number(value));

/** The only file that knows how places are stored. */
export function createPlaceRepository(db: Db, now: () => number) {
  const sessions = db.prepare("SELECT place_id, weekday, start_time, end_time, cost, level, term_time_only FROM place_sessions ORDER BY weekday, start_time");
  const closures = db.prepare("SELECT place_id, from_day, to_day, reason FROM place_closures ORDER BY from_day");
  const every = db.prepare("SELECT * FROM places ORDER BY name");
  const addSession = db.prepare("INSERT INTO place_sessions (place_id, weekday, start_time, end_time, cost, level, term_time_only) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const addClosure = db.prepare("INSERT INTO place_closures (place_id, from_day, to_day, reason) VALUES (?, ?, ?, ?)");
  const insert = db.prepare(`INSERT INTO places (name, kind, lat, lng, address, website, suits, notes, beginners, boards, style, status, source, last_checked)
    VALUES (@name, @kind, @lat, @lng, @address, @website, @suits, @notes, @beginners, @boards, @style, @status, @source, @lastChecked)`);
  const update = db.prepare(`UPDATE places SET name = @name, kind = @kind, lat = @lat, lng = @lng, address = @address, website = @website, suits = @suits, notes = @notes,
    beginners = @beginners, boards = @boards, style = @style, status = @status, source = @source, last_checked = @lastChecked WHERE id = @id`);

  // A city has tens of places, not thousands, so reading them all with three queries is quick and simple.
  function all(): Place[] {
    const times = sessions.all() as { place_id: number; weekday: number; start_time: string; end_time: string | null; cost: string; level: string; term_time_only: number }[];
    const shut = closures.all() as { place_id: number; from_day: string; to_day: string; reason: string }[];
    return (every.all() as Row[]).map(({ last_checked, beginners, boards, ...row }) => ({
      ...row, beginners: yesNo(beginners), boards: yesNo(boards), lastChecked: last_checked,
      sessions: times.filter((time) => time.place_id === row.id).map((time) => ({
        weekday: time.weekday, start: time.start_time, end: time.end_time, cost: time.cost, level: time.level, termTimeOnly: time.term_time_only === 1,
      })),
      closures: shut.filter((closure) => closure.place_id === row.id).map((closure) => ({ from: closure.from_day, to: closure.to_day, reason: closure.reason })),
    }));
  }

  /** Adds a place, or replaces all the details of one. */
  const save = db.transaction((input: PlaceInput, id?: number): number => {
    const before = id === undefined ? undefined : (db.prepare("SELECT last_checked FROM places WHERE id = ?").get(id) as Pick<Row, "last_checked"> | undefined);
    if (id !== undefined && !before) throw new AppError(404, "We can't find that place");
    const lastChecked = input.confirmed ? localDay(now(), PLACES_TIME_ZONE) : (before?.last_checked ?? null);
    if (input.status === "live" && !lastChecked) throw new AppError(400, "Confirm the details with someone there before showing it on the map");
    // Starters carry questions for the owner. They must not end up on the public page.
    if (input.status === "live" && /to ask:/i.test(input.notes)) throw new AppError(400, "Take the \"To ask\" questions out of Good to know first. Everyone would see them");
    const values = { ...input, beginners: asNumber(input.beginners), boards: asNumber(input.boards), lastChecked, id };
    const { sessions: times, closures: shut, confirmed: _confirmed, ...columns } = values;
    let placeId = id;
    if (placeId === undefined) placeId = Number(insert.run(columns).lastInsertRowid);
    else {
      update.run(columns);
      db.prepare("DELETE FROM place_sessions WHERE place_id = ?").run(placeId);
      db.prepare("DELETE FROM place_closures WHERE place_id = ?").run(placeId);
    }
    for (const time of times) addSession.run(placeId, time.weekday, time.start, time.end, time.cost, time.level, Number(time.termTimeOnly));
    for (const closure of shut) addClosure.run(placeId, closure.from, closure.to, closure.reason);
    return placeId;
  });

  const waiting = db.prepare(`SELECT r.id, r.place_id AS placeId, p.name AS placeName, r.message, r.created_at AS createdAt
    FROM place_reports r LEFT JOIN places p ON p.id = r.place_id WHERE r.status = 'waiting' ORDER BY r.created_at DESC, r.id DESC`);

  return {
    all, save,
    /** What the public sees, and all the chat is ever told about. */
    live: () => all().filter((place) => place.status === "live"),
    reports: () => waiting.all() as PlaceReport[],
    report({ placeId, message }: NewReport) {
      if (placeId !== null && !all().some((place) => place.id === placeId && place.status !== "draft")) throw new AppError(404, "We can't find that place");
      // A full tray means nobody is reading it, or someone is being silly.
      if (waiting.all().length >= MOST_WAITING) throw new AppError(429, "We have a lot of suggestions waiting. Please try again another day");
      db.prepare("INSERT INTO place_reports (place_id, message, created_at) VALUES (?, ?, ?)").run(placeId, message, now());
    },
    finishReport(id: number) {
      if (db.prepare("UPDATE place_reports SET status = 'done' WHERE id = ? AND status = 'waiting'").run(id).changes === 0) throw new AppError(404, "We can't find that suggestion");
    },
  };
}
export type PlaceRepository = ReturnType<typeof createPlaceRepository>;
