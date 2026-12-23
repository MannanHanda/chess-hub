import { useServerStatus, type ServerStatus } from "./useServerStatus.ts";

const statusText: Record<ServerStatus, string> = {
  checking: "Looking for the server",
  connected: "Server connected",
  disconnected: "Can't reach the server. Start it with npm run dev, and this page will reconnect.",
};

export function App() {
  const status = useServerStatus();

  return (
    <main className="home">
      <div className="home-words">
        <h1>Chess Hub</h1>
        <p className="home-pitch">
          Your whole chess life in one place, online and over the board.
        </p>
        <p className="status" data-status={status} role="status">
          {statusText[status]}
        </p>
      </div>
      <div className="empty-board" role="img" aria-label="An empty chessboard">
        {Array.from({ length: 64 }, (_, square) => (
          <span key={square} data-dark={(Math.floor(square / 8) + square) % 2 === 1} />
        ))}
      </div>
    </main>
  );
}
