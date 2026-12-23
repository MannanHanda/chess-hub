import { timeClassSchema, type GameFilter } from "@chess-hub/shared";
import { sourceNames, timeClassNames } from "../format.ts";
import { useGameFilter } from "../useGameFilter.ts";

const isoDay = (date: Date) => {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
};

function presets(): { name: string; from?: string }[] {
  const today = new Date();
  const [year, month, day] = [today.getFullYear(), today.getMonth(), today.getDate()];
  return [
    { name: "All time" },
    { name: "This year", from: isoDay(new Date(year, 0, 1)) },
    { name: "Last 90 days", from: isoDay(new Date(year, month, day - 89)) },
    { name: "This month", from: isoDay(new Date(year, month, 1)) },
  ];
}

/** The one filter bar. Games and stats both use it, and it keeps its state in the address. */
export function FilterBar() {
  const { filter, change } = useGameFilter();
  const select = (key: keyof GameFilter, label: string, any: string, options: [string, string][]) => (
    <label>
      {label}
      <select value={filter[key] ?? ""} onChange={(event) => change({ [key]: event.target.value || undefined })}>
        <option value="">{any}</option>
        {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>
  );
  return (
    <section className="filters" aria-label="Filter">
      {select("source", "Site", "All sites", Object.entries(sourceNames))}
      {select("timeClass", "Time control", "All", timeClassSchema.options.map((name) => [name, timeClassNames[name]]))}
      {select("colour", "Colour", "Both", [["white", "White"], ["black", "Black"]])}
      <label>From <input type="date" value={filter.from ?? ""} max={filter.to} onChange={(event) => change({ from: event.target.value })} /></label>
      <label>To <input type="date" value={filter.to ?? ""} min={filter.from} onChange={(event) => change({ to: event.target.value })} /></label>
      <label className="switch"><input type="checkbox" checked={Boolean(filter.rated)} onChange={(event) => change({ rated: event.target.checked ? "true" : undefined })} /> Rated only</label>
      <div className="presets">
        {presets().map(({ name, from }) => (
          <button key={name} aria-pressed={filter.from === from && !filter.to} onClick={() => change({ from, to: undefined })}>{name}</button>
        ))}
        {filter.opening && <button onClick={() => change({ opening: undefined })}>{filter.opening}: show all openings</button>}
      </div>
    </section>
  );
}
