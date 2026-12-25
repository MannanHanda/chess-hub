import type { Account } from "@chess-hub/shared";
import { useAccounts, useFreshGames, useSyncAccount } from "../api.ts";
import { formatAgo, formatNumber, sourceNames } from "../format.ts";
import { Icon } from "./Icon.tsx";

export const isBusy = ({ job }: Account) => job?.status === "queued" || job?.status === "running";

export function ImportProgress({ account }: { account: Account }) {
  const { job } = account;
  if (!job || !isBusy(account)) return null;
  return (
    <div className="sync-busy" role="status">
      <span>{sourceNames[account.source]}: {job.total === null ? "starting" : `${formatNumber(job.done)} of ${formatNumber(job.total)} ${job.unit}`}</span>
      <progress value={job.total === null ? undefined : job.done} max={job.total ?? undefined} aria-label={`${sourceNames[account.source]} import`} />
    </div>
  );
}

/** Always on the page: how fresh the games are, and a button to fetch new ones. It also refreshes everything else when games arrive. */
export function SyncStatus() {
  const { data } = useAccounts();
  useFreshGames(data);
  const accounts = data ?? [];
  const sync = useSyncAccount();
  if (accounts.length === 0) return null;
  const busy = accounts.filter(isBusy);
  if (busy.length > 0) return <>{busy.map((account) => <ImportProgress key={account.id} account={account} />)}</>;
  const updated = Math.max(...accounts.map((account) => account.lastSyncedAt ?? 0));
  return (
    <div className="sync">
      <span title="Chess.com can take up to a day to list new games">{updated > 0 ? `Updated ${formatAgo(updated)}` : "Not updated yet"}</span>
      <button
        type="button" className={`btn bare icon-only${sync.isPending ? " spinning" : ""}`} aria-label="Check for new games" title="Check for new games"
        onClick={() => accounts.forEach((account) => sync.mutate(account.id))}
      >
        <Icon name="sync" />
      </button>
    </div>
  );
}
