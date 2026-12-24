import { matchesPlace, placeClock, type Place, type PlaceInput } from "@chess-hub/shared";
import { afterEach, expect, test } from "vitest";
import { runDataTool, type ToolContext } from "../chat/tools.ts";
import { readConfig } from "../config.ts";
import { fakeSignIn, startTestServer } from "../testing/test-server.ts";
import { addStarters } from "./add-starters.ts";
import { createPlaceRepository } from "./repository.ts";

let server: Awaited<ReturnType<typeof startTestServer>>;
afterEach(() => server.stop());

const input = (changes: Partial<PlaceInput> = {}): PlaceInput => ({
  name: "Test Club", kind: "club", lat: 55.86, lng: -4.25, address: "1 Test Street", website: "https://example.com/", suits: "", notes: "",
  beginners: true, boards: null, style: "casual", status: "live", source: "Asked them", confirmed: true, closures: [],
  sessions: [{ weekday: 1, start: "19:15", end: null, cost: "Free", level: "", termTimeOnly: false }], ...changes,
});
const at = (day: string, time = "12:00") => () => Date.parse(`${day}T${time}:00Z`);

test("a place is saved, changed and shown with the day it was confirmed", async () => {
  server = await startTestServer();
  const { body } = await server.call("/api/places", "POST", input());
  await server.call(`/api/places/${body.id}`, "PUT", input({ name: "New Name", confirmed: false, closures: [{ from: "2026-12-24", to: "2027-01-10", reason: "Festive" }] }));
  const { places } = (await server.call("/api/places")).body;
  expect(places).toHaveLength(1);
  expect(places[0]).toMatchObject({ name: "New Name", lastChecked: "2026-12-23", beginners: true, boards: null, sessions: [{ start: "19:15", end: null }], closures: [{ to: "2027-01-10" }] });
  expect((await server.call("/api/places/99", "PUT", input())).status).toBe(404);
});

test("nothing goes live until someone has confirmed it", async () => {
  server = await startTestServer();
  expect((await server.call("/api/places", "POST", input({ confirmed: false }))).status).toBe(400);
  expect((await server.call("/api/places", "POST", input({ confirmed: false, status: "draft" }))).status).toBe(201);
  expect((await server.call("/api/places", "POST", input({ notes: "Nice cafe. To ask: the cost?" }))).status).toBe(400);
});

test("visitors never receive drafts and can't change anything", async () => {
  server = await startTestServer({ signIn: fakeSignIn, ownerEmail: "ann@example.com" });
  addStarters(server.db, at("2026-12-24"));
  createPlaceRepository(server.db, at("2026-12-24")).save(input());
  const { body } = await server.call("/api/places");
  expect(body.canEdit).toBe(false);
  expect(body.places.map((place: Place) => place.name)).toEqual(["Test Club"]);
  expect((await server.call("/api/places", "GET", undefined, "person=ann")).body.canEdit).toBe(true);
  // Someone who typed in the owner's email without proving it is not the owner.
  expect((await server.call("/api/places", "GET", undefined, "person=ann;unchecked=1")).body.canEdit).toBe(false);
  for (const [path, method] of [["/api/places", "POST"], ["/api/places/1", "PUT"], ["/api/places/reports", "GET"], ["/api/places/reports/1/done", "PUT"]] as const) {
    expect((await server.call(path, method, method === "GET" ? undefined : input(), "person=bob")).status).toBe(404);
    expect((await server.call(path, method, method === "GET" ? undefined : input())).status).toBe(401);
  }
});

