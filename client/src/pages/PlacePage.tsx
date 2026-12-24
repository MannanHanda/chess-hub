import { directionsUrl, googleMapsUrl, mayBeOutOfDate, sessionTimes, weekdayNames } from "@chess-hub/shared";
import { Link, useParams } from "react-router";
import { usePlaces } from "../api.ts";
import { Bones, Empty } from "../components/Bits.tsx";
import { Icon } from "../components/Icon.tsx";
import PlaceMap from "../components/places/PlaceMap.tsx";
import { AddToCalendar } from "../components/places/AddToCalendar.tsx";
import { fullDate, PlaceTags, ReportForm, usePlaceClock, WhenLine } from "../components/places/PlaceBits.tsx";

const yesNo = (value: boolean | null, yes: string, no: string) => (value === null ? "Not known yet" : value ? yes : no);

export default function PlacePage() {
  const { id } = useParams();
  const { data, error } = usePlaces();
  const now = usePlaceClock();
  const place = data?.places.find((one) => String(one.id) === id);
  if (error) return <main className="page"><p className="notice bad" role="alert">{error.message}</p></main>;
  if (!data) return <main className="page"><Bones heights={[40, 200, 200]} label="Loading place" /></main>;
  if (!place) return <main className="page"><title>Not found | Chess Hub</title><Empty title="We can't find that place" action={<Link className="btn" to="/places">See every place</Link>} /></main>;

  const closures = place.closures.filter((closure) => closure.to >= now.day);
  return (
    <main className="page">
      <title>{`${place.name} | Chess Hub`}</title>
      <div>
        <Link className="link place-back" to="/places"><Icon name="back" /> All places</Link>
        <header className="page-head"><div><h1>{place.name}</h1><PlaceTags place={place} today={now.day} /></div>
          {data.canEdit && <Link className="btn" to={`/places/manage/${place.id}`}>Edit</Link>}</header>
      </div>
      {place.status === "live" && mayBeOutOfDate(place, now.day) && <p className="notice bad">This may be out of date. Nobody has checked it since {fullDate(place.lastChecked!)}.</p>}
      {place.status === "draft" && <p className="notice">Only you can see this. These details come from the web and nobody has confirmed them.</p>}
      <div className="place-detail">
        <section className="panel">
          <h2>When</h2>
          <WhenLine place={place} now={now} />
          {place.sessions.length > 0 && (
            <ul className="nights">{place.sessions.map((session) => (
              <li key={`${session.weekday}${session.start}`}><strong>{weekdayNames[session.weekday]}s</strong> <span>{sessionTimes(session)}</span>
                <span className="quiet">{[session.level, session.cost, session.termTimeOnly && "term time only"].filter(Boolean).join(", ") || "Cost not known yet"}</span>
                <AddToCalendar place={place} session={session} now={now} /></li>
            ))}</ul>
          )}
          {closures.length > 0 && <><h3>Closed</h3><ul className="nights">{closures.map((closure) => <li key={closure.from}>{closure.from === closure.to ? fullDate(closure.from) : `${fullDate(closure.from)} to ${fullDate(closure.to)}`} <span className="quiet">{closure.reason}</span></li>)}</ul></>}
          <p className="quiet">These are the usual nights. Check with the place before you travel.</p>
        </section>
        <section className="panel">
          <h2>What to expect</h2>
          <dl className="place-facts">
            <div><dt>Who it suits</dt><dd>{place.suits || "Not known yet"}</dd></div>
            <div><dt>Beginners</dt><dd>{yesNo(place.beginners, "Welcome", "Better once you've played a bit")}</dd></div>
            <div><dt>Boards</dt><dd>{yesNo(place.boards, "Provided", "Bring your own")}</dd></div>
            {place.notes && <div><dt>Good to know</dt><dd>{place.notes}</dd></div>}
            {place.website && <div><dt>Website</dt><dd><a className="link" href={place.website} target="_blank" rel="noreferrer">{new URL(place.website).hostname.replace(/^www\./, "")}</a></dd></div>}
            <div><dt>Last checked</dt><dd>{place.lastChecked ? fullDate(place.lastChecked) : "Not confirmed yet"} <span className="quiet">{place.source}</span></dd></div>
          </dl>
        </section>
        <section className="panel place-where">
          <h2>Where</h2>
          <p>{place.address}</p>
          <p className="place-go">
            <a className="btn primary" href={directionsUrl(place.address)} target="_blank" rel="noreferrer">Get directions</a>
            <a className="btn" href={googleMapsUrl(place.address)} target="_blank" rel="noreferrer">Open in Google Maps</a>
          </p>
          <PlaceMap places={[place]} label={`Map showing ${place.name}`} />
        </section>
      </div>
      {place.status !== "draft" && <ReportForm placeId={place.id} title="This is wrong" hint="What should it say?" />}
    </main>
  );
}
