import { SMALL_SAMPLE, wallYears, yearSchema, type OpeningRow, type StatsReport, type YearAnswer, type YearStory } from "@chess-hub/shared";
import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useStats, useWall, useYear } from "../api.ts";
import { BestWin } from "../components/BestWins.tsx";
import { Bones, Empty } from "../components/Bits.tsx";
import { Count } from "../components/Count.tsx";
import { Icon } from "../components/Icon.tsx";
import { percent, ResultBar } from "../components/Score.tsx";
import { StyleCard } from "../components/StyleCard.tsx";
import { Calendar, Climb, Discs, Hours, Squares } from "../components/YearPictures.tsx";
import { formatCalendarDay, formatDate, formatHour, formatNumber, formatTime, plural, sourceNames, timeClassNames } from "../format.ts";

/** Flat colours, one per screen, so each one feels like turning a page. */
type Tone = "ink" | "violet" | "lilac" | "plum";
interface Screen { id: string; tone: Tone; body: ReactNode; wide?: boolean }

const small = (games: number) => (games < SMALL_SAMPLE ? ", small sample" : "");

function screensFor({ story, wins, stats, results }: { story: YearStory; wins: YearAnswer["wins"]; stats: StatsReport; results: string }): Screen[] {
  const { year, overall, days, busiestDay, hours, thinking, rival, winningRun, ratings } = story;
  const lead = ratings[0];
  const others = ratings.slice(1).filter((rating) => rating.games >= SMALL_SAMPLE);
  const busiestHour = hours.indexOf(Math.max(...hours));
  const thinkingHours = thinking ? Math.round(thinking.ms / 3_600_000) : 0;
  const leftOut = results.length - overall.games;
  const over = new Date().getFullYear() > year;
  const { white, black } = stats.style;

  const screens: (Screen | false | null)[] = [
    { id: "start", tone: "ink", body: <>
      <Squares results={results} />
      <div className="story-plate"><h1 className="story-huge">Your {year}</h1><p>{over ? "The whole year" : "The year so far"}, one screen at a time.</p></div>
    </> },
    { id: "games", tone: "ink", body: <>
      <p className="story-lead">You played</p>
      <h2 className="story-huge"><Count to={overall.games} /></h2>
      <p className="story-lead">{overall.games === 1 ? "game" : "games"}</p>
      <div className="story-results"><ResultBar wins={overall.wins} draws={overall.draws} losses={overall.losses} /><p>{formatNumber(overall.wins)} won, {formatNumber(overall.draws)} drawn, {formatNumber(overall.losses)} lost</p></div>
      {leftOut > 0 && <p>{plural(leftOut, "more game")} {leftOut === 1 ? "was a variant or" : "were variants or"} had no result, so {leftOut === 1 ? "it isn't" : "they aren't"} counted here.</p>}
    </> },
    { id: "days", tone: "violet", body: <>
      <p className="story-lead">You sat down to play on</p>
      <h2 className="story-huge"><Count to={days.length} /></h2>
      <p className="story-lead">{days.length === 1 ? "day" : "different days"}</p>
      <Calendar year={year} days={days} busiest={busiestDay} />
      <p>Your busiest was {formatCalendarDay(busiestDay.day)}, with <Link className="story-link" to={`/games?from=${busiestDay.day}&to=${busiestDay.day}`}>{plural(busiestDay.games, "game")}</Link>.</p>
    </> },
    hours[busiestHour]! > 0 && { id: "hours", tone: "lilac", body: <>
      <p className="story-lead">Your favourite hour started at</p>
      <h2 className="story-huge">{formatHour(busiestHour)}</h2>
      <Hours hours={hours} />
      <p>{plural(hours[busiestHour]!, "game")} began between {formatHour(busiestHour)} and {formatHour((busiestHour + 1) % 24)}.</p>
    </> },
    thinking && thinkingHours > 0 && { id: "thinking", tone: "ink", body: <>
      <p className="story-lead">You spent</p>
      <h2 className="story-huge"><Count to={thinkingHours} /></h2>
      <p className="story-lead">{thinkingHours === 1 ? "hour" : "hours"} on your own clock</p>
      {thinking.ms >= 86_400_000 / 2 && <Discs ms={thinking.ms} />}
      <p>{plural(thinking.moves, "move")}, at {(thinking.msPerMove / 1000).toFixed(1)} seconds each.{thinking.ms >= 86_400_000 / 2 && " One disc is a whole day and night."}</p>
    </> },
    rival && { id: "rival", tone: "plum", body: <>
      <p className="story-lead">You kept running into</p>
      <h2 className="story-big">{rival.name}</h2>
      <p className="story-lead">{plural(rival.games, "game")} on {sourceNames[rival.source]}</p>
      <p className="story-versus"><span><strong><Count to={rival.wins} /></strong>won</span><span><strong><Count to={rival.draws} /></strong>drawn</span><span><strong><Count to={rival.losses} /></strong>lost</span></p>
    </> },
    winningRun && winningRun.games >= 3 && { id: "run", tone: "violet", body: <>
      <p className="story-lead">You couldn't be stopped</p>
      <h2 className="story-huge"><Count to={winningRun.games} /></h2>
      <p className="story-lead">wins in a row</p>
      <div className="story-run" aria-hidden="true">{Array.from({ length: Math.min(winningRun.games, 40) }, (_, nth) => <i key={nth} style={{ animationDelay: `${300 + nth * 70}ms` }} />)}</div>
      <p>{formatDate(winningRun.from) === formatDate(winningRun.to) ? `On ${formatDate(winningRun.from)}. The first ended at ${formatTime(winningRun.from)} and the last at ${formatTime(winningRun.to)}.` : `From ${formatDate(winningRun.from)} to ${formatDate(winningRun.to)}.`}</p>
    </> },
    lead !== undefined && { id: "rating", tone: "ink", body: <>
      <p className="story-lead">Your {timeClassNames[lead.timeClass].toLowerCase()} rating on {sourceNames[lead.source]} went from {lead.last.rating - lead.periodChange.value} to</p>
      <h2 className="story-huge"><Count to={lead.last.rating} rating /></h2>
      <Climb points={lead.points} peak={lead.peak} />
      <p>{lead.record ? "Your best ever" : over ? "Your best that year" : "Your best this year"} was {lead.peak.rating}, on {formatDate(lead.peak.at)}. {plural(lead.games, "rated game")}{small(lead.games)}.</p>
      {others.length > 0 && <ul className="story-ratings">{others.map((rating) => <li key={`${rating.accountId}/${rating.timeClass}`}>{timeClassNames[rating.timeClass]} on {sourceNames[rating.source]} <strong>{rating.last.rating - rating.periodChange.value} to {rating.last.rating}</strong></li>)}</ul>}
    </> },
    wins.length > 0 && { id: "best", tone: "lilac", body: <>
      <h2 className="story-big">{wins.length === 1 ? "The strongest player you beat" : "The strongest players you beat"}</h2>
      <div className="best-wins">{wins.map((win) => <BestWin key={win.id} wins={[win]} from={`/year/${year}?screen=best`} />)}</div>
    </> },
    (white !== null || black !== null) && { id: "openings", tone: "plum", body: <>
      <p className="story-lead">The openings you kept coming back to</p>
      <Opening label="With White" row={white} />
      <Opening label="With Black" row={black} />
    </> },
    { id: "card", tone: "ink", wide: true, body: <>
      <h2 className="story-big">Here's your {year}, on one card</h2>
      <StyleCard stats={stats} period={over ? `My ${year}` : `My ${year} so far`} fileName={`my-chess-${year}.png`} />
    </> },
  ];
  return screens.filter((screen) => screen !== false && screen !== null);
}