test("the server won't start on a public address without sign-in", () => {
  const google = { GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b", AUTH_SECRET: "x".repeat(32) };
  expect(readConfig({}).signIn).toBeNull();
  expect(() => readConfig({ APP_ORIGIN: "https://chess.example" })).toThrow("sign-in");
  expect(() => readConfig({ APP_ORIGIN: "https://localhost.example" })).toThrow("sign-in");
  expect(() => readConfig({ APP_ORIGIN: "http://chess.example", ...google })).toThrow("https");
  expect(() => readConfig({ ...google, AUTH_SECRET: "short" })).toThrow("AUTH_SECRET");
  expect(readConfig({ APP_ORIGIN: "https://chess.example", ...google }).signIn).not.toBeNull();
});

test("suggestions wait for the owner, and a draft can't be reported", async () => {
  server = await startTestServer();
  const live = createPlaceRepository(server.db, at("2026-12-24")).save(input());
  const draft = createPlaceRepository(server.db, at("2026-12-24")).save(input({ status: "draft" }));
  expect((await server.call("/api/places/reports", "POST", { placeId: null, message: "The cafe on my street has boards" })).status).toBe(201);
  expect((await server.call("/api/places/reports", "POST", { placeId: live, message: "It moved to Tuesdays" })).status).toBe(201);
  expect((await server.call("/api/places/reports", "POST", { placeId: draft, message: "It moved to Tuesdays" })).status).toBe(404);
  expect((await server.call("/api/places/reports", "POST", { placeId: null, message: "" })).status).toBe(400);
  const { body } = await server.call("/api/places/reports");
  expect(body.map((report: { placeName: string | null }) => report.placeName)).toEqual(["Test Club", null]);
  await server.call(`/api/places/reports/${body[0].id}/done`, "PUT", {});
  expect((await server.call("/api/places/reports")).body).toHaveLength(1);
});

test("the starters are drafts, are only added once, and know who is closed", async () => {
  server = await startTestServer();
  expect(addStarters(server.db, at("2026-12-24")).length).toBeGreaterThanOrEqual(10);
  expect(addStarters(server.db, at("2026-12-24"))).toEqual([]);
  const places = createPlaceRepository(server.db, at("2026-12-24")).all();
  expect(places.every((place) => place.status === "draft" && place.lastChecked === null)).toBe(true);
  const on = (day: string) => places.filter((place) => matchesPlace(place, { when: "tonight" }, placeClock(at(day)()))).map((place) => place.name);
  expect(on("2026-12-28")).toEqual([]); // Cathcart and Strathclyde are both away
  expect(on("2027-01-11")).toEqual(["Cathcart Chess Club", "Strathclyde Chess Society"]);
  expect(on("2027-01-03")).toEqual(["Sunday Chess Group"]);
});

test("the chat's tool answers for tonight on three different days, from live places only", async () => {
  server = await startTestServer();
  const save = createPlaceRepository(server.db, at("2026-12-24")).save;
  save(input({ name: "Monday Club", closures: [{ from: "2026-12-24", to: "2027-01-10", reason: "" }] }));
  save(input({ name: "Sunday Bar", sessions: [{ weekday: 7, start: "18:00", end: null, cost: "Free", level: "", termTimeOnly: false }] }));
  save(input({ name: "Secret Draft", status: "draft" }));
  const ask = async (day: string, when = "tonight") => {
    const context = { places: createPlaceRepository(server.db, at(day)), now: at(day) } as unknown as ToolContext;
    const result = await runDataTool(context, {} as never, "find_places", { when, beginner_friendly: false, style: "any", boards_provided: false });
    return { ai: result.forAi as { places?: { place: string }[]; next_ones?: { place: string }[] }, map: result.pieces.map?.data.places.map((place) => place.name) };
  };
  const sunday = await ask("2027-01-03");
  expect(sunday.ai.places).toMatchObject([{ place: "Sunday Bar", usually_on: [{ weekday: "Sunday", date: "2027-01-03", starts: "6pm", cost: "Free" }] }]);
  expect((await ask("2027-01-11")).map).toEqual(["Monday Club"]);
  const closed = await ask("2026-12-28");
  expect(closed.ai).toMatchObject({ places_found: 0, next_ones: [{ place: "Sunday Bar" }, { place: "Monday Club", closed_now_opens_again: "2027-01-11" }] });
  expect((await ask("2026-12-24", "sunday")).map).toEqual(["Sunday Bar"]);
});

test("the chat is told when a night falls on a holiday", async () => {
  server = await startTestServer();
  const places = createPlaceRepository(server.db, at("2026-12-21"));
  places.save(input()); // Mondays
  const ask = async (day: string) => JSON.stringify((await runDataTool({ places, now: at(day) } as unknown as ToolContext, { id: 1, timezone: "Europe/London" } as never, "find_places", { when: "tonight", beginner_friendly: false, style: "any", boards_provided: false })).forAi);
  expect(await ask("2026-12-28")).toContain('"holiday_so_may_be_off":"Christmas and New Year"');
  expect(await ask("2027-01-11")).not.toContain('holiday_so_may_be_off":');
});

test("anyone can get a live night for their calendar, but not a draft", async () => {
  server = await startTestServer({ signIn: fakeSignIn, ownerEmail: "ann@example.com" });
  const places = createPlaceRepository(server.db, at("2026-12-24"));
  const live = places.save(input());
  const draft = places.save(input({ status: "draft", confirmed: false }));
  const night = "calendar.ics?weekday=1&start=19:15";
  const answer = await server.call(`/api/places/${live}/${night}&repeat=weekly`);
  expect(answer.status).toBe(200);
  expect(answer.headers.get("content-type")).toContain("text/calendar");
  expect((await server.call(`/api/places/${draft}/${night}`)).status).toBe(404);
  expect((await server.call(`/api/places/${draft}/${night}`, "GET", undefined, "person=ann")).status).toBe(200);
  expect((await server.call(`/api/places/${live}/calendar.ics?weekday=2&start=19:15`)).status).toBe(404);
  expect((await server.call(`/api/places/${live}/calendar.ics`)).status).toBe(400);
});
