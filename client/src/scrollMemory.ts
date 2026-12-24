import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";

const STORE = "scroll-places";
/** How long to keep correcting while a page's pictures and lists arrive. */
const SETTLE_MS = 2000;
const giveUpOn = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/** How far down each step in the browser's history was. */
const places = new Map<string, number>(load());
function load(): [string, number][] {
  try { return JSON.parse(sessionStorage.getItem(STORE) ?? "[]") as [string, number][]; } catch { return []; }
}
/** The router gives every step its own key, except the first one after the app loads, which is always "default". */
const stepName = (key: string, pathname: string) => `${key} ${pathname}`;
// Opened fresh, not reloaded or returned to from another site: start at the top, whatever was here before.
if ((performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "navigate") {
  for (const step of places.keys()) if (step.startsWith("default ")) places.delete(step);
}

/** Opening a page starts at its top. Going back returns to where you were on it. */
export function useScrollMemory() {
  const { pathname, key } = useLocation();
  const step = stepName(key, pathname);
  const how = useNavigationType();
  const now = useRef({ step, settling: false });
  const lastPath = useRef<string | null>(null);

  useLayoutEffect(() => {
    history.scrollRestoration = "manual"; // the browser would try before the page has its content
    const save = () => { if (!now.current.settling) places.set(now.current.step, window.scrollY); };
    const keep = () => { try { sessionStorage.setItem(STORE, JSON.stringify([...places].slice(-50))); } catch { /* only a reload forgets the place */ } };
    window.addEventListener("scroll", save, { passive: true });
    window.addEventListener("pagehide", keep);
    return () => { window.removeEventListener("scroll", save); window.removeEventListener("pagehide", keep); };
  }, []);

  // Changing a filter or a move is a new step on the same page, so it starts where the last one was.
  useLayoutEffect(() => {
    now.current.step = step;
    // Swapping the address, as a filter does, stays where it is. Opening a page, even the same one, does not.
    if (!places.has(step)) places.set(step, how === "REPLACE" && lastPath.current === pathname ? window.scrollY : 0);
  }, [step, how, pathname]);

  useLayoutEffect(() => {
    const samePage = lastPath.current === pathname;
    lastPath.current = pathname;
    if (how === "REPLACE" && samePage) return;
    const place = how === "POP" ? (places.get(step) ?? 0) : 0;
    const put = () => window.scrollTo({ top: place, behavior: "instant" });
    const reachable = () => document.documentElement.scrollHeight - window.innerHeight >= place;
    put();
    if (place === 0) return;
    // The page may still be too short, so try again each time it grows, until the reader takes over.
    now.current.settling = true;
    const watcher = new ResizeObserver(put);
    watcher.observe(document.body);
    const stop = () => {
      now.current.settling = false;
      watcher.disconnect();
      window.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
      for (const event of giveUpOn) window.removeEventListener(event, stop);
    };
    const timer = setTimeout(stop, SETTLE_MS);
    for (const event of giveUpOn) window.addEventListener(event, stop, { passive: true });
    // Something else moved the page, such as dragging the scroll bar.
    const onScroll = () => { if (reachable() && Math.abs(window.scrollY - place) > 2) { stop(); places.set(now.current.step, window.scrollY); } };
    window.addEventListener("scroll", onScroll, { passive: true });
    return stop;
  }, [step, how, pathname]);
}