function Opening({ label, row }: { label: string; row: (OpeningRow & { of: number }) | null }) {
  return row && <div className="story-opening"><span className="story-lead">{label}</span><strong className="story-big">{row.name}</strong><span>{percent(row.score)} score over {plural(row.games, "game")}{small(row.games)}</span></div>;
}

export default function YearPage() {
  const year = yearSchema.safeParse(useParams().year).data ?? new Date().getFullYear();
  const answer = useYear(year);
  const stats = useStats({ from: `${year}-01-01`, to: `${year}-12-31` });
  const wall = useWall();
  const results = useMemo(() => {
    const band = wall.data && wallYears(wall.data, Intl.DateTimeFormat().resolvedOptions().timeZone).find((one) => one.year === year);
    return band ? wall.data!.results.slice(band.from, band.to) : "";
  }, [wall.data, year]);

  const error = answer.error ?? stats.error;
  const story = answer.data?.story;
  const page = (content: ReactNode) => <main className="page">{content}</main>;
  if (error) return page(<p className="notice bad" role="alert">{error.message}</p>);
  if (!answer.data || !stats.data || stats.isPlaceholderData || wall.isPending) return page(<Bones heights={[420]} label="Looking back over your year" />);
  if (!story || stats.data.overall.games === 0) return page(<Empty title={`No games in ${year}`} action={<Link className="btn" to="/">Go home</Link>}>There's no story to tell about this one.</Empty>);
  return <Story year={year} screens={screensFor({ story, wins: answer.data.wins, stats: stats.data, results })} />;
}

function Story({ year, screens }: { year: number; screens: Screen[] }) {
  const [query, setQuery] = useSearchParams();
  const navigate = useNavigate();
  // The address remembers the screen, so opening a game and coming back lands in the same place.
  const index = Math.max(0, screens.findIndex(({ id }) => id === query.get("screen")));
  const [before, setBefore] = useState({ tone: screens[index]!.tone, step: 1 });
  const screen = screens[index]!;
  const go = (step: number) => {
    const next = screens[index + step];
    if (!next) return;
    setBefore({ tone: screen.tone, step });
    setQuery({ screen: next.id }, { replace: true });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "ArrowRight") go(1);
      else if (event.key === "ArrowLeft") go(-1);
      else if (event.key === "Escape") void navigate("/");
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });
  // Pressing anywhere turns the page, unless it was meant for something on it.
  const onClick = (event: MouseEvent) => {
    if ((event.target as Element).closest("a, button, input, label, canvas[role], .panel")) return;
    go(event.clientX < window.innerWidth / 3 ? -1 : 1);
  };

  return (
    <main className="story" data-tone={before.tone} onClick={onClick}>
      <title>{`Your ${year} | Chess Hub`}</title>
      <section key={screen.id} className="story-screen" data-tone={screen.tone} data-step={before.step} aria-live="polite">
        <div className="story-body" data-wide={screen.wide}>{screen.body}</div>
      </section>
      <div className="story-top" data-tone={screen.tone}>
        <div className="story-steps" role="img" aria-label={`Screen ${index + 1} of ${screens.length}`}>{screens.map(({ id }, nth) => <i key={id} data-done={nth <= index} />)}</div>
        <Link className="btn bare icon-only" to="/" aria-label="Close"><Icon name="close" /></Link>
      </div>
      <div className="story-foot" data-tone={screen.tone}>
        <button type="button" className="btn bare" onClick={() => go(-1)} disabled={index === 0}><Icon name="back" /> Back</button>
        {index < screens.length - 1
          ? <button type="button" className="btn story-next" onClick={() => go(1)}>Next <Icon name="next" /></button>
          : <button type="button" className="btn" onClick={() => { setBefore({ tone: screen.tone, step: -1 }); setQuery({}, { replace: true }); }}>Watch again</button>}
      </div>
    </main>
  );
}
