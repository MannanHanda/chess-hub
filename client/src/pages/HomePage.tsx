import { localDay, SMALL_SAMPLE, wallYears, yearToLookBackOn, type Account, type Wall } from "@chess-hub/shared";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router";
import { useAccounts, useGames, useHome, useMe, usePuzzles, useStats, useWall } from "../api.ts";
import { Bones, Chapter } from "../components/Bits.tsx";
import { FindingCard } from "../components/FindingCard.tsx";
import { GameWall } from "../components/GameWall.tsx";
import { Icon } from "../components/Icon.tsx";
import { LinkForm } from "../components/LinkForm.tsx";
import { NewBests } from "../components/NewBests.tsx";
import { PlayNext } from "../components/PlayNext.tsx";
import { Recap } from "../components/Recap.tsx";
import { SignInButton } from "../components/SignIn.tsx";
import { ImportProgress, isBusy } from "../components/SyncStatus.tsx";
import { sourceNames } from "../format.ts";
import { firstMonth, introduction, recapLine } from "../homeStory.ts";
import { rememberVisit, sinceLastVisit } from "../lastVisit.ts";
import { later } from "../later.tsx";
import { tourSeen } from "../tour.ts";

const BestWins = later(() => import("../components/BestWins.tsx"), <Bones heights={[240]} />);
const LatestGame = later(() => import("../components/LatestGame.tsx"), <span className="bone" style={{ minHeight: 330 }} />);
const PuzzleCard = later(() => import("../components/PuzzleCard.tsx"), null);
const Showcase = later(() => import("../components/Showcase.tsx"), <span className="bone board-square" />);

export function HomePage() {
  const me = useMe();
  const accounts = useAccounts();
  const { search } = useLocation(); // carries news, such as a sign-in that failed
  if (me.data?.signedIn === false) return tourSeen() || search ? <Welcome signedOut /> : <Navigate to="/tour" replace />;
  if (me.error) return <main className="page"><p className="notice bad" role="alert">{me.error.message}</p></main>;
  if (accounts.error) return <main className="page"><p className="notice bad" role="alert">{accounts.error.message}</p></main>;
  if (!accounts.data) return <main className="page"><Bones heights={[40, 130, 300]} /></main>;
  return accounts.data.length === 0 ? <Welcome /> : <Dashboard accounts={accounts.data} />;
}

function LoginOutcome() {
  const [query] = useSearchParams();
  const login = query.get("lichess");
  if (query.has("signin")) return <p className="notice bad" role="alert">Signing in didn't work. Please try again.</p>;
  if (query.has("account")) return <p className="notice">Your account and everything in it has been deleted.</p>;
  if (login === "failed") return <p className="notice bad" role="alert">The Lichess login didn't work. Please try again.</p>;
  if (login === "cancelled") return <p className="notice">You cancelled the Lichess login. You can still add a username.</p>;
  return null;
}

/** The same story Home tells once there are games, so a stranger knows what the username is for. */
const promise = [
  ["See what happened", "Every game from both sites, ready to replay on a board."],
  ["Find out what stands out", "The openings, times of day and clock trouble that move your results."],
  ["Try something next", "A second chance at moves you missed, and tournaments to enter."],
] as const;

function Welcome({ signedOut = false }: { signedOut?: boolean }) {
  return (
    <main className="page welcome">
      <div className="welcome-words">
        <h1>Your whole chess life in one place</h1>
        <p>Add your Chess.com or Lichess username. We read your games and tell you the story in them.</p>
        <LoginOutcome />
        <LinkForm />
        {signedOut && <div className="been-here">Been here before? <SignInButton /></div>}
        <Link className="link" to="/tour">Take the tour first</Link>
      </div>
      <Showcase />
      <ol className="promise" aria-label="What you'll get">
        {promise.map(([title, line]) => <li key={title}><h2>{title}</h2><p>{line}</p></li>)}
      </ol>
    </main>
  );
}

/**
 * Home is one story in a fixed order: what happened, what stands out, something to try, everything so far, and
 * where to play next. Each part is a Chapter, whose one line says why it is here.
 */
