import { mayBeOutOfDate, placeKindSchema, weekdayNames, type Place, type PlaceInput } from "@chess-hub/shared";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useFinishReport, usePlaces, useReports, useSavePlace } from "../api.ts";
import { Bones, Empty, Segments } from "../components/Bits.tsx";
import { Icon } from "../components/Icon.tsx";
import PlaceMap from "../components/places/PlaceMap.tsx";
import { fullDate, kindNames, styleNames, usePlaceClock } from "../components/places/PlaceBits.tsx";
import { formatAgo } from "../format.ts";

const groups = [["draft", "Drafts to confirm"], ["live", "On the map"], ["closed", "Closed for good"]] as const;

/** Your own page for looking after the map. The server only has these addresses on your computer. */
export default function ManagePlacesPage() {
  const { id } = useParams();
  const { data, error } = usePlaces();
  if (error) return <main className="page"><p className="notice bad" role="alert">{error.message}</p></main>;
  if (!data) return <main className="page"><Bones heights={[40, 300]} /></main>;
  if (!data.canEdit) return <main className="page"><Empty title="This page is for the owner" action={<Link className="btn" to="/places">See the map</Link>} /></main>;
  if (id === undefined) return <PlaceTable places={data.places} />;
  const place = data.places.find((one) => String(one.id) === id);
  if (id !== "new" && !place) return <main className="page"><Empty title="We can't find that place" action={<Link className="btn" to="/places/manage">Back to the list</Link>} /></main>;
  return <PlaceForm key={id} place={place} />;
}

function PlaceTable({ places }: { places: Place[] }) {
  const reports = useReports().data ?? [];
  const finish = useFinishReport();
  const today = usePlaceClock().day;
  return (
    <main className="page">
      <header className="page-head"><div><h1>Manage places</h1><p>Confirm a draft with someone there, then put it on the map.</p></div><Link className="btn primary" to="/places/manage/new"><Icon name="plus" /> Add a place</Link></header>
      <section className="panel">
        <h2>Suggestions waiting ({reports.length})</h2>
        {reports.length === 0 && <p className="quiet">Nothing to read.</p>}
        <ul className="reports">{reports.map((report) => (
          <li key={report.id}>
            <div><strong>{report.placeName ?? "A new place"}</strong> <span className="quiet">{formatAgo(report.createdAt)}</span><p>{report.message}</p></div>
            <div className="report-buttons">
              <Link className="btn small" to={`/places/manage/${report.placeId ?? "new"}`}>{report.placeId ? "Edit the place" : "Add it"}</Link>
              <button type="button" className="btn small" disabled={finish.isPending} onClick={() => finish.mutate(report.id)}><Icon name="check" /> Dealt with</button>
            </div>
          </li>
        ))}</ul>
      </section>
      {groups.map(([status, title]) => {
        const rows = places.filter((place) => place.status === status);
        return rows.length > 0 && (
          <section key={status} className="panel">
            <h2>{title} ({rows.length})</h2>
            <ul className="manage-list">{rows.map((place) => (
              <li key={place.id}><Link to={`/places/manage/${place.id}`}><strong>{place.name}</strong><span className="quiet">{place.address}</span>
                <span className={place.status === "live" && mayBeOutOfDate(place, today) ? "down" : "quiet"}>{place.lastChecked ? `Checked ${fullDate(place.lastChecked)}` : "Not confirmed"}</span></Link></li>
            ))}</ul>
          </section>
        );
      })}
    </main>
  );
}

const blank: PlaceInput = {
  name: "", kind: "club", lat: 0, lng: 0, address: "", website: "", suits: "", notes: "", beginners: null, boards: null, style: null,
  status: "draft", source: "", sessions: [], closures: [], confirmed: false,
};
const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}</label>;
type Answer = "yes" | "no" | "unknown";
const answers = [["yes", "Yes"], ["no", "No"], ["unknown", "Don't know"]] as const;
const toAnswer = (value: boolean | null): Answer => (value === null ? "unknown" : value ? "yes" : "no");
const fromAnswer = (value: Answer) => (value === "unknown" ? null : value === "yes");

