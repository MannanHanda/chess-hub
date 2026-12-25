import type { GameSummary } from "@chess-hub/shared";
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { useAccounts, useGames } from "../api.ts";
import { Bones, Empty } from "../components/Bits.tsx";
import { FilterBar } from "../components/FilterBar.tsx";
import { GameRow } from "../components/GameRow.tsx";
import { ImportProgress, isBusy } from "../components/SyncStatus.tsx";
import { formatAgo, formatDay, plural } from "../format.ts";
import { useGameFilter } from "../useGameFilter.ts";

export function GamesPage() {
  const { filter } = useGameFilter();
  const accounts = useAccounts().data;
  const { data, error, isPending, isPlaceholderData, hasNextPage, fetchNextPage, isFetchingNextPage } = useGames(filter);
  const games = data?.pages.flatMap((page) => page.games) ?? [];
  const arriving = accounts?.some((account) => isBusy(account) && account.lastSyncedAt === null);
  const updated = Math.max(0, ...(accounts ?? []).map((account) => account.lastSyncedAt ?? 0));

  // Load the next page just before the end comes into view. The button still works by itself.
  const end = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!end.current || !hasNextPage || isFetchingNextPage) return;
    const watcher = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) void fetchNextPage(); }, { rootMargin: "600px" });
    watcher.observe(end.current);
    return () => watcher.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, games.length]);

  const days: { name: string; games: GameSummary[] }[] = [];
  for (const game of games) {
    const name = formatDay(game.playedAt);
    if (days.at(-1)?.name === name) days.at(-1)!.games.push(game);
    else days.push({ name, games: [game] });
  }

  return (
    <main className="page">
      <header className="page-head">
        <div>
          <h1>Games</h1>
          <p>{data ? `${plural(data.pages[0]!.total, "game")}${arriving ? " so far" : ""}` : isPending && "Loading"}{data && updated > 0 && `. Last updated ${formatAgo(updated)}`}</p>
        </div>
      </header>
      {accounts?.map((account) => <ImportProgress key={account.id} account={account} />)}
      <FilterBar />

      {error && <p className="notice bad" role="alert">{error.message}</p>}
      {isPending && <Bones heights={[64, 64, 64, 64, 64, 64]} label="Loading your games" />}
      {data && games.length === 0 && (accounts?.length
        ? <Empty title="No games match">Try a wider set of dates, or clear the filters above.</Empty>
        : <Empty title="No games yet" action={<Link className="btn primary" to="/">Link an account</Link>}>Link Chess.com or Lichess and your games appear here within seconds.</Empty>)}
      {days.length > 0 && (
        <div className="days" data-stale={isPlaceholderData}>
          {days.map((day) => (
            <section key={day.name}>
              <h2>{day.name}</h2>
              <ul className="game-list panel flush">{day.games.map((game) => <GameRow key={game.id} game={game} />)}</ul>
            </section>
          ))}
          {hasNextPage && (
            <button ref={end} type="button" className="btn" onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>{isFetchingNextPage ? "Loading more" : "Show more"}</button>
          )}
        </div>
      )}
    </main>
  );
}
