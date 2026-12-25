import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { deleteMyAccount, useAccounts, useMe } from "../api.ts";
import { AccountList } from "../components/AccountList.tsx";
import { Icon } from "../components/Icon.tsx";
import { LinkForm } from "../components/LinkForm.tsx";
import { signOut } from "../signIn.ts";

export default function AccountPage() {
  const me = useMe().data!; // <SignedIn> has already waited for it
  const [confirm, setConfirm] = useState("");
  const leave = useMutation({ mutationFn: signOut });
  const remove = useMutation({ mutationFn: deleteMyAccount, onSuccess: () => location.assign("/?account=deleted") });

  return (
    <main className="page narrow">
      <header className="page-head">
        <div><h1>Your account</h1><p>{me.signInNeeded ? [me.name, me.email].filter(Boolean).join(", ") : "This copy runs on your own computer, so there's no sign-in."}</p></div>
        {me.signInNeeded && <button type="button" className="btn" disabled={leave.isPending} onClick={() => leave.mutate()}>Sign out</button>}
      </header>
      {leave.error && <p className="notice bad" role="alert">{leave.error.message}</p>}

      <ChessAccounts />

      <section className="panel stack">
        <h2>Your data</h2>
        <p>One file with your games, linked accounts, dashboards, questions and the days you visited. <Link className="link" to="/privacy">What we keep and why</Link></p>
        <a className="btn" href="/api/me/data" download>Download my data</a>
      </section>

      {me.owner && (
        <section className="panel stack">
          <h2>For you as the owner</h2>
          <p>Who comes back, what people ask, and anything that broke.</p>
          <Link className="btn" to="/owner">See how it's going</Link>
        </section>
      )}

      {me.signInNeeded && (
        <section className="panel stack">
          <h2>Delete your account</h2>
          <p>This removes your games, dashboards, questions and sign-in straight away. It can't be undone. Copies in our daily backups are gone within eight days.</p>
          <form className="link-line" onSubmit={(event) => { event.preventDefault(); remove.mutate(); }}>
            <input aria-label="Type delete to confirm" placeholder="Type delete to confirm" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="off" autoCapitalize="none" />
            <button type="submit" className="btn danger" disabled={confirm.trim().toLowerCase() !== "delete" || remove.isPending}>{remove.isPending ? "Deleting" : "Delete my account"}</button>
          </form>
          {remove.error && <p className="notice bad" role="alert">{remove.error.message}</p>}
        </section>
      )}
    </main>
  );
}

function ChessAccounts() {
  const { data: accounts, error } = useAccounts();
  const [adding, setAdding] = useState(false);
  if (error) return <p className="notice bad" role="alert">{error.message}</p>;
  if (!accounts) return null;
  const open = adding || accounts.length === 0;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Your chess accounts</h2>
        {accounts.length > 0 && <button type="button" className="btn small" aria-expanded={adding} onClick={() => setAdding(!adding)}><Icon name={adding ? "close" : "plus"} /> {adding ? "Close" : "Add an account"}</button>}
      </div>
      {open && <LinkForm />}
      <AccountList accounts={accounts} />
      <p className="quiet">Chess.com can take up to a day to list new games.</p>
    </section>
  );
}
