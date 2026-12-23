import type { Source } from "@chess-hub/shared";
import { useState } from "react";
import { useLinkAccount } from "../api.ts";
import { sourceNames } from "../format.ts";

const sites: Source[] = ["chesscom", "lichess"];

export function LinkForm() {
  const [source, setSource] = useState<Source>("chesscom");
  const [username, setUsername] = useState("");
  const link = useLinkAccount();

  return (
    <form
      className="link-form"
      onSubmit={(event) => {
        event.preventDefault();
        link.mutate({ source, username: username.trim() }, { onSuccess: () => setUsername("") });
      }}
    >
      {sites.length > 1 && (
        <label>
          Site
          <select value={source} onChange={(event) => setSource(event.target.value as Source)}>
            {sites.map((site) => <option key={site} value={site}>{sourceNames[site]}</option>)}
          </select>
        </label>
      )}
      <label>
        {sourceNames[source]} username
        <input
          value={username} onChange={(event) => { setUsername(event.target.value); link.reset(); }}
          required minLength={2} maxLength={30} autoComplete="off" autoCapitalize="none" spellCheck={false}
        />
      </label>
      <button type="submit" disabled={link.isPending}>{link.isPending ? "Looking" : "Get my games"}</button>
      {source === "lichess" && (
        <p className="quiet login">
          Or <a href="/api/auth/lichess">log in with Lichess</a> to prove the account is yours. It shares only your username.
        </p>
      )}
      {link.error && <p className="problem" role="alert">{link.error.message}</p>}
    </form>
  );
}
