/** Leaving Home for this long, then coming back, counts as a new visit. */
const NEW_VISIT_MS = 60 * 60_000;
interface Visit { since?: number; newest?: number; at: number }

const keyFor = (accountId: number) => `last-visit-${accountId}`;
function load(accountId: number): Visit | null {
  try { return JSON.parse(localStorage.getItem(keyFor(accountId)) ?? "null") as Visit | null; } catch { return null; }
}

/** The newest game this browser had shown before this visit. Stays the same if the page is reloaded. */
export function sinceLastVisit(accountId: number, now = Date.now()): number | undefined {
  const visit = load(accountId);
  if (!visit) return undefined;
  return now - visit.at > NEW_VISIT_MS ? visit.newest : visit.since;
}

export function rememberVisit(accountId: number, since: number | undefined, newest: number | null, now = Date.now()) {
  const visit: Visit = { at: now, ...(since !== undefined && { since }), ...(newest !== null && { newest }) };
  try { localStorage.setItem(keyFor(accountId), JSON.stringify(visit)); } catch { /* private windows may refuse: Home shows the last day of play instead */ }
}
