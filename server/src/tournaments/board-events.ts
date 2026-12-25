import { localDay, PLACES_TIME_ZONE, type BoardEvent, type BoardList } from "@chess-hub/shared";

/** When a person last read Chess Scotland's calendar. Change it whenever you change the list. */
const BOARD_EVENTS_READ = "2026-12-24";
const event = (name: string, from: string, to: string, pace: string, page: string, adultsOnly = false): BoardEvent =>
  ({ name, from, to, pace, adultsOnly, url: `https://www.chessscotland.com/calendar/${page}` });

/**
 * Over-the-board events anyone can enter alone, typed in by hand from https://www.chessscotland.com/calendar/.
 * The calendar has no feed, and we never scrape it. Junior-only events and team leagues are left out.
 * The calendar gives no venue or fee, so neither do we.
 */
const boardEvents: BoardEvent[] = [
  event("7th Hamilton Open", "2027-01-08", "2027-01-10", "Standard", "7th-hamilton-open"),
  event("Livingston Allegro", "2027-01-17", "2027-01-17", "Allegro", "livingston-allegro-january-2027"),
  event("Edinburgh Chess Club Allegro", "2027-01-30", "2027-01-30", "Allegro", "edinburgh-chess-club-allegro-2027"),
  event("Lothians Allegro", "2027-02-07", "2027-02-07", "Allegro", "lothians-allegro-2027"),
  event("Livingston Allegro", "2027-02-21", "2027-02-21", "Allegro", "livingston-allegro-february-2027"),
  event("Hamilton Allegro", "2027-03-06", "2027-03-06", "Allegro", "hamilton-allegro"),
  event("Livingston Allegro", "2027-03-14", "2027-03-14", "Allegro", "livingston-allegro-march-2027"),
  event("Glasgow Congress 2027", "2027-03-19", "2027-03-21", "Standard", "glasgow-congress-2027"),
  event("Polytechnic Chess960 Allegro", "2027-04-15", "2027-04-15", "Chess960", "polytechnic-chess960-allegro"),
  event("Aberdeen Congress 2027", "2027-04-16", "2027-04-18", "Standard", "aberdeen-congress-2027", true),
  event("Perth Congress 2027", "2027-04-30", "2027-05-03", "Standard, allegro and blitz", "sct-perth-congress-2027"),
];

/** The ones that haven't finished yet. */
export function eventsFrom(now: number): BoardList {
  const today = localDay(now, PLACES_TIME_ZONE);
  return { board: boardEvents.filter((one) => one.to >= today), boardRead: BOARD_EVENTS_READ };
}
