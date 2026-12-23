import type { Video } from "@chess-hub/shared";
import { matchOpening, videoSchema } from "@chess-hub/shared";
import { z } from "zod";
import type { Db } from "../db/connect.ts";
import { pickedVideos } from "./picked.ts";

const MONTH_MS = 30 * 86_400_000;
/** YouTube allows 100 searches a day. Stop a little early. */
const SEARCHES_PER_DAY = 90;

const answerSchema = z.object({
  items: z.array(z.object({ id: z.object({ videoId: z.string() }), snippet: z.object({ title: z.string(), channelTitle: z.string() }) })),
});

/** YouTube sends titles with HTML codes in them, such as &#39; for an apostrophe. */
const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plainText = (text: string) => text.replace(/&(?:#(\d+)|(\w+));/g, (code, number?: string, name?: string) => (number ? String.fromCodePoint(Number(number)) : (named[name!] ?? code)));

interface Options { db: Db; apiKey: string; fetch?: typeof fetch; now?: () => number }

/** Our own list first. YouTube search only when that has nothing, and each answer is kept. */
export function createVideoService({ db, apiKey, fetch: doFetch = fetch, now = Date.now }: Options) {
  const saved = db.prepare("SELECT results FROM video_searches WHERE query = ? AND fetched_at > ?").pluck();
  const forget = db.prepare("DELETE FROM video_searches WHERE fetched_at <= ?");
  const recent = db.prepare("SELECT COUNT(*) FROM video_searches WHERE fetched_at > ?").pluck();
  const save = db.prepare("INSERT OR REPLACE INTO video_searches (query, results, fetched_at) VALUES (?, ?, ?)");
  const topics = [...new Set(pickedVideos.map((video) => video.openingName!))];

  /** YouTube's rule: nothing we got from a search is kept past 30 days. */
  const forgetOld = () => void forget.run(now() - MONTH_MS);

  return {
    forgetOld,
    async find(topic: string): Promise<{ videos: Video[]; note?: string }> {
      const match = matchOpening(topic, topics);
      if (match) return { videos: pickedVideos.filter((video) => video.openingName === match).slice(0, 3) };

      const query = topic.toLowerCase().replace(/\s+/g, " ").trim();
      forgetOld();
      const before = saved.get(query, now() - MONTH_MS) as string | undefined;
      if (before) return { videos: z.array(videoSchema).parse(JSON.parse(before)) };
      if (!apiKey) return { videos: [], note: "Our own list has no video on this, and YouTube search isn't switched on." };
      if ((recent.get(now() - 86_400_000) as number) >= SEARCHES_PER_DAY) return { videos: [], note: "We've used today's YouTube searches. Try again tomorrow." };

      const address = new URL("https://www.googleapis.com/youtube/v3/search");
      address.search = new URLSearchParams({
        part: "snippet", type: "video", maxResults: "3", videoEmbeddable: "true", safeSearch: "strict", relevanceLanguage: "en", q: `chess ${query} lesson`,
      }).toString();
      try {
        // The key goes in a header, so it can't end up in a log of addresses.
        const response = await doFetch(address, { headers: { "X-Goog-Api-Key": apiKey }, signal: AbortSignal.timeout(10_000) });
        if (!response.ok) {
          console.error(`YouTube search answered ${response.status}`);
          return { videos: [], note: "YouTube search isn't working right now." };
        }
        const videos = answerSchema.parse(await response.json()).items.flatMap(({ id, snippet }) => {
          const video = videoSchema.safeParse({ youtubeId: id.videoId, title: plainText(snippet.title), channel: plainText(snippet.channelTitle), openingName: null, source: "search" });
          return video.success ? [video.data] : [];
        });
        save.run(query, JSON.stringify(videos), now());
        return videos.length > 0 ? { videos } : { videos, note: "YouTube had nothing on this." };
      } catch (error) {
        console.error("YouTube search failed:", error instanceof Error ? error.name : "unknown");
        return { videos: [], note: "YouTube search isn't working right now." };
      }
    },
  };
}
export type VideoService = ReturnType<typeof createVideoService>;
