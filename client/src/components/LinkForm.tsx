import type { Source } from "@chess-hub/shared";
import { useState } from "react";
import { useLinkAccount } from "../api.ts";
import { sourceNames } from "../format.ts";
import { Segments } from "./Bits.tsx";

const sites = [["chesscom", sourceNames.chesscom], ["lichess", sourceNames.lichess]] as const;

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
      <Segments label="Site" value={source} options={sites} onChange={(next) => { setSource(next); link.reset(); }} />
      <div className="link-line">
        <input
          aria-label={`${sourceNames[source]} username`} placeholder={`Your ${sourceNames[source]} username`}
          value={username} onChange={(event) => { setUsername(event.target.value); link.reset(); }}
          required minLength={2} maxLength={30} autoComplete="off" autoCapitalize="none" spellCheck={false}
        />
        <button type="submit" className="btn primary" disabled={link.isPending}>{link.isPending ? "Looking" : "Get my games"}</button>
      </div>
      {link.error && <p className="notice bad" role="alert">{link.error.message}</p>}
      {source === "lichess" && (
        <p className="quiet">Or <a href="/api/auth/lichess">log in with Lichess</a> to prove the account is yours. It shares only your username.</p>
      )}
    </form>
  );
}
