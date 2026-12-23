import type { RatingProgress, StatsReport } from "@chess-hub/shared";
import { SMALL_SAMPLE } from "@chess-hub/shared";
import { useState } from "react";
import { Link } from "react-router";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { filterQuery, useAccounts, useStats } from "../api.ts";
import { FilterBar } from "../components/FilterBar.tsx";
import { percent, ResultBar, Score } from "../components/Score.tsx";
import { endingNames, formatDate, formatNumber, plural, sourceNames, timeClassNames } from "../format.ts";
import { useGameFilter } from "../useGameFilter.ts";

const axis = { stroke: "var(--ink-soft)", fontSize: 12, tickLine: false } as const;
const tooltip = {
  contentStyle: { background: "var(--raised)", border: "1px solid var(--line)", borderRadius: 3, color: "var(--ink)" },
  itemStyle: { color: "var(--ink)" }, isAnimationActive: false,
} as const;
const signed = (value: number) => (value > 0 ? `+${formatNumber(value)}` : value < 0 ? `−${formatNumber(-value)}` : "0");
const monthName = (month: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${month}-15T00:00:00Z`));

export default function StatsPage() {
  const { filter } = useGameFilter();
  const { data: stats, error, isPlaceholderData } = useStats(filter);
  const accounts = useAccounts();
  const importing = accounts.data?.some(({ job }) => job?.status === "running" || job?.status === "queued");

  return (
    <main className="page stats">
      <h1>Your stats</h1>
      <FilterBar />
      {importing && <p className="status" role="status">Games are still arriving. These stats will update when the import finishes.</p>}
      {error && <p className="problem" role="alert">{error.message}</p>}
      {!stats && !error && <p className="quiet">Working it out</p>}
      {stats && stats.overall.games === 0 && (
        <p>{accounts.data?.length ? "No games match these filters." : <>No games yet. <Link to="/">Link an account</Link> to see your stats.</>}</p>
      )}
      {stats && stats.overall.games > 0 && (
        <div data-stale={isPlaceholderData}>
          <Summary stats={stats} />
          <Findings stats={stats} />
          <Ratings ratings={stats.ratings} />
          <Openings stats={stats} />
          <Losses stats={stats} />
          <Time stats={stats} />
          <Habits stats={stats} />
        </div>
      )}
    </main>
  );
}

function Summary({ stats: { overall, skipped } }: { stats: StatsReport }) {
  return (
    <section>
      <p className="lead">
        You score <Score value={overall.score} games={overall.games} />
      </p>
      <ResultBar {...overall} />
      <p className="quiet">
        {formatNumber(overall.wins)} won, {formatNumber(overall.draws)} drawn, {formatNumber(overall.losses)} lost. A win scores 1 and a draw scores half.
        {skipped > 0 && ` ${plural(skipped, "game")} left out: variants, or games with no result.`}
      </p>
    </section>
  );
}

function Findings({ stats: { findings } }: { stats: StatsReport }) {
  return (
    <section>
      <h2>Three things to know</h2>
      {findings.length === 0 && <p>Nothing stands out from ordinary luck in these games.</p>}
      <ul className="findings">{findings.map((finding) => <li key={finding.text}>{finding.text}</li>)}</ul>
      {findings.length > 0 && <p className="quiet">These are patterns, not reasons. Each gap is bigger than luck usually makes.</p>}
    </section>
  );
}

function Ratings({ ratings }: { ratings: RatingProgress[] }) {
  if (ratings.length === 0) return null;
  const sites = new Set(ratings.map((rating) => rating.source));
  return (
    <section>
      <h2>Progress</h2>
      {sites.size > 1 && (
        <p>Chess.com and Lichess use different scales, so a rating on one can't be compared with the other. Each has its own chart.</p>
      )}
      <div className="rating-grid">
        {ratings.map((rating) => <RatingChart key={`${rating.accountId}${rating.timeClass}`} rating={rating} showSite={sites.size > 1} />)}
      </div>
      <p className="quiet">Rated games only. Pick two dates in the filter to see the exact change between them.</p>
    </section>
  );
}

function RatingChart({ rating, showSite }: { rating: RatingProgress; showSite: boolean }) {
  const name = timeClassNames[rating.timeClass];
  return (
    <article>
      <h3>
        {showSite && <span className="site">{sourceNames[rating.source]}</span>}{" "}
        {signed(rating.change)} in {name.toLowerCase()} between your first and last rated game
      </h3>
      <p className="quiet">
        {rating.first.rating} to {rating.last.rating} over {plural(rating.games, "game")}.{" "}
        {rating.periodChange.from === "before" && `${signed(rating.periodChange.value)} counting from your rating before these dates. `}
        Peak {rating.peak.rating} on {formatDate(rating.peak.at)}.
        {rating.bestMonth && rating.bestMonth.change > 0 && ` Best month: ${monthName(rating.bestMonth.month)}, ${signed(rating.bestMonth.change)}.`}
      </p>
      {rating.points.length > 1 && (
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={rating.points} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis {...axis} dataKey="at" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={shortDate} minTickGap={48} />
            <YAxis {...axis} axisLine={false} domain={["auto", "auto"]} allowDecimals={false} />
            <Tooltip {...tooltip} labelFormatter={(at) => formatDate(Number(at))} formatter={(value) => [String(value), `${sourceNames[rating.source]} ${name.toLowerCase()}`]} />
            <Line dataKey="rating" stroke="var(--chart-main)" strokeWidth={2} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </article>
  );
}
const shortDate = (at: number) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "2-digit" }).format(at);

function Openings({ stats }: { stats: StatsReport }) {
  const { filter } = useGameFilter();
  const [detail, setDetail] = useState<"families" | "lines">("families");
  const [shown, setShown] = useState(12);
  const { rows, total } = stats.openings[detail];
  const sites = (["chesscom", "lichess"] as const).filter((site) => stats.ratings.some((rating) => rating.source === site));
  if (rows.length === 0) return null;
  return (
    <section>
      <h2>Openings</h2>
      <div className="tabs" role="group" aria-label="Detail">
        <button aria-pressed={detail === "families"} onClick={() => setDetail("families")}>Openings</button>
        <button aria-pressed={detail === "lines"} onClick={() => setDetail("lines")}>Exact lines</button>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Opening</th><th>You played</th><th>Score</th><th className="number">Won</th><th className="number">Drew</th><th className="number">Lost</th><th className="bar-cell" />
              {sites.map((site) => <th key={site} className="number">{sites.length > 1 ? `${sourceNames[site]} rating` : "Rating"}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((row) => (
              <tr key={row.colour + row.name}>
                <td><Link to={`/games?${filterQuery({ ...filter, opening: row.name, colour: row.colour })}`}>{row.name}</Link></td>
                <td>{row.colour === "white" ? "White" : "Black"}</td>
                <td><Score value={row.score} games={row.games} /></td>
                <td className="number">{row.wins}</td><td className="number">{row.draws}</td><td className="number">{row.losses}</td>
                <td className="bar-cell"><ResultBar {...row} /></td>
                {sites.map((site) => <td key={site} className="number">{row.ratingChange[site] === undefined ? "–" : signed(row.ratingChange[site])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown < rows.length && <button onClick={() => setShown(shown + 20)}>Show more</button>}
      <p className="quiet">
        {total > rows.length && `The ${rows.length} most played of ${formatNumber(total)}. `}
        Click an opening to list its games. Rating is the points gained or lost in rated games; any change a site makes between games counts towards the next one.
      </p>
    </section>
  );
}

function Losses({ stats: { losses } }: { stats: StatsReport }) {
  if (losses.losses === 0) return null;
  return (
    <section>
      <h2>How you lose</h2>
      <Bars rows={losses.endings.map((row) => ({ label: endingNames[row.ending], share: row.share, note: plural(row.games, "game") }))} />
      <p className="quiet">Shares of {formatNumber(losses.losses)} {losses.losses === 1 ? "loss" : "losses"}{losses.losses < SMALL_SAMPLE && ", small sample"}.</p>
    </section>
  );
}

/** Plain bars with the number written beside each one. */
function Bars({ rows, digits = 0 }: { rows: { label: string; share: number; note?: string }[]; digits?: number }) {
  const longest = Math.max(...rows.map((row) => row.share));
  return (
    <dl className="bars">
      {rows.map((row) => (
        <div key={row.label}>
          <dt>{row.label}</dt>
          <dd><i style={{ width: `${longest === 0 ? 0 : (row.share / longest) * 60}%` }} /> <strong className="figure">{percent(row.share, digits)}</strong> {row.note && <span className="quiet">{row.note}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

function Time({ stats: { time } }: { stats: StatsReport }) {
  if (time.use.length === 0) return null;
  return (
    <section>
      <h2>Where your time goes</h2>
      <div className="rating-grid">
        {time.use.map((use) => (
          <article key={use.timeClass}>
            <h3>{timeClassNames[use.timeClass]}</h3>
            <p className="quiet">Share of your thinking time, by your own moves. {plural(use.games, "game")}{use.games < SMALL_SAMPLE && ", small sample"}.</p>
            <Bars digits={1} rows={use.blocks.map(({ block, share }) => ({ label: `Moves ${block}`, share }))} />
            <p className="quiet">Average seconds on each move</p>
            <ResponsiveContainer width="100%" height={150}>
              <LineChart data={use.byMove.filter((move) => move.games >= SMALL_SAMPLE || use.games < SMALL_SAMPLE)} margin={{ top: 8, right: 8, bottom: 0, left: -20 }} accessibilityLayer>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis {...axis} dataKey="move" minTickGap={24} />
                <YAxis {...axis} axisLine={false} />
                <Tooltip {...tooltip} labelFormatter={(move) => `Move ${move}`} formatter={(value, _name, item) => [`${Number(value).toFixed(1)} seconds (${plural(item.payload.games, "game")})`, "Average"]} />
                <Line dataKey="seconds" stroke="var(--chart-main)" strokeWidth={2} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </article>
        ))}
      </div>
      <h3>Your results by time left after move 20</h3>
      <div className="table-scroll">
        <table className="narrow">
          <thead><tr><th>Time left</th><th>Score</th><th className="bar-cell" /></tr></thead>
          <tbody>
            {time.byClock.map((band) => (
              <tr key={band.band}><td>{band.band}</td><td><Score value={band.score} games={band.games} /></td><td className="bar-cell"><ResultBar {...band} /></td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="quiet">Daily games have no running clock, so they aren't here.</p>
    </section>
  );
}

function Habits({ stats: { habits: { byHour, after } } }: { stats: StatsReport }) {
  const hours = byHour.map((row) => ({ ...row, percent: row.score === null ? null : row.score * 100 }));
  return (
    <section>
      <h2>Habits</h2>
      <h3>Score by hour of the day</h3>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={hours} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} accessibilityLayer>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis {...axis} dataKey="hour" tickFormatter={(hour) => `${hour}:00`} minTickGap={16} />
          <YAxis {...axis} axisLine={false} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(value) => `${value}%`} />
          <Tooltip
            {...tooltip} cursor={{ fill: "var(--line)", opacity: 0.4 }} labelFormatter={(hour) => `${hour}:00 to ${hour}:59`}
            formatter={(value, _name, item) => [`${Math.round(Number(value))}% of ${plural(item.payload.games, "game")}${item.payload.games < SMALL_SAMPLE ? ", small sample" : ""}`, "Score"]}
          />
          <ReferenceLine y={50} stroke="var(--ink-soft)" />
          <Bar dataKey="percent" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false}>
            {hours.map((row) => <Cell key={row.hour} fill="var(--chart-main)" fillOpacity={row.games < SMALL_SAMPLE ? 0.35 : 1} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <p className="quiet">Your own time zone. Pale bars have under {SMALL_SAMPLE} games.</p>
      <details>
        <summary>Show the numbers</summary>
        <table className="narrow">
          <thead><tr><th>Hour</th><th>Score</th></tr></thead>
          <tbody>{byHour.filter((row) => row.games > 0).map((row) => <tr key={row.hour}><td>{row.hour}:00</td><td><Score value={row.score} games={row.games} /></td></tr>)}</tbody>
        </table>
      </details>

      <h3>The very next game</h3>
      <table className="narrow">
        <tbody>
          <tr><td>Straight after a loss</td><td><Score value={after.afterLoss.score} games={after.afterLoss.games} /></td><td className="bar-cell"><ResultBar {...after.afterLoss} /></td></tr>
          <tr><td>Straight after a win</td><td><Score value={after.afterWin.score} games={after.afterWin.games} /></td><td className="bar-cell"><ResultBar {...after.afterWin} /></td></tr>
        </tbody>
      </table>
      <p className="quiet">Counts games in the same time control that start within ten minutes of the last one ending.</p>
    </section>
  );
}
