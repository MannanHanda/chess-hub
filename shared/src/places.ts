import { z } from "zod";
import { localDay, localMinute, nextDay } from "./dates.ts";

/** Every place is in or near Glasgow, so its times are on Glasgow's clock, wherever the reader is. */
export const PLACES_TIME_ZONE = "Europe/London";
export const STALE_AFTER_DAYS = 90;
const EVENING_STARTS = 17 * 60;

export const placeKindSchema = z.enum(["club", "university", "social", "library", "other"]);
export type PlaceKind = z.infer<typeof placeKindSchema>;
export const placeStyleSchema = z.enum(["casual", "competitive", "both"]);
export const placeStatusSchema = z.enum(["draft", "live", "closed"]);

const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Times look like 19:15");
const text = (max: number) => z.string().trim().max(max, `Please keep that under ${max} characters`);

export const placeSessionSchema = z.object({
  weekday: z.number().int().min(1).max(7), start: clockTime, end: clockTime.nullable(),
  cost: text(60), level: text(80), termTimeOnly: z.boolean(),
});
export type PlaceSession = z.infer<typeof placeSessionSchema>;

const closureSchema = z.object({ from: z.iso.date("Pick the first day it's closed"), to: z.iso.date("Pick the last day it's closed"), reason: text(80) })
  .refine((closure) => closure.from <= closure.to, "A closure has to end after it starts");

const details = {
  name: text(100).min(2, "Give the place a name"), kind: placeKindSchema,
  // A box around greater Glasgow. It catches a swapped or mistyped pin.
  lat: z.number().min(55.6, "That pin isn't near Glasgow").max(56.1, "That pin isn't near Glasgow"),
  lng: z.number().min(-4.8, "That pin isn't near Glasgow").max(-3.8, "That pin isn't near Glasgow"),
  address: text(200).min(3, "Give the address"),
  website: z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "The website should start with https://" }).max(300)]),
  suits: text(200), notes: text(1000),
  beginners: z.boolean().nullable(), boards: z.boolean().nullable(), style: placeStyleSchema.nullable(),
  status: placeStatusSchema, source: text(300).min(3, "Say where the details came from"),
  sessions: z.array(placeSessionSchema).max(14), closures: z.array(closureSchema).max(20),
};
export const placeSchema = z.object({ id: z.number(), ...details, lastChecked: z.iso.date().nullable() });
export type Place = z.infer<typeof placeSchema>;

/** What the owner sends. The server writes the date itself when "confirmed" is ticked. */
export const placeInputSchema = z.object({ ...details, confirmed: z.boolean() });
export type PlaceInput = z.infer<typeof placeInputSchema>;

export const placeListSchema = z.object({ canEdit: z.boolean(), places: z.array(placeSchema) });

export const newReportSchema = z.object({
  placeId: z.number().int().nullable(),
  message: z.string().trim().min(5, "Tell us a little more").max(1000, "Please keep it under 1,000 characters"),
});
export type NewReport = z.infer<typeof newReportSchema>;
export const reportListSchema = z.array(z.object({
  id: z.number(), placeId: z.number().nullable(), placeName: z.string().nullable(), message: z.string(), createdAt: z.number(),
}));
export type PlaceReport = z.infer<typeof reportListSchema>[number];

/** A moment on Glasgow's clock. Everything below takes one, so tests can pick any day. */
export interface PlaceClock { day: string; minute: number }
export const placeClock = (at: number): PlaceClock => ({ day: localDay(at, PLACES_TIME_ZONE), minute: localMinute(at, PLACES_TIME_ZONE) });

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
/** 1 for Monday to 7 for Sunday. */
export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7;

/** When a session ends, in minutes. Open-ended ones run to midnight, and some run past it. */
export function endOf(session: PlaceSession): number {
  if (session.end === null) return 1440;
  const end = minutes(session.end);
  return end <= minutes(session.start) ? end + 1440 : end;
}

