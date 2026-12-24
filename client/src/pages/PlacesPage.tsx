import { matchesPlace, nextVisit, placeFilterSchema, type PlaceFilter } from "@chess-hub/shared";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { usePlaces } from "../api.ts";
import { Bones, Empty, Segments } from "../components/Bits.tsx";
import PlaceMap from "../components/places/PlaceMap.tsx";
import { PlaceCard, ReportForm, usePlaceClock } from "../components/places/PlaceBits.tsx";
import { plural } from "../format.ts";

export default function PlacesPage() {
  const { data, error } = usePlaces();
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<number | null>(null);
  const now = usePlaceClock();

  // Like the games filter, this lives in the address, and anything odd in it is ignored.
  const filter = useMemo(() => {
    const found: Record<string, string> = {};
    for (const [key, schema] of Object.entries(placeFilterSchema.shape)) if (schema.safeParse(params.get(key) ?? undefined).data) found[key] = params.get(key)!;
    return found as PlaceFilter;
  }, [params]);
  const change = (changes: Partial<Record<keyof PlaceFilter | "drafts", string | undefined>>) => setParams((current) => {
    const next = new URLSearchParams(current);
    for (const [key, value] of Object.entries(changes)) if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });

  const canEdit = data?.canEdit ?? false;
  const drafts = data?.places.filter((place) => place.status === "draft").length ?? 0;
  const showDrafts = params.get("drafts") !== "hide";
  const shown = useMemo(() => (data?.places ?? [])
    .filter((place) => (place.status === "live" || (showDrafts && place.status === "draft")) && matchesPlace(place, filter, now))
    .map((place) => { const next = nextVisit(place, now); return { place, order: next ? next.day + next.session.start : "9999" }; })
    .toSorted((a, b) => a.order.localeCompare(b.order)).map(({ place }) => place), [data, filter, now, showDrafts]);
  const filtered = Object.keys(filter).length > 0;

  const pick = (id: number) => {
    setSelected(id);
    document.getElementById(`place-${id}`)?.scrollIntoView({ block: "nearest" });
  };
  useEffect(() => { if (selected !== null && !shown.some((place) => place.id === selected)) setSelected(null); }, [shown, selected]);

  return (
    <main className="page">
      <header className="page-head">
        <div><h1>Places to play</h1><p>Chess across a real board, in and around Glasgow.</p></div>
        {canEdit && <Link className="btn" to="/places/manage">Manage places</Link>}
      </header>
      <section className="filters place-filters" aria-label="Filter">
        <Segments<NonNullable<PlaceFilter["when"]> | ""> label="When" value={filter.when ?? ""} onChange={(when) => change({ when })} options={[["", "Any time"], ["tonight", "Tonight"], ["week", "This week"]]} />
        <Segments<NonNullable<PlaceFilter["style"]> | ""> label="Style" value={filter.style ?? ""} onChange={(style) => change({ style })} options={[["", "Any style"], ["casual", "Casual"], ["competitive", "Competitive"]]} />
        <label className="switch"><input type="checkbox" checked={filter.beginners === "yes"} onChange={(event) => change({ beginners: event.target.checked ? "yes" : undefined })} /> Beginner friendly</label>
        <label className="switch"><input type="checkbox" checked={filter.boards === "yes"} onChange={(event) => change({ boards: event.target.checked ? "yes" : undefined })} /> Has boards</label>
        {canEdit && drafts > 0 && <label className="switch"><input type="checkbox" checked={showDrafts} onChange={(event) => change({ drafts: event.target.checked ? undefined : "hide" })} /> Show my drafts</label>}
      </section>
      {canEdit && drafts > 0 && showDrafts && <p className="notice">{plural(drafts, "draft")} here that only you can see. Confirm one with the club, then put it on the map from Manage places.</p>}
      {error && <p className="notice bad" role="alert">{error.message}</p>}

      <div className="places">
        <div className="places-list">
          {!data && !error && <Bones heights={[120, 120, 120]} label="Loading places" />}
          {data && <p className="quiet" role="status">{plural(shown.length, "place")}. Nights are the usual ones, so check with the place before you travel.</p>}
          {data && shown.length === 0 && (filtered
            ? <Empty title={filter.when === "tonight" ? "Nothing we know of tonight" : "No places match"} action={<button type="button" className="btn" onClick={() => change({ when: undefined, style: undefined, beginners: undefined, boards: undefined })}>Show every place</button>}>Some details aren't known yet, and those never count as a yes.</Empty>
            : <Empty title="The first places are being checked">We only list a place once a person has confirmed it. Know one? Suggest it below.</Empty>)}
          <ul>{shown.map((place) => <PlaceCard key={place.id} place={place} now={now} selected={place.id === selected} onSelect={setSelected} />)}</ul>
        </div>
        <PlaceMap places={shown} selected={selected} onSelect={pick} />
      </div>
      <ReportForm placeId={null} title="Suggest a place" hint="What's it called, where is it, and when do people play?" />
    </main>
  );
}
