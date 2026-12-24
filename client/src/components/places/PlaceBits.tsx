import { clockText, googleMapsUrl, holidayOn, mayBeOutOfDate, nextDay, nextVisit, placeClock, reopensOn, sessionTimes, tonight, type Place, type PlaceClock, type PlaceSession } from "@chess-hub/shared";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useSendReport } from "../../api.ts";
import { formatDate } from "../../format.ts";
import { Icon } from "../Icon.tsx";

export const kindNames: Record<Place["kind"], string> = { club: "Club", university: "University", social: "Social", library: "Library", other: "Group" };
export const styleNames = { casual: "Casual", competitive: "Competitive", both: "Casual and competitive" } as const;

const weekdayDate = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
/** "Tonight" isn't used here because a session can be in the afternoon. */
export function dayText(day: string, today: string): string {
  if (day === today) return "Today";
  return day === nextDay(today) ? "Tomorrow" : weekdayDate.format(Date.parse(day));
}
export const fullDate = (day: string) => formatDate(Date.parse(`${day}T12:00`));

/** Glasgow's clock, kept right while the page stays open. */
export function usePlaceClock(): PlaceClock {
  const [now, setNow] = useState(() => placeClock(Date.now()));
  useEffect(() => {
    const timer = setInterval(() => setNow(placeClock(Date.now())), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** The age range sits beside the time, so no adult turns up at a children's club by mistake. */
const timesAndLevel = (session: PlaceSession) => sessionTimes(session) + (session.level && `. ${session.level}`);

/** Clubs often stop for holidays without telling anyone. We don't know, so this asks people to check. */
const HolidayNote = ({ day }: { day: string }) => holidayOn(day) && <span className="when-check">Check it's on before you go. It's a holiday: {holidayOn(day)}.</span>;

/** One line on when to go. It says "usually", because clubs skip weeks without telling us. */
export function WhenLine({ place, now }: { place: Place; now: PlaceClock }) {
  const evening = tonight(place, now)[0];
  if (evening) return holidayOn(now.day)
    ? <p className="when"><strong>Maybe on tonight</strong> {timesAndLevel(evening.session)}<HolidayNote day={now.day} /></p>
    : <p className="when" data-tone="on"><strong>Usually on tonight</strong> {timesAndLevel(evening.session)}</p>;
  const reopens = reopensOn(place, now.day);
  const next = nextVisit(place, now);
  if (reopens) return <p className="when" data-tone="shut"><strong>Closed now</strong> Opens again {dayText(next?.day ?? reopens, now.day)}{next && `, ${clockText(next.session.start)}`}{next && <HolidayNote day={next.day} />}</p>;
  if (!next) return <p className="when"><strong>No weekly night listed</strong></p>;
  return <p className="when"><strong>{dayText(next.day, now.day)}</strong> {timesAndLevel(next.session)}<HolidayNote day={next.day} /></p>;
}

export function PlaceTags({ place, today }: { place: Place; today: string }) {
  return (
    <p className="place-tags">
      {place.status === "draft" && <span className="site" data-tone="warn">Draft, not confirmed</span>}
      <span className="site">{kindNames[place.kind]}</span>
      {place.style && <span className="site">{styleNames[place.style]}</span>}
      {place.beginners && <span className="site">Beginners welcome</span>}
      {place.boards && <span className="site">Boards provided</span>}
      {place.status === "live" && mayBeOutOfDate(place, today) && <span className="site" data-tone="warn">May be out of date</span>}
    </p>
  );
}

export function PlaceCard({ place, now, selected, onSelect }: { place: Place; now: PlaceClock; selected?: boolean; onSelect?(id: number | null): void }) {
  return (
    <li id={`place-${place.id}`} className="place-card" data-selected={selected} onMouseEnter={() => onSelect?.(place.id)} onFocus={() => onSelect?.(place.id)}>
      <Link to={`/places/${place.id}`} state={{ from: "/places" }} className="place-open">
        <h3>{place.name}</h3>
        <WhenLine place={place} now={now} />
        <p className="quiet">{place.address}</p>
        <PlaceTags place={place} today={now.day} />
      </Link>
      <a className="link place-google" href={googleMapsUrl(place.address)} target="_blank" rel="noreferrer" aria-label={`Open ${place.name} in Google Maps`}><Icon name="places" /> Google Maps</a>
    </li>
  );
}

/** "Suggest a place" and "This is wrong" are the same small form. We ask for no name or email. */
export function ReportForm({ placeId, title, hint }: { placeId: number | null; title: string; hint: string }) {
  const [message, setMessage] = useState("");
  const send = useSendReport();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    send.mutate({ placeId, message }, { onSuccess: () => setMessage("") });
  };
  return (
    <details className="panel report">
      <summary>{title}</summary>
      {send.isSuccess ? <p role="status">Thank you. A person will read it before anything changes. <button type="button" className="btn small" onClick={() => send.reset()}>Send another</button></p> : (
        <form onSubmit={submit}>
          <label htmlFor={`report-${placeId}`}>{hint}</label>
          <textarea id={`report-${placeId}`} rows={4} maxLength={1000} required minLength={5} value={message} onChange={(event) => setMessage(event.target.value)} />
          <p className="quiet">Please don't include anyone's private details.</p>
          {send.error && <p className="notice bad" role="alert">{send.error.message}</p>}
          <button className="btn primary" disabled={send.isPending}>{send.isPending ? "Sending" : "Send"}</button>
        </form>
      )}
    </details>
  );
}
