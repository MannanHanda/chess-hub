import { linkAccountSchema, type LinkAccount } from "@chess-hub/shared";
import { ApiError } from "./api.ts";

const WAITING = "username-waiting";

async function post(path: string, body: unknown): Promise<unknown> {
  const response = await fetch(`/api/auth/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .catch(() => { throw new ApiError(503, "Can't reach the server"); });
  const answer = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, answer?.error ?? "Sign-in didn't work. Please try again");
  return answer;
}

/** Sends the visitor to Google, which sends them back here signed in. A username typed first is kept for then. */
export async function signInWithGoogle(username?: LinkAccount): Promise<void> {
  try {
    if (username) sessionStorage.setItem(WAITING, JSON.stringify(username));
    else sessionStorage.removeItem(WAITING);
  } catch { /* private windows may refuse: they can type it again */ }
  const here = username || location.pathname === "/tour" ? "/" : location.pathname;
  const { url } = (await post("sign-in/social", { provider: "google", callbackURL: here, errorCallbackURL: "/?signin=failed" })) as { url: string };
  location.assign(url);
}

/** The username typed before signing in, once. */
export function takeWaitingUsername(): LinkAccount | null {
  try {
    const saved = sessionStorage.getItem(WAITING);
    sessionStorage.removeItem(WAITING);
    return saved ? linkAccountSchema.parse(JSON.parse(saved)) : null;
  } catch { return null; }
}

/** A full page load, so nothing of this person's is left in the page's memory for the next one. */
export async function signOut(): Promise<void> {
  await post("sign-out", {});
  location.assign("/");
}
