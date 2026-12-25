import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type TouchEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { TileBoard } from "./Bits.tsx";
import { Icon } from "./Icon.tsx";

/** Flat colours, one per screen, so each one feels like turning a page. */
export type Tone = "ink" | "violet" | "lilac" | "plum";
export interface Screen {
  id: string;
  tone: Tone;
  /** Can be handed a way to the next screen, for a button of its own. */
  body: ReactNode | ((next: () => void) => ReactNode);
  wide?: boolean;
}

interface Props {
  title: string;
  screens: Screen[];
  /** A bar with Back and Next along the bottom, or a round arrow at each side. */
  controls?: "bar" | "arrows";
  /** Words for the button that leaves. Without them it is a cross. */
  leave?: string;
  /** Something to draw behind every screen. Once it is ready the screens let it show through. */
  backdrop?: ((id: string, step: number) => ReactNode) | undefined;
  backdropReady?: boolean;
  /** What takes the place of "Next" on the last screen. It is handed a way back to the start. */
  last?: (again: () => void) => ReactNode;
}

/** A swipe must be at least this many pixels, so a shaky tap isn't one. */
const SWIPE = 60;
/** Things that need their own presses and swipes. */
const busy = "a, button, input, label, form, canvas[role], .panel, .board-square, .stage-window";

/** One full screen at a time: the year, and the tour. It moves only when asked, by button, key, swipe or a press anywhere. */
export function StoryShow({ title, screens, controls = "bar", leave, backdrop, backdropReady = false, last }: Props) {
  const [query, setQuery] = useSearchParams();
  const navigate = useNavigate();
  // The address remembers the screen, so opening a game and coming back lands in the same place.
  const index = Math.max(0, screens.findIndex(({ id }) => id === query.get("screen")));
  const screen = screens[index]!;
  const [before, setBefore] = useState({ tone: screen.tone, step: 1 });
  const open = (to: number) => {
    const next = screens[to];
    if (!next || to === index) return;
    setBefore({ tone: screen.tone, step: Math.sign(to - index) });
    setQuery(to === 0 ? {} : { screen: next.id }, { replace: true });
  };
  const go = (step: number) => open(index + step);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Arrow keys also move the cursor in a box, and a piece on a board.
      if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || (event.target instanceof Element && event.target.closest("input"))) return;
      if (event.key === "ArrowRight") go(1);
      else if (event.key === "ArrowLeft") go(-1);
      else if (event.key === "Escape") void navigate("/");
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });
  // Pressing anywhere turns the page, unless it was meant for something on it.
  const onClick = (event: MouseEvent) => {
    if ((event.target as Element).closest(busy)) return;
    go(event.clientX < window.innerWidth / 3 ? -1 : 1);
  };
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = ({ target, touches }: TouchEvent) => {
    const finger = touches[0]!;
    touch.current = touches.length > 1 || (target as Element).closest("input, .board-square, [data-live='true']") ? null : { x: finger.clientX, y: finger.clientY };
  };
  const onTouchEnd = ({ changedTouches }: TouchEvent) => {
    if (!touch.current) return;
    const [across, down] = [changedTouches[0]!.clientX - touch.current.x, changedTouches[0]!.clientY - touch.current.y];
    if (Math.abs(across) > SWIPE && Math.abs(across) > 2 * Math.abs(down)) go(across < 0 ? 1 : -1);
  };

  const atEnd = index === screens.length - 1;
  return (
    <main className="story" data-tone={before.tone} data-controls={controls} data-depth={backdropReady} onClick={onClick} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <title>{`${title} | Chess Hub`}</title>
      {backdrop?.(screen.id, before.step)}
      <section key={screen.id} className="story-screen" data-tone={screen.tone} data-step={before.step} aria-live="polite">
        <div className="story-body" data-wide={screen.wide}>{typeof screen.body === "function" ? screen.body(() => go(1)) : screen.body}</div>
      </section>
      <div className="story-top" data-tone={screen.tone}>
        {leave && <span className="wordmark"><TileBoard size={2} /> Chess Hub</span>}
        <div className="story-steps" role="img" aria-label={`Screen ${index + 1} of ${screens.length}`}>{screens.map(({ id }, nth) => <i key={id} data-done={nth <= index} />)}</div>
        {leave ? <Link className="btn bare" to="/">{leave}</Link> : <Link className="btn bare icon-only" to="/" aria-label="Close"><Icon name="close" /></Link>}
      </div>
      {controls === "arrows" ? (
        <>
          {index > 0 && <button type="button" className="story-arrow" data-side="back" data-tone={screen.tone} aria-label="Back" onClick={() => go(-1)}><Icon name="back" /></button>}
          {!atEnd && <button type="button" className="story-arrow" data-side="next" data-tone={screen.tone} aria-label="Next" onClick={() => go(1)}><Icon name="next" /></button>}
        </>
      ) : (
        <div className="story-foot" data-tone={screen.tone}>
          <button type="button" className="btn bare" onClick={() => go(-1)} disabled={index === 0}><Icon name="back" /> Back</button>
          {atEnd ? last?.(() => open(0)) : <button type="button" className="btn story-next" onClick={() => go(1)}>Next <Icon name="next" /></button>}
        </div>
      )}
    </main>
  );
}
