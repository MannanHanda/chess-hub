import type { SearchAnswer } from "@chess-hub/shared";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router";
import { filterQuery, usePlaces, useSearch } from "../api.ts";
import { plural, sourceNames } from "../format.ts";
import { Icon, type IconName } from "./Icon.tsx";
import { ResultBar } from "./Score.tsx";

/** Long enough to skip a request for every letter, short enough not to notice. */
const PAUSE_MS = 120;

interface Row { to: string; icon: IconName; title: string; site?: string; tally?: SearchAnswer["openings"][number] }
interface Group { name: string; rows: Row[] }

/** The extra words are other things people might type. */
const pages: (Row & { words: string })[] = [
  { to: "/", icon: "home", title: "Home", words: "start new recap wall" },
  { to: "/games", icon: "games", title: "Games", words: "list history" },
  { to: "/stats", icon: "stats", title: "Stats", words: "statistics rating losses time habits" },
  { to: "/openings", icon: "openings", title: "Your openings", words: "explorer tree repertoire moves lines position board" },
  { to: "/puzzles", icon: "again", title: "Second chances", words: "puzzles tactics mistakes blunders missed practice training" },
  { to: "/ask", icon: "ask", title: "Ask", words: "chat question ai" },
  { to: "/places", icon: "places", title: "Places to play", words: "map clubs glasgow" },
  { to: `/year/${new Date().getFullYear()}`, icon: "star", title: `Your ${new Date().getFullYear()}`, words: "year story review" },
  { to: "/stats/card", icon: "star", title: "Your style card", words: "picture share" },
  { to: "/account", icon: "person", title: "Your account", words: "settings sign out delete add remove link username" },
  { to: "/tour", icon: "play", title: "Take the tour", words: "help intro introduction guide how it works" },
  { to: "/privacy", icon: "check", title: "Privacy", words: "data cookies" },
];
/** Every word typed must start a word in the text. */
const matches = (typed: string, text: string) => {
  const has = text.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  return typed.toLowerCase().split(/\s+/).every((word) => has.some((one) => one.startsWith(word)));
};

export const searchKeys = /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K";
export const isSearchKey = (event: { key: string; ctrlKey: boolean; metaKey: boolean }) => (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";

/** Opens over any page. Type, move with the arrows, press Enter. */
export function Search({ onClose }: { onClose(): void }) {
  const box = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState("");
  const [asked, setAsked] = useState("");
  const [at, setAt] = useState(0);
  const openWhenReady = useRef(false);
  const id = useId();
  const text = typed.trim();

  // A real <dialog> keeps the keyboard inside it, and gives it back to the page afterwards.
  useEffect(() => { if (!box.current!.open) box.current!.showModal(); }, []);
  useEffect(() => { const wait = setTimeout(() => setAsked(text), PAUSE_MS); return () => clearTimeout(wait); }, [text]);

  const { data, error, isPlaceholderData, isFetching } = useSearch(asked);
  const places = usePlaces().data?.places ?? [];
  const ready = text === asked && !isPlaceholderData && !isFetching;

  const groups: Group[] = [{ name: "Pages", rows: pages.filter((page) => text === "" || matches(text, text.length < 3 ? page.title : `${page.title} ${page.words}`)) }];
  if (text !== "") {
    const [opponent, opening] = [data?.opponents[0], data?.openings[0]];
    // Enter opens the first row, so lead with whichever they have met most. An exact name always wins.
    const openingsFirst = opening !== undefined && opponent?.name.toLowerCase() !== text.toLowerCase() && opening.games > (opponent?.games ?? 0);
    const found: Group[] = [

      { name: "Opponents", rows: (data?.opponents ?? []).map((one) => ({ to: `/games?${filterQuery({ opponent: one.name, source: one.source })}`, icon: "person", title: one.name, site: sourceNames[one.source], tally: one })) },
      { name: "Openings", rows: (data?.openings ?? []).map((one) => ({ to: `/stats?${filterQuery({ opening: one.name })}`, icon: "games", title: one.name, tally: one })) },
    ];
    groups.push(
      { name: "Places", rows: places.filter((place) => matches(text, place.name)).slice(0, 4).map((place) => ({ to: `/places/${place.id}`, icon: "places", title: place.name })) },
      ...(openingsFirst ? found.toReversed() : found),
    );
  }
  const shown = groups.filter(({ rows }) => rows.length > 0);
  const rows = shown.flatMap((group) => group.rows);
  const current = Math.min(at, rows.length - 1);

  const close = () => box.current?.close();
  const press = () => list.current?.querySelector<HTMLElement>("[aria-selected='true']")?.click();
  useEffect(() => {
    list.current?.querySelector("[aria-selected='true']")?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [current, text]);
  useEffect(() => { if (ready && openWhenReady.current) { openWhenReady.current = false; press(); } }, [ready]);

  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation(); // the page underneath has its own arrow keys
    if (isSearchKey(event)) { event.preventDefault(); close(); return; }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (rows.length > 0) setAt((current + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
    } else if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      // Someone who types a name and presses Enter at once means the answer that is still on its way.
      if (ready || text === "") press();
      else openWhenReady.current = true;
    }
  };

  let nth = -1;
  return (
    <dialog ref={box} className="search" aria-label="Search" onClose={onClose} onKeyDown={onKeyDown} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div className="search-field">
        <Icon name="search" />
        <input
          type="text" role="combobox" aria-label="Search opponents, openings and pages" placeholder="Search opponents, openings and pages" autoComplete="off" spellCheck={false} maxLength={60}
          aria-expanded="true" aria-controls={`${id}-list`} aria-activedescendant={current >= 0 ? `${id}-${current}` : undefined}
          value={typed} onChange={(event) => { setTyped(event.target.value); setAt(0); openWhenReady.current = false; }}
        />
        <button type="button" className="btn bare small" onClick={close}>Close</button>
      </div>
      <div ref={list} id={`${id}-list`} className="search-list" role="listbox" aria-label="Results">
        {shown.map((group) => (
          <div key={group.name} role="group" aria-label={group.name}>
            <span className="search-group quiet" aria-hidden="true">{group.name}</span>
            {group.rows.map((row) => {
              const index = ++nth;
              return (
                <Link key={row.to} to={row.to} id={`${id}-${index}`} role="option" aria-selected={index === current} tabIndex={-1} onClick={close} onPointerMove={() => setAt(index)}>
                  <Icon name={row.icon} />
                  <span className="search-name"><span className="search-title">{row.title}</span>{row.site && <span className="site">{row.site}</span>}</span>
                  {row.tally && <span className="search-tally"><span className="quiet">{plural(row.tally.games, "game")}</span><ResultBar wins={row.tally.wins} draws={row.tally.draws} losses={row.tally.losses} /></span>}
                </Link>
              );
            })}
          </div>
        ))}
        {error && <p className="search-empty" role="alert">{error.message}</p>}
        {rows.length === 0 && !error && <p className="search-empty" role="status">{ready ? <>Nothing matches “{text}”. Try part of a username or an opening's name.</> : "Searching"}</p>}
      </div>
    </dialog>
  );
}
