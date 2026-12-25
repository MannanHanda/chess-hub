import type { Source, TimeClass } from "@chess-hub/shared";
import { useState } from "react";
import { useAccounts } from "../api.ts";
import { endingNames, formatDate, resultWords, sourceNames, timeClassNames } from "../format.ts";
import { useGameFilter } from "../useGameFilter.ts";
import { Segments } from "./Bits.tsx";
import { Icon } from "./Icon.tsx";

const isoDay = (date: Date) => {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
};
type Period = "all" | "year" | "90" | "month" | "custom";
function periodStarts(): Record<Exclude<Period, "custom">, string | undefined> {
  const today = new Date();
  const [year, month, day] = [today.getFullYear(), today.getMonth(), today.getDate()];
  return { all: undefined, year: isoDay(new Date(year, 0, 1)), 90: isoDay(new Date(year, month, day - 89)), month: isoDay(new Date(year, month, 1)) };
}
const periodNames = { all: "All time", year: "This year", 90: "90 days", month: "This month", custom: "Dates" } as const;
const periods: Period[] = ["all", "year", "90", "month", "custom"];

/** The one filter bar. Games and stats both use it, and it keeps its state in the address. */
export function FilterBar({ colours = true }: { /** Off where the page has its own choice of colour. */ colours?: boolean }) {
  const { filter, change } = useGameFilter();
  const accounts = useAccounts().data ?? [];
  const [open, setOpen] = useState(false); // only matters on a small screen
  const [picking, setPicking] = useState(false);

  const starts = periodStarts();
  const preset = periods.find((name) => name !== "custom" && !filter.to && filter.from === starts[name]);
  const period = picking ? "custom" : (preset ?? "custom");

  // UltraBullet and classical only exist on Lichess, so don't offer them to everyone.
  const onLichess = accounts.some((account) => account.source === "lichess");
  const classes: TimeClass[] = onLichess ? ["ultrabullet", "bullet", "blitz", "rapid", "classical", "daily"] : ["bullet", "blitz", "rapid", "daily"];
  const sites = new Set(accounts.map((account) => account.source));

  // These have no control of their own. They arrive from a chart or the search, and can be taken off here.
  const possible: [key: "opponent" | "result" | "ending" | "hour", name: string | undefined][] = [
    ["opponent", filter.opponent && `Against ${filter.opponent}`],
    ["result", filter.result && resultWords[filter.result]], ["ending", filter.ending && `By ${endingNames[filter.ending]}`],
    ["hour", filter.hour && `${filter.hour}:00 to ${filter.hour}:59`],
  ];
  const extras = possible.filter(([, name]) => name);

  const active = [
    filter.timeClass && timeClassNames[filter.timeClass], filter.source && sourceNames[filter.source],
    colours && filter.colour && (filter.colour === "white" ? "As White" : "As Black"),
    (filter.from ?? filter.to) && (preset ? periodNames[preset] : [filter.from, filter.to].map((day) => (day ? formatDate(Date.parse(`${day}T12:00`)) : "")).join(" to ").trim()),
    filter.rated && "Rated only", filter.opening, ...extras.map(([, name]) => name),
  ].filter(Boolean);

  return (
    <section className="filters" aria-label="Filter" data-open={open}>
      <button type="button" className="btn filter-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name={open ? "close" : "filter"} /> <span>{active.length > 0 ? active.join(", ") : "All games"}</span>
      </button>
      <div className="filter-body">
        <Segments<TimeClass | ""> label="Time control" value={filter.timeClass ?? ""} onChange={(value) => change({ timeClass: value })}
          options={[["", "All"], ...classes.map((name) => [name, timeClassNames[name]] as const)]} />
        <Segments<Period> label="Period" value={period} options={periods.map((name) => [name, periodNames[name]] as const)}
          onChange={(name) => {
            setPicking(name === "custom");
            if (name !== "custom") change({ from: starts[name], to: undefined });
          }} />
        {(sites.size > 1 || filter.source) && (
          <Segments<Source | ""> label="Site" value={filter.source ?? ""} onChange={(value) => change({ source: value })}
            options={[["", "Both sites"], ["chesscom", sourceNames.chesscom], ["lichess", sourceNames.lichess]]} />
        )}
        {colours && (
          <Segments label="Colour" value={filter.colour ?? ""} onChange={(value) => change({ colour: value })}
            options={[["", "Both colours"], ["white", "White"], ["black", "Black"]]} />
        )}
        <label className="switch"><input type="checkbox" checked={Boolean(filter.rated)} onChange={(event) => change({ rated: event.target.checked ? "true" : undefined })} /> Rated only</label>
        {period === "custom" && (
          <div className="date-range">
            <label>From <input type="date" value={filter.from ?? ""} max={filter.to} onChange={(event) => change({ from: event.target.value })} /></label>
            <label>To <input type="date" value={filter.to ?? ""} min={filter.from} onChange={(event) => change({ to: event.target.value })} /></label>
          </div>
        )}
        {filter.opening && <button type="button" className="btn small chip" title="Show all openings" onClick={() => change({ opening: undefined })}>{filter.opening} <Icon name="close" /></button>}
        {extras.map(([key, name]) => <button key={key} type="button" className="btn small chip" title="Take this filter off" onClick={() => change({ [key]: undefined })}>{name} <Icon name="close" /></button>)}
        {active.length > 0 && (
          <button type="button" className="btn small bare" onClick={() => {
            setPicking(false);
            change({ source: undefined, timeClass: undefined, ...(colours && { colour: undefined }), opening: undefined, opponent: undefined, from: undefined, to: undefined, rated: undefined, result: undefined, ending: undefined, hour: undefined });
          }}>Clear</button>
        )}
      </div>
    </section>
  );
}
