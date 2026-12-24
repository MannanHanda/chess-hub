import type { PlaceInput, PlaceSession } from "@chess-hub/shared";

const night = (weekday: number, start: string, end: string | null, extra: Partial<PlaceSession> = {}): PlaceSession => ({ weekday, start, end, cost: "", level: "", termTimeOnly: false, ...extra });
const library = { kind: "library", website: "https://www.glasgowlife.org.uk/event/1/kids-chess-clubs", suits: "Children aged 5 to 16, with their family", beginners: true, style: "casual", source: "Glasgow Life website, read 24 December 2026" } as const;
const shutUntil11Jan = (from: string, reason: string) => [{ from, to: "2027-01-10", reason }];

/**
 * Places to confirm, read from each one's own website on 24 December 2026 unless "source"
 * says otherwise. They go in as drafts that only the owner sees. "notes" says what to ask.
 */
export const starters: (Pick<PlaceInput, "name" | "kind" | "lat" | "lng" | "address" | "source" | "sessions"> & Partial<PlaceInput>)[] = [
  {
    name: "Queens Park Chess Club", kind: "club", lat: 55.8365, lng: -4.2713, address: "Tabacs, 17-21 Nithsdale Road, Glasgow G41 2AL",
    website: "https://queensparkchessclub.com/", suits: "Adults of all levels. Over 18s only at this venue", beginners: true, style: "both",
    notes: "It helps to know the rules first. Some games are in the basement, which has stairs. To ask: when is the first night back in January?",
    source: "The club's website, read 24 December 2026. Directory sites still name older venues",
    sessions: [night(2, "18:30", "21:30", { cost: "Free for visitors playing casually" })], closures: [{ from: "2026-12-29", to: "2026-12-29", reason: "Winter break" }],
  },
  {
    name: "Sunday Chess Group", kind: "social", lat: 55.8313, lng: -4.2789, address: "Corona Bar, 1039 Pollokshaws Road, Glasgow G41 3YF",
    website: "https://queensparkchessclub.com/sunday-group/", suits: "Anyone. Children with an adult until 9pm", beginners: true, boards: true, style: "casual",
    notes: "Join any time from 6pm, at the back of the bar. To ask: is it on over the holidays?",
    source: "Queens Park Chess Club's website, read 24 December 2026", sessions: [night(7, "18:00", null, { cost: "Free" })],
  },
  {
    name: "Cathcart Chess Club", kind: "club", lat: 55.8063, lng: -4.304, address: "Park Church halls, Ravenscliffe Drive, Giffnock G46 7QS",
    website: "https://cathcartchessclub.org.uk/home/", suits: "Players of all strengths. There is a junior section too", style: "both",
    notes: "Use the front door on Ravenscliffe Drive, or the car park entrance for step-free access. To ask: visitor cost, and can complete beginners come?",
    source: "The club's website, read 24 December 2026", sessions: [night(1, "19:15", null)], closures: shutUntil11Jan("2026-12-24", "Festive break"),
  },
  {
    name: "Stepps Chess Club", kind: "club", lat: 55.894, lng: -4.1401, address: "Stepps Cultural Centre, 10 Blenheim Avenue, Stepps G33 6FH",
    website: "http://steppschess.com/", suits: "Mainly adults. High school pupils may enjoy it too", style: "both",
    notes: "Most Thursdays from October to May. To ask: which Thursdays are off at Christmas, and what does it cost?",
    source: "The club's website, read 24 December 2026", sessions: [night(4, "19:00", "22:00")], closures: [{ from: "2027-03-18", to: "2027-03-18", reason: "Closed that night" }, { from: "2027-06-01", to: "2027-09-30", reason: "Summer break" }],
  },
  {
    name: "Bearsden Chess Club", kind: "club", lat: 55.9443, lng: -4.3135, address: "Cairns Church Hall, 11 Buchanan Street, Milngavie G62 8AW",
    website: "http://bearsdenchessclub.weebly.com/", suits: "Novices to experts. New members can try a few weeks first", beginners: true, style: "both",
    notes: "Runs from mid-September to late April. To ask: Christmas dates, the last night in April, and the visitor cost.",
    source: "The club's website, read 24 December 2026", sessions: [night(2, "18:30", "19:30", { level: "Juniors aged 9 and over" }), night(2, "19:30", "22:00", { level: "Seniors" })],
  },
  {
    name: "Glasgow Polytechnic Chess Club", kind: "club", lat: 55.873, lng: -4.2868, address: "Kelvin West Parish Church (Wellington Church), 77 Southpark Avenue, Glasgow G12 8LE",
    website: "https://glasgowpolychess.club/", suits: "League and club players", style: "competitive",
    notes: "Games normally start at 7:30pm. It takes a break for Christmas and New Year. To ask: the date it opens again, visitor cost, and are beginners welcome?",
    source: "The club's website, read 24 December 2026", sessions: [night(4, "19:15", "22:15")],
  },
  {
    name: "Glasgow Montrose Chess Club", kind: "club", lat: 55.8733, lng: -4.2711, address: "The Minerva Club, 59 Burnbank Terrace, Glasgow G20 6UQ",
    suits: "League and club players", style: "competitive", notes: "To ask: everything. This comes from a league contact list, not the club.",
    source: "Dumbarton and District Chess Association contact list for 2026-27", sessions: [night(4, "19:30", null)],
  },
  {
    name: "University of Glasgow Chess Society", kind: "university", lat: 55.8725, lng: -4.285, address: "Beer Bar, Glasgow University Union, 32 University Avenue, Glasgow G12 8LX",
    website: "https://www.glasgowunisrc.org/organisation/6427/", suits: "Students of all levels, including people who have never played", beginners: true, style: "both",
    notes: "To ask: are non-students welcome, and is the first social on 12 January?",
    source: "Students' Representative Council page, read 24 December 2026. The break is the university's own dates", sessions: [night(2, "19:00", null, { termTimeOnly: true })],
    closures: shutUntil11Jan("2026-12-19", "Between terms"),
  },
  {
    name: "Strathclyde Chess Society", kind: "university", lat: 55.8583, lng: -4.244, address: "Bar Home, 80 Albion Street, Glasgow G1 1NY",
    website: "https://www.strathunion.com/groups/find-a-society/society/knight_breaker/", suits: "Any level, including people who have never played", beginners: true, style: "both",
    notes: "No membership needed for socials. To ask: is it back on 11 January or 18 January, when teaching starts?",
    source: "Strath Union page, read 24 December 2026. The break is the university's own dates", sessions: [night(1, "17:00", null, { termTimeOnly: true })],
    closures: shutUntil11Jan("2026-12-19", "Between terms"),
  },
  {
    ...library, name: "Maryhill Library chess club", lat: 55.8912, lng: -4.2907, address: "Maryhill Library, 1508 Maryhill Road, Glasgow G20 9AD",
    sessions: [night(3, "15:30", "16:30", { cost: "Free", level: "Ages 5 to 16" })], notes: "To ask: is it on during school holidays?",
  },
  {
    ...library, name: "Pollokshields Library chess club", lat: 55.841, lng: -4.2736, address: "Pollokshields Library, 30 Leslie Street, Glasgow",
    sessions: [night(2, "16:30", "17:30", { cost: "Free", level: "Ages 5 to 16" })], notes: "To ask: is it on during school holidays? Check the pin and postcode.",
  },
  {
    ...library, name: "Pollokshaws Library chess club", lat: 55.8251, lng: -4.2954, address: "Pollokshaws Library, 60 Shawbridge Street, Glasgow G43 1RW",
    sessions: [night(4, "18:00", "19:30", { cost: "Free", level: "Ages 5 to 16" })], notes: "To ask: is it on during school holidays?",
  },
  {
    name: "u3a Glasgow West End chess group", kind: "other", lat: 55.8855, lng: -4.2863, address: "Mackintosh Halls, Shakespeare Street, Glasgow",
    website: "https://glasgowwestend.u3asite.uk/u3a_groups/chess/", suits: "People no longer in full-time work, from newcomers to experienced", beginners: true, style: "casual",
    notes: "Every second Monday afternoon, so it has no weekly night here. To ask: the exact dates and time, and do you need to join u3a?",
    source: "The group's page, read 24 December 2026", sessions: [],
  },
];
