const STORE = "tour-seen";
let seen = false;
try { seen = localStorage.getItem(STORE) === "yes"; } catch { /* private windows may refuse: they see it once each time they load the app */ }

/** Whether the tour has been opened in this browser. It opens by itself only the first time. */
export const tourSeen = () => seen;
export function rememberTour() {
  seen = true;
  try { localStorage.setItem(STORE, "yes"); } catch { /* remembered until reload */ }
}
