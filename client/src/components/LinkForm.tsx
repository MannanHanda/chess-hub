import type { Source } from "@chess-hub/shared";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useLinkAccount, useMe } from "../api.ts";
import { signInWithGoogle, takeWaitingUsername } from "../signIn.ts";
import { sourceNames } from "../format.ts";
import { Segments } from "./Bits.tsx";

const sites = [["chesscom", sourceNames.chesscom], ["lichess", sourceNames.lichess]] as const;

export function LinkForm({ onLinked }: { onLinked?: () => void }) {
  const [source, setSource] = useState<Source>("chesscom");
  const [username, setUsername] = useState("");
  const link = useLinkAccount();
  const signedIn = useMe().data?.signedIn ?? false;
  const signIn = useMutation({ mutationFn: signInWithGoogle });
  const { mutate } = link;
  // They typed a username, then went to Google. Carry on where they left off.
  useEffect(() => {
    const waiting = signedIn ? takeWaitingUsername() : null;
    if (!waiting) return;
    setSource(waiting.source);
    setUsername(waiting.username);
    mutate(waiting);
  }, [signedIn, mutate]);
  const busy = link.isPending || signIn.isPending;
  const problem = link.error ?? signIn.error;

  return (
    <form
      className="link-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!signedIn) return signIn.mutate({ source, username: username.trim() });
        link.mutate({ source, username: username.trim() }, { onSuccess: () => { setUsername(""); onLinked?.(); } });
      }}
    >
      <Segments label="Site" value={source} options={sites} onChange={(next) => { setSource(next); link.reset(); }} />
      <div className="link-line">
        <input
          aria-label={`${sourceNames[source]} username`} placeholder={`Your ${sourceNames[source]} username`}
          value={username} onChange={(event) => { setUsername(event.target.value); link.reset(); }}
          required minLength={2} maxLength={30} autoComplete="off" autoCapitalize="none" spellCheck={false}
        />
        <button type="submit" className="btn primary" disabled={busy}>{busy ? "Looking" : "Get my games"}</button>
      </div>
      {problem && <p className="notice bad" role="alert">{problem.message}</p>}
      {!signedIn && <p className="quiet">Next you'll sign in with Google, so your stats are saved. We only ask for your name and email. <Link className="link" to="/privacy">What we keep</Link></p>}
      {signedIn && source === "lichess" && (
        <p className="quiet">Or <a href="/api/auth/lichess">log in with Lichess</a> to prove the account is yours. It shares only your username.</p>
      )}
    </form>
  );
}
