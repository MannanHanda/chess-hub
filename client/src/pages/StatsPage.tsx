import type { RatingProgress, StatsReport, Tally } from "@chess-hub/shared";
import { SMALL_SAMPLE } from "@chess-hub/shared";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { filterQuery, useAccounts, useStats } from "../api.ts";
import { Bones, Empty, Segments } from "../components/Bits.tsx";
import { HourChart, MoveTimeChart, RatingChart } from "../components/Charts.tsx";
import { FilterBar } from "../components/FilterBar.tsx";
import { FindingCard } from "../components/FindingCard.tsx";
import { RatingTile, ratingKey } from "../components/RatingTile.tsx";
import { percent, ResultBar, Score } from "../components/Score.tsx";
import { isBusy } from "../components/SyncStatus.tsx";
import { endingNames, formatDate, formatNumber, plural, signed, sourceNames, timeClassNames } from "../format.ts";
import { useGameFilter } from "../useGameFilter.ts";

const monthName = (month: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${month}-15T00:00:00Z`));
const smallSample = (games: number) => (games < SMALL_SAMPLE ? ", small sample" : "");

/** The sections you can jump to, leaving out any that have nothing to show. */
const jumps = (stats: StatsReport) => [
  ["rating", "Rating", stats.ratings.length], ["openings", "Openings", stats.openings.families.rows.length],
  ["losses", "Losses", stats.losses.losses], ["time", "Time", stats.time.use.length], ["habits", "Habits", stats.overall.games],
].filter(([, , size]) => size) as [id: string, name: string, size: number][];

export default function StatsPage() {
  const { filter } = useGameFilter();
  const { data: stats, error, isPlaceholderData } = useStats(filter);
  const accounts = useAccounts();

  return (
    <main className="page">
      <header className="page-head">
        <div><h1>Your stats</h1><p>Change a filter and everything follows it.</p></div>
        {stats && stats.overall.games > 0 && (
          <nav className="jump" aria-label="On this page">
            {jumps(stats).map(([id, name]) => <button key={id} type="button" className="btn small bare" onClick={() => document.getElementById(id)?.scrollIntoView()}>{name}</button>)}
          </nav>
        )}
      </header>
      <FilterBar />
      {accounts.data?.some(isBusy) && <p className="notice" role="status">Games are still arriving. These stats will update when the import finishes.</p>}
      {error && <p className="notice bad" role="alert">{error.message}</p>}
      {!stats && !error && <Bones heights={[180, 220, 420]} label="Working out your stats" />}
      {stats && stats.overall.games === 0 && (accounts.data?.length
        ? <Empty title="No games match">Try a wider set of dates, or clear the filters above.</Empty>
        : <Empty title="No games yet" action={<Link className="btn primary" to="/">Link an account</Link>}>Link Chess.com or Lichess and your stats build themselves.</Empty>)}
      {stats && stats.overall.games > 0 && (
        <div className="stats" data-stale={isPlaceholderData}>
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

function Section({ id, title, note, children, side }: { id?: string; title: string; note?: ReactNode; side?: ReactNode; children: ReactNode }) {
  return (
    <section className="stat-section" id={id}>
      <div className="section-head"><div><h2>{title}</h2>{note && <p className="quiet">{note}</p>}</div>{side}</div>
      {children}
    </section>
  );
}

function Summary({ stats: { overall, skipped } }: { stats: StatsReport }) {
  return (
    <section className="panel summary" aria-label="Overall score">
      <div>
        <p className="big-number">{percent(overall.score ?? 0)}</p>
        <p>score over {plural(overall.games, "game")}{smallSample(overall.games)}</p>
      </div>
      <div className="summary-split">
        <dl>
          <div data-part="win"><dt>Won</dt><dd>{formatNumber(overall.wins)}</dd></div>
          <div data-part="draw"><dt>Drew</dt><dd>{formatNumber(overall.draws)}</dd></div>
          <div data-part="loss"><dt>Lost</dt><dd>{formatNumber(overall.losses)}</dd></div>
        </dl>
        <ResultBar {...overall} />
        <p className="quiet">A win scores 1 and a draw scores half.{skipped > 0 && ` ${plural(skipped, "game")} left out: variants, or games with no result.`}</p>
      </div>
    </section>
  );
}

function Findings({ stats: { findings } }: { stats: StatsReport }) {
  return (
    <Section title="What stands out" note={findings.length > 0
      ? "These are patterns, not reasons. Each gap is bigger than luck usually makes."
      : "Nothing stands out from ordinary luck in these games."}>
      {findings.length > 0 && <div className="cards">{findings.map((finding) => <div className="panel" key={finding.text}><FindingCard finding={finding} /></div>)}</div>}
    </Section>
  );
}

function Ratings({ ratings }: { ratings: RatingProgress[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const rating = ratings.find((row) => ratingKey(row) === picked) ?? ratings[0];
  if (!rating) return null;
  const name = timeClassNames[rating.timeClass];
  const manySites = new Set(ratings.map((row) => row.source)).size > 1;
  return (
    <Section id="rating" title="Rating" note={`Rated games only.${manySites ? " Chess.com and Lichess use different scales, so their ratings can't be compared and never share a chart." : ""}`}>
      {ratings.length > 1 && (
        <div className="tiles" role="group" aria-label="Choose a rating">
          {ratings.map((row) => (
            <button key={ratingKey(row)} type="button" className="panel rating-tile" aria-pressed={row === rating} onClick={() => setPicked(ratingKey(row))}>
              <RatingTile rating={row} />
            </button>
          ))}
        </div>
      )}
      <article className="panel">
        <div className="panel-head">
          <h3>{name} on {sourceNames[rating.source]}</h3>
          <span className="quiet">{plural(rating.games, "rated game")}</span>
        </div>
        <dl className="facts">
          <div><dt>First to last game</dt><dd>{rating.first.rating} to {rating.last.rating} <span className={rating.change < 0 ? "down" : "up"}>{signed(rating.change)}</span></dd></div>
          {rating.periodChange.from === "before" && <div><dt>From before these dates</dt><dd>{signed(rating.periodChange.value)}</dd></div>}
          <div><dt>Peak</dt><dd>{rating.peak.rating} <span className="quiet">{formatDate(rating.peak.at)}</span></dd></div>
          {rating.bestMonth && rating.bestMonth.change > 0 && <div><dt>Best month</dt><dd>{signed(rating.bestMonth.change)} <span className="quiet">{monthName(rating.bestMonth.month)}</span></dd></div>}
        </dl>
        {rating.points.length > 1 && <RatingChart rating={rating} />}
      </article>
    </Section>
  );
}

const WinsDrawsLosses = ({ row }: { row: Tally }) => (
  <span className="wdl"><ResultBar {...row} /><span className="quiet">{formatNumber(row.wins)} won, {formatNumber(row.draws)} drew, {formatNumber(row.losses)} lost</span></span>
);

function Openings({ stats }: { stats: StatsReport }) {
  const { filter } = useGameFilter();
  const [detail, setDetail] = useState<"families" | "lines">("families");
  const [shown, setShown] = useState(10);
  const { rows, total } = stats.openings[detail];
  const sites = (["chesscom", "lichess"] as const).filter((site) => stats.ratings.some((rating) => rating.source === site));
  if (rows.length === 0) return null;
  return (
    <Section id="openings" title="Openings" note="Click an opening to see its games."
      side={<Segments<"families" | "lines"> label="Detail" value={detail} options={[["families", "Openings"], ["lines", "Exact lines"]]} onChange={setDetail} />}>
      <div className="panel flush">
        <table className="openings">
          <thead>
            <tr><th>Opening</th><th>Score</th><th>Results</th>{sites.map((site) => <th key={site} className="number">{sites.length > 1 ? `${sourceNames[site]} rating` : "Rating"}</th>)}</tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((row) => (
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
        {shown < rows.length && <button type="button" className="btn bare show-more" onClick={() => setShown(shown + 20)}>Show more</button>}
      </div>
      <p className="quiet">
        {total > rows.length && `The ${rows.length} most played of ${formatNumber(total)}. `}
        Rating is the points gained or lost in rated games. Any change a site makes between games counts towards the next one.
      </p>
    </Section>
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
          <dd><span className="track"><i style={{ width: `${longest === 0 ? 0 : (row.share / longest) * 100}%` }} /></span><strong>{percent(row.share, digits)}</strong>{row.note && <span className="quiet">{row.note}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

function Losses({ stats: { losses } }: { stats: StatsReport }) {
  if (losses.losses === 0) return null;
  return (
    <Section id="losses" title="How you lose" note={`Shares of ${plural(losses.losses, "loss")}${smallSample(losses.losses)}.`}>
      <div className="panel">
        <Bars rows={losses.endings.map((row) => ({ label: endingNames[row.ending], share: row.share, note: plural(row.games, "game") }))} />
      </div>
    </Section>
  );
}

function Time({ stats: { time } }: { stats: StatsReport }) {
  const [picked, setPicked] = useState<string | null>(null);
  const use = time.use.find((row) => row.timeClass === picked) ?? time.use[0];
  if (!use) return null;
  return (
    <Section id="time" title="Where your time goes" note="Daily games have no running clock, so they aren't here."
      side={time.use.length > 1 && <Segments label="Time control" value={use.timeClass} options={time.use.map((row) => [row.timeClass, timeClassNames[row.timeClass]] as const)} onChange={setPicked} />}>
      <div className="pair">
        <article className="panel">
          <h3>Seconds on each move</h3>
          <p className="quiet">Your average over {plural(use.games, `${timeClassNames[use.timeClass].toLowerCase()} game`)}{smallSample(use.games)}</p>
          <MoveTimeChart use={use} />
        </article>
        <article className="panel">
          <h3>Share of your thinking time</h3>
          <p className="quiet">By your own moves, over the same {plural(use.games, "game")}</p>
          <Bars digits={1} rows={use.blocks.map(({ block, share }) => ({ label: `Moves ${block}`, share }))} />
        </article>
      </div>
      <article className="panel">
        <h3>Your results by time left after move 20</h3>
        <p className="quiet">All time controls in your filter together</p>
        <div className="bands">
          {time.byClock.map((band) => (
            <div key={band.band}>
              <span className="quiet">{band.band} left</span>
              <p className="band-score"><Score value={band.score} games={band.games} /></p>
              {band.games > 0 && <WinsDrawsLosses row={band} />}
            </div>
          ))}
        </div>
      </article>
    </Section>
  );
}

function Habits({ stats: { habits: { byHour, after } } }: { stats: StatsReport }) {
  return (
    <Section id="habits" title="Habits">
      <article className="panel">
        <h3>Score by hour of the day</h3>
        <p className="quiet">Above the line you score better than even, below it worse. Your own time zone. Pale bars have under {SMALL_SAMPLE} games.</p>
        <HourChart rows={byHour} />
        <details>
          <summary>Show the numbers</summary>
          <ul className="hours">{byHour.filter((row) => row.games > 0).map((row) => <li key={row.hour}><span className="quiet">{row.hour}:00</span> <Score value={row.score} games={row.games} /></li>)}</ul>
        </details>
      </article>
      <article className="panel">
        <h3>The very next game</h3>
        <p className="quiet">Same time control, started within ten minutes of the last one ending</p>
        <div className="bands two">
          {([["Straight after a loss", after.afterLoss], ["Straight after a win", after.afterWin]] as const).map(([name, row]) => (
            <div key={name}><span className="quiet">{name}</span><p className="band-score"><Score value={row.score} games={row.games} /></p>{row.games > 0 && <WinsDrawsLosses row={row} />}</div>
          ))}
        </div>
      </article>
    </Section>
  );
}
