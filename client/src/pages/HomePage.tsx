import { useAccounts } from "../api.ts";
import { AccountList } from "../components/AccountList.tsx";
import { LinkForm } from "../components/LinkForm.tsx";

export function HomePage() {
  const accounts = useAccounts();
  return (
    <main className="home">
      <div className="home-words">
        <h1>Chess Hub</h1>
        <p className="home-pitch">Your whole chess life in one place, online and over the board.</p>
        <AccountList accounts={accounts.data ?? []} />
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
