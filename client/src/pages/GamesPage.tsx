import type { GameSummary, TimeClass } from "@chess-hub/shared";
import { Link } from "react-router";
import { useAccounts, useGames } from "../api.ts";
import { AccountList } from "../components/AccountList.tsx";
import { endingNames, formatDate, plural, timeClassNames, timeControl } from "../format.ts";
import { useGameFilter } from "../useGameFilter.ts";

const tabs: TimeClass[] = ["bullet", "blitz", "rapid", "daily"];

export function GamesPage() {
  const { filter, change } = useGameFilter();
  const accounts = useAccounts();
  const { data, error, isPending, isPlaceholderData, hasNextPage, fetchNextPage, isFetchingNextPage } = useGames(filter);
  const games = data?.pages.flatMap((page) => page.games) ?? [];
  const total = data?.pages[0]?.total ?? 0;

  return (
    <main className="page">
      <h1>Games</h1>
      <AccountList accounts={accounts.data ?? []} />

      <div className="tabs" role="group" aria-label="Time control">
        <button aria-pressed={!filter.timeClass} onClick={() => change({ timeClass: undefined })}>All</button>
        {tabs.map((tab) => (
          <button key={tab} aria-pressed={filter.timeClass === tab} onClick={() => change({ timeClass: tab })}>
            {timeClassNames[tab]}
          </button>
        ))}
      </div>

      {error && <p className="problem" role="alert">{error.message}</p>}
      {!isPending && !error && games.length === 0 && (
        <p>{accounts.data?.length ? "No games match." : <>No games yet. <Link to="/">Link an account</Link> to bring yours in.</>}</p>
      )}
      {games.length > 0 && (
        <>
          <p className="quiet">{plural(total, "game")}</p>
          <div className="table-scroll" data-stale={isPlaceholderData}>
            <table className="games">
              <thead>
                <tr><th>Result</th><th>Opponent</th><th>You played</th><th className="number">Ratings</th><th>Opening</th><th>Time</th><th>Date</th></tr>
              </thead>
              <tbody>{games.map((game) => <GameRow key={game.id} game={game} />)}</tbody>
            </table>
          </div>
          {hasNextPage && (
            <button onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>
              {isFetchingNextPage ? "Loading" : "Show more"}
            </button>
          )}
        </>
      )}
    </main>
  );
}

const resultWords = { win: "Won", draw: "Drew", loss: "Lost" };

function GameRow({ game }: { game: GameSummary }) {
  return (
    <tr>
      <td>
        <span className="result" data-result={game.result ?? "unknown"}>{game.result ? resultWords[game.result] : "No result"}</span>{" "}
        {game.result && <span className="quiet">{endingNames[game.ending]}</span>}
      </td>
      <td><Link to={`/games/${game.id}`}>{game.oppName}</Link></td>
      <td><span className="piece-colour" data-colour={game.myColour} /> {game.myColour === "white" ? "White" : "Black"}</td>
      <td className="number">{game.myRating ?? "?"} <span className="quiet">v {game.oppRating ?? "?"}</span></td>
      <td>{game.variant === "standard" ? (game.openingName ?? "–") : `Variant: ${game.variant}`}</td>
      <td>{timeControl(game)} <span className="quiet">{timeClassNames[game.timeClass]}{game.rated ? "" : ", unrated"}</span></td>
      <td>{formatDate(game.playedAt)}</td>
    </tr>
  );
}
