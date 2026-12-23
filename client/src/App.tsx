import { Link, NavLink, Route, Routes } from "react-router";
import { lazy, Suspense } from "react";
import { GamesPage } from "./pages/GamesPage.tsx";
import { HomePage } from "./pages/HomePage.tsx";
import { OpenSourcePage } from "./pages/OpenSourcePage.tsx";
import { useServerStatus } from "./useServerStatus.ts";

// Loaded only when first opened, so the first page doesn't wait for the board and chart code.
const GamePage = lazy(() => import("./pages/GamePage.tsx"));
const StatsPage = lazy(() => import("./pages/StatsPage.tsx"));

export function App() {
  const status = useServerStatus();
  return (
    <>
      <header className="site-header">
        <Link to="/" className="wordmark">Chess Hub</Link>
        <nav aria-label="Main">
          <NavLink to="/games">Games</NavLink>
          <NavLink to="/stats">Stats</NavLink>
        </nav>
      </header>
      {status === "disconnected" && (
        <p className="status page-status" data-status={status} role="status">
          Can't reach the server. Start it with npm run dev, and this page will reconnect.
        </p>
      )}
      <Suspense fallback={<main className="page"><p className="quiet">Loading</p></main>}>
      <Routes>
        <Route index element={<HomePage />} />
        <Route path="games" element={<GamesPage />} />
        <Route path="games/:id" element={<GamePage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="open-source" element={<OpenSourcePage />} />
        <Route path="*" element={<main className="page"><h1>There's nothing at this address</h1><p><Link to="/">Go to the start</Link></p></main>} />
      </Routes>
      </Suspense>
      <footer className="site-footer">
        <p>Not affiliated with Chess.com or Lichess. <Link to="/open-source">Open source</Link></p>
      </footer>
    </>
  );
}
