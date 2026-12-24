import type { LinkAccount } from "@chess-hub/shared";
import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { useMe } from "../api.ts";
import { signInWithGoogle } from "../signIn.ts";
import { Bones, Empty } from "./Bits.tsx";

export function SignInButton({ username, children = "Sign in with Google" }: { username?: LinkAccount; children?: ReactNode }) {
  const start = useMutation({ mutationFn: () => signInWithGoogle(username) });
  return (
    <>
      <button type="button" className="btn primary" disabled={start.isPending} onClick={() => start.mutate()}>{start.isPending ? "Opening Google" : children}</button>
      {start.error && <p className="notice bad" role="alert">{start.error.message}</p>}
    </>
  );
}

/** Pages about your own games need you to be signed in. The server checks as well: this only explains. */
export function SignedIn({ children }: { children: ReactNode }) {
  const me = useMe();
  if (me.error) return <main className="page"><p className="notice bad" role="alert">{me.error.message}</p></main>;
  if (!me.data) return <main className="page"><Bones heights={[40, 120, 320]} /></main>;
  if (me.data.signedIn) return children;
  return (
    <main className="page">
      <Empty title="Sign in to see your games" action={<SignInButton />}>
        We only ask Google for your name and email. <Link className="link" to="/privacy">What we keep</Link>
      </Empty>
    </main>
  );
}
