import { useSearchParams } from "react-router";
import { useAccounts } from "../api.ts";
import { AccountList } from "../components/AccountList.tsx";
import { LinkForm } from "../components/LinkForm.tsx";

export function HomePage() {
  const accounts = useAccounts();
  const login = useSearchParams()[0].get("lichess");
  return (
    <main className="home">
      <div className="home-words">
        <h1>Chess Hub</h1>
        <p className="home-pitch">Your whole chess life in one place, online and over the board.</p>
        <AccountList accounts={accounts.data ?? []} />
        {login === "failed" && <p className="problem login" role="alert">The Lichess login didn't work. Please try again.</p>}
        {login === "cancelled" && <p className="status login">You cancelled the Lichess login. You can still add a username.</p>}
        <LinkForm />
      </div>
      <div className="empty-board" role="img" aria-label="An empty chessboard">
        {Array.from({ length: 64 }, (_, square) => (
          <span key={square} data-dark={(Math.floor(square / 8) + square) % 2 === 1} />
        ))}
      </div>
    </main>
  );
}
