import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router";
import { Bones, Empty, TileBoard } from "./components/Bits.tsx";
import { Icon } from "./components/Icon.tsx";
import { SyncStatus } from "./components/SyncStatus.tsx";
import { ThemeButton } from "./components/ThemeButton.tsx";
import { GamesPage } from "./pages/GamesPage.tsx";
import { HomePage } from "./pages/HomePage.tsx";
import { OpenSourcePage } from "./pages/OpenSourcePage.tsx";
import { useServerStatus } from "./useServerStatus.ts";

// Loaded only when first opened, so the first page doesn't wait for the board and chart code.
const GamePage = lazy(() => import("./pages/GamePage.tsx"));
const StatsPage = lazy(() => import("./pages/StatsPage.tsx"));
const AskPage = lazy(() => import("./pages/AskPage.tsx"));
const DashboardPage = lazy(() => import("./pages/DashboardPage.tsx"));
const PlacesPage = lazy(() => import("./pages/PlacesPage.tsx"));
const PlacePage = lazy(() => import("./pages/PlacePage.tsx"));
const ManagePlacesPage = lazy(() => import("./pages/ManagePlacesPage.tsx"));
const DevPiecesPage = lazy(() => import("./pages/DevPiecesPage.tsx"));

const titled = (title: string, page: ReactNode) => <><title>{title}</title>{page}</>;
const Wordmark = () => <Link to="/" className="wordmark"><TileBoard size={2} /> Chess Hub</Link>;
const FinePrint = () => <p className="fine-print">Not affiliated with Chess.com or Lichess. <Link to="/open-source">Open source</Link></p>;

export function App() {
  const status = useServerStatus();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [pathname]);

  return (
    <div className="shell">
      <div className="sidebar">
        <Wordmark />
        <nav className="main-nav" aria-label="Main">
          <NavLink to="/" end><Icon name="home" /> Home</NavLink>
          <NavLink to="/ask"><Icon name="ask" /> Ask</NavLink>
          <NavLink to="/games"><Icon name="games" /> Games</NavLink>
          <NavLink to="/stats"><Icon name="stats" /> Stats</NavLink>
          <NavLink to="/places"><Icon name="places" /> Places</NavLink>
        </nav>
        <div className="sidebar-foot">
          <SyncStatus />
          <div className="foot-row"><span>Theme</span><ThemeButton /></div>
          <FinePrint />
        </div>
      </div>
      <div>
        <div className="mobile-bar"><Wordmark /><ThemeButton /></div>
        {status === "disconnected" && (
          <div className="page" style={{ paddingBottom: 0 }}>
            <p className="notice bad" role="status">Can't reach the server. Start it with npm run dev, and this page will reconnect.</p>
          </div>
        )}
        <Suspense fallback={<main className="page"><Bones heights={[40, 120, 320]} /></main>}>
          <Routes>
            <Route index element={titled("Chess Hub", <HomePage />)} />
            <Route path="games" element={titled("Games | Chess Hub", <GamesPage />)} />
            <Route path="games/:id" element={<GamePage />} />
            <Route path="stats" element={titled("Stats | Chess Hub", <StatsPage />)} />
            <Route path="ask" element={titled("Ask | Chess Hub", <AskPage />)} />
            <Route path="places" element={titled("Places to play | Chess Hub", <PlacesPage />)} />
            <Route path="places/manage" element={titled("Manage places | Chess Hub", <ManagePlacesPage />)} />
            <Route path="places/manage/:id" element={<ManagePlacesPage />} />
            <Route path="places/:id" element={<PlacePage />} />
            <Route path="dashboards/:id" element={<DashboardPage />} />
            {import.meta.env.DEV && <Route path="dev/pieces" element={titled("Pieces | Chess Hub", <DevPiecesPage />)} />}
            <Route path="open-source" element={titled("Open source | Chess Hub", <OpenSourcePage />)} />
            <Route path="*" element={titled("Not found | Chess Hub", <main className="page"><Empty title="There's nothing at this address" action={<Link className="btn" to="/">Go home</Link>} /></main>)} />
          </Routes>
        </Suspense>
        <footer className="mobile-foot"><FinePrint /></footer>
      </div>
    </div>
  );
}
