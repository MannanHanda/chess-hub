import { nextDay } from "./dates.ts";
import { holidayOn } from "./holidays.ts";
import { endOf, sessionsOn, weekdayOf, type Place, type PlaceClock, type PlaceSession } from "./places.ts";

export const CALENDAR_WEEKS = 12;
type Night = Pick<PlaceSession, "weekday" | "start">;
const sameNight = (a: Night, b: Night) => a.weekday === b.weekday && a.start === b.start;

/** The next dates for one weekly night. Closed days and holidays are left out, so nobody is reminded of a night that may be off. */
export function calendarDates(place: Pick<Place, "sessions" | "closures">, night: Night, now: PlaceClock, count: number): string[] {
  const dates: string[] = [];
  for (let day = now.day, left = 300; left > 0 && dates.length < count; day = nextDay(day), left--) {
    const session = sessionsOn(place, day).find((one) => sameNight(one, night));
    if (session && !holidayOn(day) && (day !== now.day || endOf(session) > now.minute)) dates.push(day);
  }
  return dates;
}

const pad = (number: number) => String(number).padStart(2, "0");
/** "20270107T193000". The end can fall after midnight, on the next day. */
function stamp(day: string, minute: number): string {
  const on = minute >= 1440 ? nextDay(day) : day;
  return `${on.replaceAll("-", "")}T${pad(Math.floor(minute / 60) % 24)}${pad(minute % 60)}00`;
}
const startOf = (session: PlaceSession) => Number(session.start.slice(0, 2)) * 60 + Number(session.start.slice(3));
/** A calendar needs an end. When we don't know it, two hours is blocked out and the note says so. */
const finishOf = (session: PlaceSession) => (session.end === null ? startOf(session) + 120 : endOf(session));

function noteFor(session: PlaceSession, link: string): string {
  return [
    "This is the usual night, so check with the place before you travel.",
    session.end === null && "We don't know when it finishes. Two hours is a guess.",
    session.termTimeOnly && "It only runs in term time.",
    session.level, link,
  ].filter(Boolean).join("\n");
}

interface Event { place: Pick<Place, "id" | "name" | "address">; session: PlaceSession; dates: string[]; link: string }

/** Opens Google Calendar with one night filled in. The person still presses Save. */
export function googleCalendarUrl({ place, session, dates, link }: Event): string {
  const day = dates[0]!;
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE", text: place.name, location: place.address, details: noteFor(session, link),
    dates: `${stamp(day, startOf(session))}/${stamp(day, finishOf(session))}`, ctz: "Europe/London",
  })}`;
}

// In a calendar file these characters mean something, so words have to mark them. New lines can't be used to add fields.
const words = (text: string) => text.replaceAll("\\", "\\\\").replaceAll(";", "\\;").replaceAll(",", "\\,").replace(/\r\n|\r|\n/g, "\\n");
/** Lines may be 75 bytes at most. Longer ones carry on after a new line and a space. */
function fold(line: string): string {
  let out = "", used = 0;
  for (const letter of line) {
    const size = new TextEncoder().encode(letter).length;
    if (used + size > 75) { out += "\r\n "; used = 1; }
    out += letter; used += size;
  }
  return out;
}

// The UK's clock changes, written the way calendar files want them. Without this a 7pm night could move to 8pm in summer.
const LONDON = `BEGIN:VTIMEZONE
TZID:Europe/London
BEGIN:DAYLIGHT
TZOFFSETFROM:+0000
TZOFFSETTO:+0100
TZNAME:BST
DTSTART:19810329T010000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:+0100
TZOFFSETTO:+0000
TZNAME:GMT
DTSTART:19961027T020000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
END:VTIMEZONE`.split("\n");

/** A calendar file (.ics), which Apple, Outlook, Google and the rest all read. Several dates become one repeating event with gaps. */
export function calendarFile({ place, session, dates, link }: Event, now: number): string {
  const [first] = dates;
  const last = dates.at(-1);
  if (!first || !last) throw new Error("A calendar file needs at least one date");
  const skipped: string[] = [];
  let weeks = 0;
  for (let day = first; day <= last; day = nextDay(day)) {
    if (weekdayOf(day) !== session.weekday) continue;
    weeks++;
    if (!dates.includes(day)) skipped.push(stamp(day, startOf(session)));
  }
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Chess Hub//Places//EN", "METHOD:PUBLISH", ...LONDON, "BEGIN:VEVENT",
    `UID:place-${place.id}-${session.weekday}-${session.start.replace(":", "")}-${first}-${weeks}@chess-hub`,
    `DTSTAMP:${new Date(now).toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`,
    `DTSTART;TZID=Europe/London:${stamp(first, startOf(session))}`, `DTEND;TZID=Europe/London:${stamp(first, finishOf(session))}`,
    ...(weeks > 1 ? [`RRULE:FREQ=WEEKLY;COUNT=${weeks}`] : []),
    ...(skipped.length > 0 ? [`EXDATE;TZID=Europe/London:${skipped.join(",")}`] : []),
    `SUMMARY:${words(place.name)}`, `LOCATION:${words(place.address)}`, `DESCRIPTION:${words(noteFor(session, link))}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(fold).join("\r\n");
}