function Dashboard({ accounts }: { accounts: Account[] }) {
  // Fixed for as long as the page is open, so the news doesn't vanish while it is being read.
  const [since] = useState(() => sinceLastVisit(accounts[0]!.id));
  const home = useHome(since);
  const wall = useWall();
  const stats = useStats({});
  const games = useGames({});
  const puzzles = usePuzzles();
  const latest = games.data?.pages[0]?.games.find((game) => game.variant === "standard" && game.plyCount > 0);
  const total = accounts.reduce((sum, account) => sum + account.gameCount, 0);
  const firstImports = accounts.filter((account) => isBusy(account) && account.lastSyncedAt === null);
  // Nothing has ever finished arriving. Whatever needs every game waits, so a newcomer isn't shown numbers that jump about.
  const arriving = firstImports.length > 0 && accounts.every((account) => account.lastSyncedAt === null);
  const recap = home.data?.recap ?? null;
  const finding = stats.data?.findings[0];
  const newestAt = home.data?.newestAt;
  useEffect(() => { if (newestAt !== undefined) rememberVisit(accounts[0]!.id, since, newestAt); }, [accounts, since, newestAt]);

  return (
    <main className="page home">
      <header className="page-head">
        <div>
          <h1>{since === undefined ? "Hello" : "Welcome back"}, {accounts[0]!.username}</h1>
          {(home.data || arriving) && <p>{introduction({ first: since === undefined, arriving, games: total, recap: recap?.kind ?? null })}</p>}
        </div>
      </header>
      <LoginOutcome />

      {firstImports.length > 0 && (
        <section className="panel stack" aria-label="Import">
          {firstImports.map((account) => <ImportProgress key={account.id} account={account} />)}
          <p className="quiet">{arriving ? "What stands out, and your whole history, appear below once every game has arrived." : "The numbers below will move until every game has arrived."}</p>
        </section>
      )}
      {accounts.filter(({ job }) => job?.status === "failed").map(({ id, source, job }) => (
        <p key={id} className="notice bad" role="alert"><span>We couldn't get all your {sourceNames[source]} games. {job!.error} <Link to="/account">Try again from your account</Link></span></p>
      ))}
      {home.error && <p className="notice bad" role="alert">{home.error.message}</p>}

      {recap ? (
        <Chapter title={recap.kind === "new" ? "Since you were last here" : "The last day you played"} line={recapLine(recap)}>
          {/* Half a history could make an ordinary rating look like a best, so wait for the import to finish. */}
          {!accounts.some(isBusy) && <NewBests accountId={accounts[0]!.id} ratings={recap.ratings} />}
          <div className="home-grid">
            <Recap recap={recap} />
            {latest ? <LatestGame game={latest} /> : games.isPending && <Bones heights={[330]} />}
          </div>
        </Chapter>
      ) : home.isPending && <Bones heights={[330]} label="Finding what's new" />}

      {!arriving && (
        <>
          {finding ? (
            <Chapter title="What stands out" line="We compared your openings, colours, clock and time of day. This is the clearest gap.">
              <Link to="/stats" className="panel finding-link">
                <FindingCard finding={finding} />
                {finding.kind !== "flagging" && <p className="quiet">Your score is your share of the points: 1 for a win and half for a draw.</p>}
                <span className="btn small">See what else stands out</span>
              </Link>
            </Chapter>
          ) : stats.isPending && <Bones heights={[290]} label="Finding what stands out" />}

          {total > 0 && puzzles.data && (puzzles.data.puzzles.length > 0 || puzzles.data.total === 0) && (
            <Chapter title="A second chance" line="Moments from your own games where there was a better move. Can you find it this time?">
              <PuzzleCard list={puzzles.data} />
            </Chapter>
          )}

          {wall.data ? wall.data.ids.length > 0 && (
            <Chapter title="Your whole story" line={`Every game you've played since ${firstMonth(wall.data)}, and the best of your wins.`}>
              <YearLink wall={wall.data} />
              <GameWall wall={wall.data} />
              {home.data && home.data.wins.length > 0 && <BestWins wins={home.data.wins} />}
            </Chapter>
          ) : wall.isPending && <Bones heights={[420]} label="Laying out your games" />}

          <PlayNext />
        </>
      )}

      <p className="quiet">This page is built from your {[...new Set(accounts.map(({ source }) => sourceNames[source]))].join(" and ")} games. <Link to="/account">Add or remove an account</Link></p>
    </main>
  );
}

/** Offered in December and January, to anyone who played enough to have a story. */
function YearLink({ wall }: { wall: Wall }) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const year = yearToLookBackOn(localDay(Date.now(), zone));
  const games = useMemo(() => wallYears(wall, zone).find((one) => one.year === year)?.games ?? 0, [wall, zone, year]);
  if (year === null || games < SMALL_SAMPLE) return null;
  return <Link className="year-link" data-tone="violet" to={`/year/${year}`}><span><strong>Your {year}</strong>Look back on the year, one screen at a time.</span><Icon name="arrow" /></Link>;
}
