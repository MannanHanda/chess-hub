import { localDay, SMALL_SAMPLE, wallYears, yearToLookBackOn, type Account, type Wall } from "@chess-hub/shared";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { filterQuery, useAccounts, useGames, useHome, useMe, useStats, useWall } from "../api.ts";
import { AccountList } from "../components/AccountList.tsx";
import { Bones } from "../components/Bits.tsx";
import { FindingCard } from "../components/FindingCard.tsx";
import { GameWall } from "../components/GameWall.tsx";
import { Icon } from "../components/Icon.tsx";
import { LinkForm } from "../components/LinkForm.tsx";
import { NewBests } from "../components/NewBests.tsx";
import { PlayNext } from "../components/PlayNext.tsx";
import { Recap } from "../components/Recap.tsx";
import { RatingTile, ratingKey } from "../components/RatingTile.tsx";
import { SignInButton } from "../components/SignIn.tsx";
import { ImportProgress, isBusy } from "../components/SyncStatus.tsx";
import { plural } from "../format.ts";
import { rememberVisit, sinceLastVisit } from "../lastVisit.ts";

const BestWins = lazy(() => import("../components/BestWins.tsx"));
const LatestGame = lazy(() => import("../components/LatestGame.tsx"));
const PuzzleCard = lazy(() => import("../components/PuzzleCard.tsx"));
const Showcase = lazy(() => import("../components/Showcase.tsx"));

export function HomePage() {
  const me = useMe();
  const accounts = useAccounts();
  if (me.data?.signedIn === false) return <Welcome signedOut />;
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

function Welcome({ signedOut = false }: { signedOut?: boolean }) {
  return (
    <main className="page welcome">
      <div className="welcome-words">
        <h1>Your whole chess life in one place</h1>
        <p>Link Chess.com and Lichess. Replay any game you've played, and find out what your results say about you.</p>
        <LoginOutcome />
        <LinkForm />
        {signedOut && <p className="been-here">Been here before? <SignInButton /></p>}
      </div>
      <Suspense fallback={<span className="bone board-square" />}><Showcase /></Suspense>
    </main>
  );
}

function Dashboard({ accounts }: { accounts: Account[] }) {
  // Fixed for as long as the page is open, so the news doesn't vanish while it is being read.
  const [since] = useState(() => sinceLastVisit(accounts[0]!.id));
  const home = useHome(since);
  const wall = useWall();
  const stats = useStats({});
  const games = useGames({});
  const [adding, setAdding] = useState(false);
  const latest = games.data?.pages[0]?.games.find((game) => game.variant === "standard" && game.plyCount > 0);
  // The ones played most recently are the ones someone wants to see.
  const ratings = stats.data?.ratings.toSorted((a, b) => b.last.at - a.last.at).slice(0, 4) ?? [];
  const total = accounts.reduce((sum, account) => sum + account.gameCount, 0);
  const newestAt = home.data?.newestAt;
  useEffect(() => { if (newestAt !== undefined) rememberVisit(accounts[0]!.id, since, newestAt); }, [accounts, since, newestAt]);

  return (
    <main className="page home">
      <header className="page-head">
        <div>
          <h1>Welcome back, {accounts[0]!.username}</h1>
          {since !== undefined && home.data?.recap?.kind === "last_day" && <p>Nothing new since your last visit.</p>}
        </div>
        <Link className="btn" to="/stats">Explore your stats <Icon name="arrow" /></Link>
      </header>
      <LoginOutcome />

      {accounts.some(isBusy) && (
        <section className="panel stack" aria-label="Import">
          <p>{total === 0 ? "Fetching your newest games first. Your first stats appear as soon as they arrive." : <>This page uses the {plural(total, "game")} fetched so far. Older games are still arriving, so the numbers will move.</>}</p>
          {accounts.map((account) => <ImportProgress key={account.id} account={account} />)}
        </section>
      )}
      {home.error && <p className="notice bad" role="alert">{home.error.message}</p>}

      {/* Half a history could make an ordinary rating look like a best, so wait for the import to finish. */}
      {home.data?.recap && !accounts.some(isBusy) && <NewBests accountId={accounts[0]!.id} ratings={home.data.recap.ratings} />}

      <div className="home-grid">
        {home.data?.recap ? <Recap recap={home.data.recap} /> : home.isPending && <Bones heights={[330]} label="Finding what's new" />}
        {latest ? <Suspense fallback={<span className="bone" style={{ minHeight: 330 }} />}><LatestGame game={latest} /></Suspense> : games.isPending && <Bones heights={[330]} />}
      </div>

      {total > 0 && <Suspense fallback={null}><PuzzleCard /></Suspense>}

      {wall.data && <YearLink wall={wall.data} />}
      {wall.data ? wall.data.ids.length > 0 && <GameWall wall={wall.data} /> : wall.isPending && <Bones heights={[420]} label="Laying out your games" />}

      {ratings.length > 0 && (
        <section aria-label="Your ratings">
          <h2 className="section-title">Where you stand</h2>
          <div className="tiles">
            {ratings.map((rating) => (
              <Link key={ratingKey(rating)} className="panel rating-tile" to={`/stats?${filterQuery({ source: rating.source, timeClass: rating.timeClass })}`}>
                <RatingTile rating={rating} />
              </Link>
            ))}
          </div>
          <p className="quiet tiles-note">Your most recent ratings, and the change since your first rated game in each.</p>
        </section>
      )}

      {home.data && home.data.wins.length > 0 && <Suspense fallback={<Bones heights={[240]} />}><BestWins wins={home.data.wins} /></Suspense>}

      <PlayNext />

      {stats.data?.findings[0] && (
        <Link to="/stats" className="panel finding-link">
          <span className="quiet">Worth knowing</span>
          <FindingCard finding={stats.data.findings[0]} />
          <span className="btn small">See what else stands out</span>
        </Link>
      )}

      <section className="panel" id="accounts">
        <div className="panel-head">
          <h2>Your accounts</h2>
          <button type="button" className="btn small" aria-expanded={adding} onClick={() => setAdding(!adding)}><Icon name={adding ? "close" : "plus"} /> {adding ? "Close" : "Add an account"}</button>
        </div>
        {adding && <LinkForm />}
        <AccountList accounts={accounts} />
        <p className="quiet">Chess.com can take up to a day to list new games.</p>
      </section>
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