function PlaceForm({ place }: { place: Place | undefined }) {
  const [form, setForm] = useState<PlaceInput>(() => {
    if (!place) return blank;
    const { id: _id, lastChecked: _checked, ...details } = place;
    return { ...details, confirmed: false };
  });
  const save = useSavePlace();
  const go = useNavigate();
  const set = (changes: Partial<PlaceInput>) => setForm((current) => ({ ...current, ...changes }));
  const change = <Key extends "sessions" | "closures">(key: Key, index: number, changes: Partial<PlaceInput[Key][number]>) =>
    set({ [key]: form[key].map((row, at) => (at === index ? { ...row, ...changes } : row)) });
  const without = (key: "sessions" | "closures", index: number) => set({ [key]: form[key].filter((_, at) => at !== index) });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ id: place?.id, input: form }, { onSuccess: ({ id }) => void go(`/places/${id}`) });
  };
  const placed = form.lat !== 0;

  return (
    <main className="page">
      <title>{`${place ? `Edit ${place.name}` : "Add a place"} | Chess Hub`}</title>
      <div><Link className="link place-back" to="/places/manage"><Icon name="back" /> Manage places</Link>
        <header className="page-head"><h1>{place?.name ?? "Add a place"}</h1></header></div>
      <form className="place-form" onSubmit={submit}>
        <section className="panel">
          <h2>What and where</h2>
          <div className="field-grid">
            <Field label="Name"><input required value={form.name} onChange={(event) => set({ name: event.target.value })} /></Field>
            <Field label="Type"><select value={form.kind} onChange={(event) => set({ kind: event.target.value as Place["kind"] })}>{placeKindSchema.options.map((kind) => <option key={kind} value={kind}>{kindNames[kind]}</option>)}</select></Field>
            <Field label="Address"><input required value={form.address} onChange={(event) => set({ address: event.target.value })} /></Field>
            <Field label="Website"><input type="url" placeholder="https://" value={form.website} onChange={(event) => set({ website: event.target.value })} /></Field>
          </div>
          <p className="quiet">{placed ? "Click the map to move the pin." : "Click the map to place the pin."}</p>
          <PlaceMap label="Map for placing the pin" places={placed ? [{ id: 0, name: form.name || "New place", lat: form.lat, lng: form.lng, status: "live" }] : []} selected={0} onPick={(lat, lng) => set({ lat, lng })} />
        </section>

        <section className="panel">
          <h2>Weekly nights</h2>
          {form.sessions.map((session, index) => (
            <fieldset key={index} className="field-row">
              <legend className="sr">Night {index + 1}</legend>
              <Field label="Day"><select value={session.weekday} onChange={(event) => change("sessions", index, { weekday: Number(event.target.value) })}>{weekdayNames.map((name, day) => day > 0 && <option key={name} value={day}>{name}</option>)}</select></Field>
              <Field label="From"><input type="time" required value={session.start} onChange={(event) => change("sessions", index, { start: event.target.value })} /></Field>
              <Field label="To, if known"><input type="time" value={session.end ?? ""} onChange={(event) => change("sessions", index, { end: event.target.value || null })} /></Field>
              <Field label="Cost"><input value={session.cost} placeholder="Free" onChange={(event) => change("sessions", index, { cost: event.target.value })} /></Field>
              <Field label="Who for"><input value={session.level} onChange={(event) => change("sessions", index, { level: event.target.value })} /></Field>
              <label className="switch"><input type="checkbox" checked={session.termTimeOnly} onChange={(event) => change("sessions", index, { termTimeOnly: event.target.checked })} /> Term time only</label>
              <button type="button" className="btn icon-only" aria-label={`Remove night ${index + 1}`} onClick={() => without("sessions", index)}><Icon name="close" /></button>
            </fieldset>
          ))}
          <button type="button" className="btn small" onClick={() => set({ sessions: [...form.sessions, { weekday: 1, start: "19:00", end: null, cost: "", level: "", termTimeOnly: false }] })}><Icon name="plus" /> Add a night</button>
          <h2>Closed days</h2>
          <p className="quiet">It shows as closed on these days, then comes back by itself the day after.</p>
          {form.closures.map((closure, index) => (
            <fieldset key={index} className="field-row">
              <legend className="sr">Closure {index + 1}</legend>
              <Field label="First day closed"><input type="date" required value={closure.from} onChange={(event) => change("closures", index, { from: event.target.value })} /></Field>
              <Field label="Last day closed"><input type="date" required min={closure.from} value={closure.to} onChange={(event) => change("closures", index, { to: event.target.value })} /></Field>
              <Field label="Why"><input value={closure.reason} onChange={(event) => change("closures", index, { reason: event.target.value })} /></Field>
              <button type="button" className="btn icon-only" aria-label={`Remove closure ${index + 1}`} onClick={() => without("closures", index)}><Icon name="close" /></button>
            </fieldset>
          ))}
          <button type="button" className="btn small" onClick={() => set({ closures: [...form.closures, { from: "", to: "", reason: "" }] })}><Icon name="plus" /> Add closed days</button>
        </section>

        <section className="panel">
          <h2>What to expect</h2>
          <div className="choice-row"><span>Beginners welcome?</span><Segments label="Beginners welcome" value={toAnswer(form.beginners)} options={answers} onChange={(value) => set({ beginners: fromAnswer(value) })} /></div>
          <div className="choice-row"><span>Boards provided?</span><Segments label="Boards provided" value={toAnswer(form.boards)} options={answers} onChange={(value) => set({ boards: fromAnswer(value) })} /></div>
          <div className="choice-row"><span>Style</span><Segments<NonNullable<Place["style"]> | "unknown"> label="Style" value={form.style ?? "unknown"} options={[["casual", styleNames.casual], ["competitive", styleNames.competitive], ["both", "Both"], ["unknown", "Don't know"]]} onChange={(value) => set({ style: value === "unknown" ? null : value })} /></div>
          <Field label="Who it suits"><input value={form.suits} onChange={(event) => set({ suits: event.target.value })} /></Field>
          <Field label="Good to know"><textarea rows={4} value={form.notes} onChange={(event) => set({ notes: event.target.value })} /></Field>
        </section>

        <section className="panel">
          <h2>Checking and showing it</h2>
          <Field label="Where did these details come from?"><input required value={form.source} placeholder="Spoke to someone at the club" onChange={(event) => set({ source: event.target.value })} /></Field>
          <p className="quiet">{place?.lastChecked ? `Last confirmed ${fullDate(place.lastChecked)}.` : "Not confirmed yet."}</p>
          <label className="switch"><input type="checkbox" checked={form.confirmed} onChange={(event) => set({ confirmed: event.target.checked })} /> I confirmed these details with the place today</label>
          <div className="choice-row"><span>Who can see it?</span><Segments label="Who can see it" value={form.status} options={[["draft", "Only me"], ["live", "On the map"], ["closed", "Closed for good"]]} onChange={(status) => set({ status })} /></div>
          {save.error && <p className="notice bad" role="alert">{save.error.message}</p>}
          {!placed && <p className="quiet">Place the pin before saving.</p>}
          <button className="btn primary" disabled={save.isPending || !placed}>{save.isPending ? "Saving" : "Save"}</button>
        </section>
      </form>
    </main>
  );
}
