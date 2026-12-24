import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Route, Routes } from "react-router";
import { Bones, Empty, TileBoard } from "./components/Bits.tsx";
import { Icon } from "./components/Icon.tsx";
import { isSearchKey, Search, searchKeys } from "./components/Search.tsx";
import { SignedIn } from "./components/SignIn.tsx";
import { SyncStatus } from "./components/SyncStatus.tsx";
import { ThemeButton } from "./components/ThemeButton.tsx";
import { GamesPage } from "./pages/GamesPage.tsx";
import { HomePage } from "./pages/HomePage.tsx";
import { OpenSourcePage } from "./pages/OpenSourcePage.tsx";
import { useMe } from "./api.ts";
import { loadGamePage } from "./gameDoor.ts";
import { useScrollMemory } from "./scrollMemory.ts";
import { useServerStatus } from "./useServerStatus.ts";

// Loaded only when first opened, so the first page doesn't wait for the board and chart code.
const GamePage = lazy(loadGamePage);
const StyleCardPage = lazy(() => import("./pages/StyleCardPage.tsx"));
const StatsPage = lazy(() => import("./pages/StatsPage.tsx"));
const PuzzlesPage = lazy(() => import("./pages/PuzzlesPage.tsx"));
const YearPage = lazy(() => import("./pages/YearPage.tsx"));
const AskPage = lazy(() => import("./pages/AskPage.tsx"));
const DashboardPage = lazy(() => import("./pages/DashboardPage.tsx"));
const PlacesPage = lazy(() => import("./pages/PlacesPage.tsx"));
const PlacePage = lazy(() => import("./pages/PlacePage.tsx"));
const ManagePlacesPage = lazy(() => import("./pages/ManagePlacesPage.tsx"));
const AccountPage = lazy(() => import("./pages/AccountPage.tsx"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage.tsx"));
const OwnerPage = lazy(() => import("./pages/OwnerPage.tsx"));
const DevPiecesPage = lazy(() => import("./pages/DevPiecesPage.tsx"));

const mine = (page: ReactNode) => <SignedIn>{page}</SignedIn>;
const titled = (title: string, page: ReactNode) => <><title>{title}</title>{page}</>;
const Wordmark = () => <Link to="/" className="wordmark"><TileBoard size={2} /> Chess Hub</Link>;
const FinePrint = () => <p className="fine-print">Not affiliated with Chess.com or Lichess. <Link to="/privacy">Privacy</Link>. <Link to="/open-source">Open source</Link></p>;

export function App() {
  const status = useServerStatus();
  const signedIn = useMe().data?.signedIn ?? false;
  useScrollMemory();
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!signedIn || !isSearchKey(event)) return;
      event.preventDefault(); // some browsers use this for their own search
      setSearching(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [signedIn]);

  return (
    <div className="shell">
      {searching && <Search onClose={() => setSearching(false)} />}
      <div className="sidebar">
        <Wordmark />
        {signedIn && <button type="button" className="btn search-open" aria-keyshortcuts="Control+K Meta+K" onClick={() => setSearching(true)}><Icon name="search" /> Search <kbd>{searchKeys}</kbd></button>}
        <nav className="main-nav" aria-label="Main">
          <NavLink to="/" end><Icon name="home" /> Home</NavLink>
          <NavLink to="/ask"><Icon name="ask" /> Ask</NavLink>
          <NavLink to="/games"><Icon name="games" /> Games</NavLink>
          <NavLink to="/stats"><Icon name="stats" /> Stats</NavLink>
          <NavLink to="/puzzles" className="wide-only"><Icon name="again" /> Second chances</NavLink>
          <NavLink to="/places"><Icon name="places" /> Places</NavLink>
        </nav>
        <div className="sidebar-foot">
          <SyncStatus />
          {signedIn && <Link className="foot-link" to="/account"><Icon name="person" /> Your account</Link>}
          <div className="foot-row"><span>Theme</span><ThemeButton /></div>
          <FinePrint />
        </div>
      </div>
      <div>
        <div className="mobile-bar"><Wordmark /><span className="mobile-actions">{signedIn && <button type="button" className="btn bare icon-only" aria-label="Search" onClick={() => setSearching(true)}><Icon name="search" /></button>}{signedIn && <Link className="btn bare icon-only" to="/account" aria-label="Your account"><Icon name="person" /></Link>}<ThemeButton /></span></div>
        {status === "disconnected" && (
          <div className="page" style={{ paddingBottom: 0 }}>
            <p className="notice bad" role="status">Can't reach the server. Start it with npm run dev, and this page will reconnect.</p>
          </div>
        )}
        <Suspense fallback={<main className="page"><Bones heights={[40, 120, 320]} /></main>}>
          <Routes>
            <Route index element={titled("Chess Hub", <HomePage />)} />
            <Route path="games" element={titled("Games | Chess Hub", mine(<GamesPage />))} />
            <Route path="games/:id" element={mine(<GamePage />)} />
            <Route path="puzzles" element={titled("Second chances | Chess Hub", mine(<PuzzlesPage />))} />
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
        </Suspense>
        <footer className="mobile-foot"><FinePrint /></footer>
      </div>
    </div>
  );
}
