const paths = {
  home: "M3.5 10.5 12 3.5l8.5 7M5.5 9v11h13V9M10 20v-6h4v6",
  games: "M4 4h16v16H4zM12 4v16M4 12h16",
  stats: "M4 20V11M10 20V4M16 20v-7M21 20H3",
  openings: "M4 12h5M9 12c5 0 4-6 11-6M9 12c5 0 4 6 11 6M17 3l3 3-3 3M17 15l3 3-3 3",
  ask: "M4 5h16v11H10l-4.5 4v-4H4zM8.5 10.5h7",
  person: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6",
  places: "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  play: "M8 5l11 7-11 7z",
  pin: "M9 4h6l-1 6 3.5 3.5h-11L10 10zM12 13.5V21",
  sync: "M20 11a8 8 0 0 0-14.3-4L3.5 9.2M3.5 4v5.2h5.2M4 13a8 8 0 0 0 14.3 4l2.2-2.2M20.5 20v-5.2h-5.2",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z",
  start: "M18 5l-8 7 8 7M6 5v14",
  back: "M15 5l-8 7 8 7",
  next: "M9 5l8 7-8 7",
  end: "M6 5l8 7-8 7M18 5v14",
  flip: "M8 4v16M8 20l-3.5-3.5M8 20l3.5-3.5M16 20V4M16 4l-3.5 3.5M16 4l3.5 3.5",
  arrow: "M5 12h14M13 6l6 6-6 6",
  out: "M9 5H5v14h14v-4M13 4h7v7M20 4l-9 9",
  filter: "M4 7h16M7 12h10M10 17h4",
  close: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.9-5.2 2.9 1-5.9-4.3-4.1 5.9-.8z",
  search: "M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4.5 4.5",
  again: "M4.5 4.5v5.5H10M4.9 10a8 8 0 1 1-.7 4.5",
  check: "M5 12.5l4.5 4.5L19 7",
} as const;
export type IconName = keyof typeof paths;

/** Decoration only: always put words, or an aria-label, beside it. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