/** The day a closed place opens again, or null if it isn't closed on this day. */
export function reopensOn(place: Pick<Place, "closures">, day: string): string | null {
  let open = day;
  // One closure can run straight into another, so keep going until a day is free.
  for (let closure; (closure = place.closures.find(({ from, to }) => from <= open && open <= to));) open = nextDay(closure.to);
  return open === day ? null : open;
}

/** What is usually on at a place on one day. Nothing while it's closed. */
export function sessionsOn(place: Pick<Place, "sessions" | "closures">, day: string): PlaceSession[] {
  if (reopensOn(place, day)) return [];
  return place.sessions.filter((session) => session.weekday === weekdayOf(day)).sort((a, b) => a.start.localeCompare(b.start));
}

export interface PlaceVisit { day: string; session: PlaceSession }

/** Everything still to come in the next so many days, starting today. */
export function comingUp(place: Pick<Place, "sessions" | "closures">, now: PlaceClock, days: number): PlaceVisit[] {
  const visits: PlaceVisit[] = [];
  for (let day = now.day, left = days; left > 0; day = nextDay(day), left--) {
    for (const session of sessionsOn(place, day)) if (day !== now.day || endOf(session) > now.minute) visits.push({ day, session });
  }
  return visits;
}

/** Sessions today that run into the evening and haven't finished. */
export const tonight = (place: Pick<Place, "sessions" | "closures">, now: PlaceClock) =>
  comingUp(place, now, 1).filter(({ session }) => endOf(session) > EVENING_STARTS);

/** The next time to turn up, looking far enough ahead to get past a summer break. */
export const nextVisit = (place: Pick<Place, "sessions" | "closures">, now: PlaceClock): PlaceVisit | null => {
  for (let day = now.day, left = 200; left > 0; day = nextDay(day), left--) {
    const [visit] = comingUp(place, { day, minute: day === now.day ? now.minute : 0 }, 1);
    if (visit) return visit;
  }
  return null;
};

/** Clubs move and change nights, so details nobody has checked lately can't be trusted. */
export const mayBeOutOfDate = (place: Pick<Place, "lastChecked">, today: string) =>
  place.lastChecked === null || daysBetween(place.lastChecked, today) > STALE_AFTER_DAYS;

export const placeFilterSchema = z.object({
  when: z.enum(["tonight", "week"]).optional(), beginners: z.literal("yes").optional(),
  style: z.enum(["casual", "competitive"]).optional(), boards: z.literal("yes").optional(),
});
export type PlaceFilter = z.infer<typeof placeFilterSchema>;

/** A detail we don't know never counts as a yes. */
export function matchesPlace(place: Place, filter: PlaceFilter, now: PlaceClock): boolean {
  if (filter.when === "tonight" && tonight(place, now).length === 0) return false;
  if (filter.when === "week" && comingUp(place, now, 7).length === 0) return false;
  if (filter.beginners && place.beginners !== true) return false;
  if (filter.boards && place.boards !== true) return false;
  return !filter.style || place.style === filter.style || place.style === "both";
}

/** "19:15" becomes "7:15pm", and "19:00" becomes "7pm". */
export function clockText(time: string): string {
  const hour = Number(time.slice(0, 2));
  const past = time.slice(3);
  return `${hour % 12 || 12}${past === "00" ? "" : `:${past}`}${hour < 12 ? "am" : "pm"}`;
}
export const sessionTimes = ({ start, end }: PlaceSession) => (end ? `${clockText(start)} to ${clockText(end)}` : `From ${clockText(start)}`);
export const weekdayNames = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

/**
 * Links that open Google Maps, in its app on a phone. We send the address, not our coordinates,
 * so Google shows the venue itself. These are plain links: no key, no cost, and Google hears nothing until one is clicked.
 */
export const googleMapsUrl = (address: string) => `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: address })}`;
/** With no starting point given, Google uses wherever the person is. We never ask for that ourselves. */
export const directionsUrl = (address: string) => `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: address })}`;
