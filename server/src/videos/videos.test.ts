import { expect, test } from "vitest";
import { openDatabase } from "../db/connect.ts";
import { migrate } from "../db/migrate.ts";
import { pickedVideos } from "./picked.ts";
import { createVideoService } from "./service.ts";

const DAY = 86_400_000;
function setup(apiKey = "secret") {
  const db = openDatabase(":memory:");
  migrate(db);
  const asked: { url: string; headers: Headers }[] = [];
  const clock = { at: Date.UTC(2026, 11, 23) };
  const fakeFetch = (async (url: URL, init?: RequestInit) => {
    asked.push({ url: String(url), headers: new Headers(init?.headers) });
    return Response.json({ items: [{ id: { videoId: "abcdefghijk" }, snippet: { title: "It&#39;s a trap &amp; more", channelTitle: "Someone" } }, { id: { videoId: "bad" }, snippet: { title: "", channelTitle: "" } }] });
  }) as typeof fetch;
  return { db, asked, clock, videos: createVideoService({ db, apiKey, fetch: fakeFetch, now: () => clock.at }) };
}

test("there are thirty picked videos, all different", () => {
  expect(pickedVideos).toHaveLength(30);
  expect(new Set(pickedVideos.map((video) => video.youtubeId)).size).toBe(30);
});

test("our own list comes first and uses no searches", async () => {
  const { videos, asked } = setup();
  expect((await videos.find("Owen's Defence")).videos.map((video) => video.openingName)).toEqual(Array(3).fill("Owen Defense"));
  expect(asked).toHaveLength(0);
});

test("a search is saved, reused, and forgotten after 30 days", async () => {
  const { videos, asked, clock, db } = setup();
  expect((await videos.find("Rook endgames")).videos).toMatchObject([{ youtubeId: "abcdefghijk", title: "It's a trap & more", source: "search" }]);
  await videos.find("rook  Endgames");
  expect(asked).toHaveLength(1);
  expect(asked[0]!.url).not.toContain("secret");
  expect(asked[0]!.headers.get("X-Goog-Api-Key")).toBe("secret");
  clock.at += 31 * DAY;
  videos.forgetOld();
  expect(db.prepare("SELECT COUNT(*) FROM video_searches").pluck().get()).toBe(0);
});

test("without a key, or after a day's searches, it explains instead of failing", async () => {
  expect((await setup("").videos.find("rook endgames")).note).toMatch(/isn't switched on/);
  const { videos, asked } = setup();
  for (let index = 0; index < 91; index++) await videos.find(`theme number ${index}`);
  expect(asked).toHaveLength(90);
});
