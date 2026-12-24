import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { gameQuery } from "./api.ts";
import { GamePage } from "./pages.tsx";

/** The browser slides between two things that carry the same name, before and after a page change. */
const NAME = "game-board";
const BOARD = ".game-page .board-square";
/** Longer than this and it is better to show the page loading than to look stuck. */
const PATIENCE_MS = 400;

/** A game's page, opened after so many moves if given. */
export const gameAddress = (id: number, move?: number) => `/games/${id}${move === undefined ? "" : `?move=${move}`}`;
export const loadGamePage = GamePage.load;

/** What was pressed to open the game now showing, so the board can shrink back into it. */
let opener: string | null = null;
let moving = false;

const canGrow = () => "startViewTransition" in document && !matchMedia("(prefers-reduced-motion: reduce)").matches;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Waits for the page to change. The browser holds a still picture meanwhile, so it must never wait long. */
function until(done: () => boolean): Promise<void> {
  return new Promise((resolve) => {
    if (done()) { resolve(); return; }
    const finish = () => { watcher.disconnect(); clearTimeout(timer); resolve(); };
    const watcher = new MutationObserver(() => { if (done()) finish(); });
    watcher.observe(document.body, { childList: true, subtree: true });
    const timer = setTimeout(finish, 2 * PATIENCE_MS);
  });
}

async function grow(from: HTMLElement | null, change: () => void, changed: () => boolean, findTo: () => HTMLElement | null) {
  moving = true;
  let to: HTMLElement | null = null;
  if (from) from.style.viewTransitionName = NAME;
  const transition = document.startViewTransition(async () => {
    if (from) from.style.viewTransitionName = "";
    change();
    await until(changed);
    // The page has its own small fade-in. This movement replaces it.
    document.querySelector<HTMLElement>("main.page")?.style.setProperty("animation", "none");
    to = findTo();
    if (to) to.style.viewTransitionName = NAME;
  });
  // "ready" fails when the browser skips the movement, such as in a hidden tab. The page still changes.
  transition.ready.catch(() => {});
  try { await transition.finished; } finally {
    if (to) (to as HTMLElement).style.viewTransitionName = "";
    moving = false;
  }
}

const inView = (element: HTMLElement | null) => {
  const edge = element?.getBoundingClientRect();
  return edge && edge.bottom > 0 && edge.top < window.innerHeight ? element : null;
};

/** Opens a game by growing its board out of whatever was pressed, and closes it the same way. */
export function useGameDoor() {
  const navigate = useNavigate();
  const queries = useQueryClient();
  const prepare = (id: number) => Promise.all([loadGamePage(), queries.prefetchQuery(gameQuery(String(id)))]);

  const open = async (id: number, from: string, pressed: HTMLElement | null, move?: number) => {
    if (moving) return;
    const go = () => void navigate(gameAddress(id, move), { state: { from } });
    opener = pressed?.closest<HTMLElement>("[data-door]")?.dataset.door ?? null;
    if (!canGrow()) { go(); return; }
    moving = true;
    await Promise.race([prepare(id).catch(() => {}), pause(PATIENCE_MS)]);
    moving = false;
    if (!queries.getQueryData(gameQuery(String(id)).queryKey)) { go(); return; }
    await grow(pressed, go, () => document.querySelector(BOARD) !== null, () => document.querySelector<HTMLElement>(BOARD));
  };

  const close = async () => {
    if (moving) return;
    const back = () => void navigate(-1);
    const door = opener;
    opener = null;
    if (!canGrow()) { back(); return; }
    await grow(
      inView(document.querySelector<HTMLElement>(BOARD)), back, () => document.querySelector(".game-page") === null,
      () => {
        const link = door === null ? null : document.querySelector<HTMLElement>(`[data-door="${door}"]`);
        return inView(link?.querySelector<HTMLElement>(".board-square") ?? link);
      },
    );
  };
  return { prepare, open, close };
}
