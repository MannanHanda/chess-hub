import type { GameFilter, OpeningRow, Source, Tally } from "@chess-hub/shared";
import { Link } from "react-router";
import { filterQuery } from "../api.ts";
import { formatNumber, signed, sourceNames } from "../format.ts";
import { percent, ResultBar, Score } from "./Score.tsx";

export const WinsDrawsLosses = ({ row }: { row: Tally }) => (
  <span className="wdl"><ResultBar {...row} /><span className="quiet">{formatNumber(row.wins)} won, {formatNumber(row.draws)} drew, {formatNumber(row.losses)} lost</span></span>
);

/** Openings with their results. Each name leads to its games. */
export function OpeningTable({ rows, filter, sites }: { rows: OpeningRow[]; filter: GameFilter; sites: readonly Source[] }) {
  return (
    <table className="openings">
      <thead>
        <tr><th>Opening</th><th>Score</th><th>Results</th>{sites.map((site) => <th key={site} className="number">{sites.length > 1 ? `${sourceNames[site]} rating` : "Rating"}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.colour + row.name}>
            <td>
              <Link className="opening-link" to={`/games?${filterQuery({ ...filter, opening: row.name, colour: row.colour })}`}>
                <span className="piece-colour" data-colour={row.colour} /> <span>{row.name} <span className="quiet">as {row.colour === "white" ? "White" : "Black"}</span></span>
              </Link>
            </td>
            <td><Score value={row.score} games={row.games} /></td>
            <td><WinsDrawsLosses row={row} /></td>
            {sites.map((site) => {
              const change = row.ratingChange[site];
              return <td key={site} className="number" data-label={sites.length > 1 ? sourceNames[site] : "Rating"}>{change === undefined ? <span className="quiet">–</span> : <span className={change < 0 ? "down" : change > 0 ? "up" : ""}>{signed(change)}</span>}</td>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Plain bars with the number written beside each one. */
export function Bars({ rows, digits = 0 }: { rows: { label: string; share: number; note?: string }[]; digits?: number }) {
  const longest = Math.max(...rows.map((row) => row.share));
  return (
    <dl className="bars">
      {rows.map((row) => (
        <div key={row.label}>
          <dt>{row.label}</dt>
          <dd><span className="track"><i style={{ width: `${longest === 0 ? 0 : (row.share / longest) * 100}%` }} /></span><strong>{percent(row.share, digits)}</strong>{row.note && <span className="quiet">{row.note}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
