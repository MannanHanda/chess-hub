import type { Account } from "@chess-hub/shared";
import { lazy, Suspense, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { filterQuery, useAccounts, useGames, useMe, useStats } from "../api.ts";
import { AccountList } from "../components/AccountList.tsx";
import { Bones } from "../components/Bits.tsx";
import { FindingCard } from "../components/FindingCard.tsx";
import { GameRow } from "../components/GameRow.tsx";
import { Icon } from "../components/Icon.tsx";
import { LinkForm } from "../components/LinkForm.tsx";
import { RatingTile, ratingKey } from "../components/RatingTile.tsx";
import { SignInButton } from "../components/SignIn.tsx";
import { ImportProgress, isBusy } from "../components/SyncStatus.tsx";
import { plural } from "../format.ts";

const LatestGame = lazy(() => import("../components/LatestGame.tsx"));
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
  const stats = useStats({});
  const games = useGames({});
  const [adding, setAdding] = useState(false);
  const recent = games.data?.pages[0]?.games ?? [];
  const latest = recent.find((game) => game.variant === "standard" && game.plyCount > 0);
  // The ones played most recently are the ones someone wants to see.
  const ratings = stats.data?.ratings.toSorted((a, b) => b.last.at - a.last.at).slice(0, 4) ?? [];
  const total = accounts.reduce((sum, account) => sum + account.gameCount, 0);

  return (
    <main className="page">
      <header className="page-head">
        <div>
          <h1>Welcome back, {accounts[0]!.username}</h1>
          <p>{plural(total, "game")} and counting</p>
        </div>
        <Link className="btn primary" to="/stats">Explore your stats <Icon name="arrow" /></Link>
      </header>
      <LoginOutcome />

      {accounts.some(isBusy) && (
        <section className="panel stack" aria-label="Import">
          <p>{total === 0 ? "Fetching your newest games first. Your first stats appear as soon as they arrive." : <>These stats use the {plural(total, "game")} fetched so far. Older games are still arriving, so the numbers will move.</>}</p>
          {accounts.map((account) => <ImportProgress key={account.id} account={account} />)}
        </section>
      )}
      {stats.isPending ? <Bones heights={[128]} label="Working out your ratings" /> : ratings.length > 0 && (
        <section aria-label="Your ratings">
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

      <div className="home-grid">
        {latest ? <Suspense fallback={<span className="bone" style={{ minHeight: 260 }} />}><LatestGame game={latest} /></Suspense> : games.isPending && <Bones heights={[260]} />}
        {stats.isPending ? <Bones heights={[260]} /> : stats.data?.findings[0] && (
          <Link to="/stats" className="panel finding-link">
            <span className="quiet">Worth knowing</span>
            <FindingCard finding={stats.data.findings[0]} />
            <span className="btn small">See what else stands out</span>
          </Link>
        )}
      </div>

      {recent.length > 0 && (
        <section className="panel flush">
          <div className="panel-head"><h2>Recent games</h2><Link className="link" to="/games">All games</Link></div>
          <ul className="game-list">{recent.slice(0, 5).map((game) => <GameRow key={game.id} game={game} />)}</ul>
        </section>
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
