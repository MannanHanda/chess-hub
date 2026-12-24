import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().default(3001),
  /** Empty until set. The sources refuse to call out without it. */
  CONTACT_EMAIL: z.union([z.literal(""), z.email()]).default(""),
  /** Where the browser opens the app. Needed to come back from "Log in with Lichess". */
  APP_ORIGIN: z.url().default("http://localhost:5173"),
  /** Both empty until set. Without them the chat and YouTube search are off, and the rest works. */
  ANTHROPIC_API_KEY: z.string().trim().default(""),
  YOUTUBE_API_KEY: z.string().trim().default(""),
  CHAT_MODEL: z.string().default("claude-haiku-5-5"),
  CHAT_QUESTIONS_PER_DAY: z.coerce.number().int().min(0).default(50),
});

export type Config = ReturnType<typeof readConfig>;

/** Reads the settings once, at start-up, so a mistake shows immediately. */
export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const values = envSchema.parse(env);
  // Once the app has a real web address, editing switches itself off until there is sign-in.
  const onThisComputer = ["localhost", "127.0.0.1"].includes(new URL(values.APP_ORIGIN).hostname);
  return {
    port: values.PORT, contactEmail: values.CONTACT_EMAIL, appOrigin: values.APP_ORIGIN, youtubeKey: values.YOUTUBE_API_KEY,
    canEditPlaces: onThisComputer,
    chat: { apiKey: values.ANTHROPIC_API_KEY, model: values.CHAT_MODEL, dailyLimit: values.CHAT_QUESTIONS_PER_DAY },
  };
}
