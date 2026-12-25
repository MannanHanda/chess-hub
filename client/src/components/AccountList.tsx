import type { Account } from "@chess-hub/shared";
import { useState } from "react";
import { Link } from "react-router";
import { useSyncAccount, useUnlinkAccount } from "../api.ts";
import { formatAgo, plural, sourceNames } from "../format.ts";
import { forgetPuzzles } from "../puzzleFinder.ts";
import { Icon } from "./Icon.tsx";
import { ImportProgress, isBusy } from "./SyncStatus.tsx";

export function AccountList({ accounts }: { accounts: Account[] }) {
  return <ul className="accounts">{accounts.map((account) => <AccountRow key={account.id} account={account} />)}</ul>;
}

function AccountRow({ account }: { account: Account }) {
  const sync = useSyncAccount();
  const unlink = useUnlinkAccount();
  const [removing, setRemoving] = useState(false);
  const busy = isBusy(account);
  const problem = sync.error ?? unlink.error;

  return (
    <li>
      <div className="account">
        <div>
          <h3>{account.username} <span className="site">{sourceNames[account.source]}</span>{account.verified && <span className="proven" title="You logged in, so we know it is yours"><Icon name="check" /> Yours</span>}</h3>
          <p className="quiet">
            <Link to={`/games?source=${account.source}`}>{plural(account.gameCount, "game")}</Link>
            {account.variantCount > 0 && `, ${plural(account.variantCount, "variant")} left out of stats`}
            {!busy && account.lastSyncedAt && `. Last updated ${formatAgo(account.lastSyncedAt)}.`}
          </p>
        </div>
        {!busy && !removing && (
          <div className="account-actions">
            <button type="button" className="btn small" onClick={() => sync.mutate(account.id)}>Check for new games</button>
            <button type="button" className="btn small bare" onClick={() => setRemoving(true)}>Remove</button>
          </div>
        )}
      </div>
      <ImportProgress account={account} />
      {removing && (
        <div className="notice bad">
          <span>Remove this account and its {plural(account.gameCount, "game")} from Chess Hub?</span>
          <div className="account-actions">
            <button type="button" className="btn small" onClick={() => { forgetPuzzles(); unlink.mutate(account.id); }} disabled={unlink.isPending}>{unlink.isPending ? "Removing" : "Remove"}</button>
            <button type="button" className="btn small bare" onClick={() => setRemoving(false)} disabled={unlink.isPending}>Keep</button>
          </div>
        </div>
      )}
      {account.job?.status === "failed" && <p className="notice bad" role="alert">{account.job.error} What we have so far is saved.</p>}
      {problem && <p className="notice bad" role="alert">{problem.message}</p>}
    </li>
  );
}
