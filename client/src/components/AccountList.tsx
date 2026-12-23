import type { Account } from "@chess-hub/shared";
import { useState } from "react";
import { Link } from "react-router";
import { useSyncAccount, useUnlinkAccount } from "../api.ts";
import { formatDateTime, formatNumber, plural, sourceNames } from "../format.ts";

export function AccountList({ accounts }: { accounts: Account[] }) {
  if (accounts.length === 0) return null;
  return (
    <ul className="accounts">
      {accounts.map((account) => <AccountRow key={account.id} account={account} />)}
    </ul>
  );
}

function AccountRow({ account }: { account: Account }) {
  const sync = useSyncAccount();
  const unlink = useUnlinkAccount();
  const [removing, setRemoving] = useState(false);
  const { job } = account;
  const busy = job?.status === "queued" || job?.status === "running";

  return (
    <li>
      <p>
        <span className="site" data-source={account.source}>{sourceNames[account.source]}</span>{" "}
        <strong>{account.username}</strong>{" "}
        {account.verified && <span className="quiet">Proven yours</span>}{" "}
        <Link to={`/games?source=${account.source}`}>{plural(account.gameCount, "game")}</Link>
        {account.variantCount > 0 && <span className="quiet"> ({plural(account.variantCount, "variant game")} left out of stats)</span>}
      </p>
      {busy && job && (
        <div className="progress">
          <progress value={job.total === null ? undefined : job.done} max={job.total ?? undefined} aria-label="Import progress" />
          <span role="status">
            {job.total === null ? "Starting" : `${formatNumber(job.done)} of ${formatNumber(job.total)} ${job.unit}`}
          </span>
        </div>
      )}
      {job?.status === "failed" && <p className="problem" role="alert">{job.error} What we have so far is saved.</p>}
      {!busy && (
        <p className="quiet">
          {account.lastSyncedAt && <>Last updated {formatDateTime(account.lastSyncedAt)}. {account.source === "chesscom" && "Chess.com can take up to a day to list new games."} </>}
          {removing ? (
            <>
              Remove this account and its {plural(account.gameCount, "game")} from Chess Hub?{" "}
              <button className="text" onClick={() => unlink.mutate(account.id)}>Remove</button>{" "}
              <button className="text" onClick={() => setRemoving(false)}>Keep</button>
            </>
          ) : (
            <>
              <button className="text" onClick={() => sync.mutate(account.id)}>Check for new games</button>{" "}
              <button className="text" onClick={() => setRemoving(true)}>Remove</button>
            </>
          )}
        </p>
      )}
      {(sync.error ?? unlink.error) && <p className="problem" role="alert">{(sync.error ?? unlink.error)?.message}</p>}
    </li>
  );
}
