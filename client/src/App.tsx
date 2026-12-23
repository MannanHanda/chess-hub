import { Link, NavLink, Route, Routes } from "react-router";
import { GamesPage } from "./pages/GamesPage.tsx";
import { HomePage } from "./pages/HomePage.tsx";
import { useServerStatus } from "./useServerStatus.ts";

export function App() {
  const status = useServerStatus();
  return (
    <>
      <header className="site-header">
        <Link to="/" className="wordmark">Chess Hub</Link>
        <nav aria-label="Main">
          <NavLink to="/games">Games</NavLink>
        </nav>
      </header>
      {status === "disconnected" && (
        <p className="status page-status" data-status={status} role="status">
          Can't reach the server. Start it with npm run dev, and this page will reconnect.
        </p>
      )}
      <Routes>
        <Route index element={<HomePage />} />
        <Route path="games" element={<GamesPage />} />
        <Route path="*" element={<main className="page"><h1>There's nothing at this address</h1><p><Link to="/">Go to the start</Link></p></main>} />
      </Routes>
      <footer className="site-footer">
        <p>Not affiliated with Chess.com or Lichess.</p>
      </footer>
    </>
  );
}
