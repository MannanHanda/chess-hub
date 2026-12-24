import { CALENDAR_WEEKS, calendarDates, googleCalendarUrl, type Place, type PlaceClock, type PlaceSession } from "@chess-hub/shared";
import { dayText } from "./PlaceBits.tsx";

/** One weekly night, for the reader's own calendar. We keep no record of who adds what. */
export function AddToCalendar({ place, session, now }: { place: Place; session: PlaceSession; now: PlaceClock }) {
  const dates = calendarDates(place, session, now, CALENDAR_WEEKS);
  const [first] = dates;
  if (!first) return null;
  const file = `/api/places/${place.id}/calendar.ics?${new URLSearchParams({ weekday: String(session.weekday), start: session.start })}`;
  return (
    <details className="to-calendar">
      <summary className="link">Add to calendar</summary>
      <p>{dayText(first, now.day)}</p>
      <p><a className="btn small" href={googleCalendarUrl({ place, session, dates: [first], link: `${location.origin}/places/${place.id}` })} target="_blank" rel="noreferrer">Google Calendar</a>
        <a className="btn small" href={file}>Apple, Outlook or other</a></p>
      {dates.length > 1 && <><p>Every week, for the next {dates.length} nights</p>
        <p><a className="btn small" href={`${file}&repeat=weekly`}>Get the calendar file</a></p></>}
      <p className="quiet">Holidays and closed days are left out.</p>
    </details>
  );
}
