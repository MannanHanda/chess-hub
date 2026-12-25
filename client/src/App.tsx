import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router";
import { Empty, TileBoard } from "./components/Bits.tsx";
import { Icon } from "./components/Icon.tsx";
import { isSearchKey, Search, searchKeys } from "./components/Search.tsx";
import { SignedIn } from "./components/SignIn.tsx";
import { SyncStatus } from "./components/SyncStatus.tsx";
import { ThemeButton } from "./components/ThemeButton.tsx";
import { GamesPage } from "./pages/GamesPage.tsx";
import { HomePage } from "./pages/HomePage.tsx";
import { OpenSourcePage } from "./pages/OpenSourcePage.tsx";
import { useMe } from "./api.ts";
import {
  GamePage, StyleCardPage, StatsPage, OpeningsPage, PuzzlesPage, TourPage, YearPage, AskPage, DashboardPage,
  PlacesPage, PlacePage, ManagePlacesPage, AccountPage, PrivacyPage, OwnerPage, DevPiecesPage,
} from "./pages.tsx";
import { useScrollMemory } from "./scrollMemory.ts";
import { useServerStatus } from "./useServerStatus.ts";

const mine = (page: ReactNode) => <SignedIn>{page}</SignedIn>;
const titled = (title: string, page: ReactNode) => <><title>{title}</title>{page}</>;
const Wordmark = () => <Link to="/" className="wordmark"><TileBoard size={2} /> Chess Hub</Link>;
const FinePrint = () => <p className="fine-print">Not affiliated with Chess.com or Lichess. <Link to="/privacy">Privacy</Link>. <Link to="/open-source">Open source</Link></p>;

export function App() {
  const status = useServerStatus();
  const me = useMe().data;
  const signedIn = me?.signedIn ?? false;
  const stranger = me?.signedIn === false; // most pages are about your own games, so they have nothing to show yet
  useScrollMemory();
  const [searching, setSearching] = useState(false);
  const touring = useLocation().pathname === "/tour";
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!signedIn || touring || !isSearchKey(event)) return;
      event.preventDefault(); // some browsers use this for their own search
      setSearching(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [signedIn, touring]);

  // The tour stands alone, so nobody meets the menu before they know what the app is.
  if (touring) return <TourPage />;
  return (
    <div className="shell">
      {searching && <Search onClose={() => setSearching(false)} />}
      <div className="sidebar">
        <Wordmark />
        {signedIn && <button type="button" className="btn search-open" aria-keyshortcuts="Control+K Meta+K" onClick={() => setSearching(true)}><Icon name="search" /> Search <kbd>{searchKeys}</kbd></button>}
        <nav className="main-nav" aria-label="Main">
          <NavLink to="/" end><Icon name="home" /> Home</NavLink>
          {!stranger && (
            <>
              <NavLink to="/ask"><Icon name="ask" /> Ask</NavLink>
              <NavLink to="/games"><Icon name="games" /> Games</NavLink>
              <NavLink to="/stats"><Icon name="stats" /> Stats</NavLink>
              <NavLink to="/openings" className="wide-only"><Icon name="openings" /> Openings</NavLink>
              <NavLink to="/puzzles" className="wide-only"><Icon name="again" /> Second chances</NavLink>
            </>
          )}
          <NavLink to="/places"><Icon name="places" /> Places</NavLink>
        </nav>
        <div className="sidebar-foot">
          <SyncStatus />
          {signedIn && <Link className="foot-link" to="/account"><Icon name="person" /> Your account</Link>}
          <Link className="foot-link" to="/tour"><Icon name="play" /> Take the tour</Link>
          <div className="foot-row"><span>Theme</span><ThemeButton /></div>
          <FinePrint />
        </div>
      </div>
      <div>
        <div className="mobile-bar"><Wordmark /><span className="mobile-actions">{signedIn && <button type="button" className="btn bare icon-only" aria-label="Search" onClick={() => setSearching(true)}><Icon name="search" /></button>}{signedIn && <Link className="btn bare icon-only" to="/account" aria-label="Your account"><Icon name="person" /></Link>}<ThemeButton /></span></div>
        {status === "disconnected" && (
          <div className="page" style={{ paddingBottom: 0 }}>
            <p className="notice bad" role="status">Can't reach the server. {import.meta.env.DEV ? "Start it with npm run dev, and this page will reconnect." : "This page will reconnect by itself when it's back."}</p>
          </div>
        )}
        <Routes>
          <Route index element={titled("Chess Hub", <HomePage />)} />
          <Route path="games" element={titled("Games | Chess Hub", mine(<GamesPage />))} />
          <Route path="games/:id" element={mine(<GamePage />)} />
          <Route path="puzzles" element={titled("Second chances | Chess Hub", mine(<PuzzlesPage />))} />
          <Route path="openings" element={titled("Your openings | Chess Hub", mine(<OpeningsPage />))} />
          <Route path="stats" element={titled("Stats | Chess Hub", mine(<StatsPage />))} />
          <Route path="stats/card" element={titled("Your style card | Chess Hub", mine(<StyleCardPage />))} />
          <Route path="year/:year" element={mine(<YearPage />)} />
          <Route path="ask" element={titled("Ask | Chess Hub", mine(<AskPage />))} />
          <Route path="places" element={titled("Places to play | Chess Hub", <PlacesPage />)} />
          <Route path="places/manage" element={titled("Manage places | Chess Hub", <ManagePlacesPage />)} />
          <Route path="places/manage/:id" element={<ManagePlacesPage />} />
          <Route path="places/:id" element={<PlacePage />} />
          <Route path="dashboards/:id" element={mine(<DashboardPage />)} />
          {import.meta.env.DEV && <Route path="dev/pieces" element={titled("Pieces | Chess Hub", <DevPiecesPage />)} />}
          <Route path="account" element={titled("Your account | Chess Hub", mine(<AccountPage />))} />
          <Route path="owner" element={titled("How it's going | Chess Hub", mine(<OwnerPage />))} />
          <Route path="privacy" element={titled("Privacy | Chess Hub", <PrivacyPage />)} />
          <Route path="open-source" element={titled("Open source | Chess Hub", <OpenSourcePage />)} />
          <Route path="*" element={titled("Not found | Chess Hub", <main className="page"><Empty title="There's nothing at this address" action={<Link className="btn" to="/">Go home</Link>} /></main>)} />
        </Routes>
        <footer className="mobile-foot"><FinePrint /></footer>
      </div>
    </div>
  );
}
