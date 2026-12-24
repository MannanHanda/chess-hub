import { useSyncExternalStore } from "react";

const STORE = "arrows-drawn";
let drawn = false;
try { drawn = localStorage.getItem(STORE) === "yes"; } catch { /* private windows may refuse: the tip just shows again */ }
const listeners = new Set<() => void>();
const listen = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** They know how now, so the tip goes away for good. */
export function noteDrawn() {
  if (drawn) return;
  drawn = true;
  try { localStorage.setItem(STORE, "yes"); } catch { /* gone until reload */ }
  for (const listener of listeners) listener();
}

/** Says that boards can be drawn on, until it has been done once. Hidden on touch screens, which have no right button. */
export function ArrowTip() {
  const known = useSyncExternalStore(listen, () => drawn);
  return known ? null : <p className="quiet arrow-tip">Right-click a square to mark it, or drag to draw an arrow. Hold Shift for pink.</p>;
}
