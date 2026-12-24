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
  /** Sign-in. Without these the app only runs on your own computer, for one person. */
  GOOGLE_CLIENT_ID: z.string().trim().default(""),
  GOOGLE_CLIENT_SECRET: z.string().trim().default(""),
  AUTH_SECRET: z.string().trim().default(""),
  /** Who may edit places and see the usage page. Falls back to the contact email. */
  OWNER_EMAIL: z.union([z.literal(""), z.email()]).default(""),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  /** Where daily backups go. Empty means no automatic backups. */
  BACKUP_FOLDER: z.string().trim().default(""),
  /** An Azure Storage container for a second copy. Azure only, because we send it a sign-in token. */
  BACKUP_CONTAINER_URL: z.union([z.literal(""), z.string().trim().regex(/^https:\/\/[a-z0-9]{3,24}\.blob\.core\.windows\.net\/[a-z0-9-]{3,63}$/, "Use the form https://NAME.blob.core.windows.net/backups")]).default(""),
  NODE_ENV: z.string().default("development"),
  CHAT_MODEL: z.string().default("claude-haiku-5-5"),
  CHAT_QUESTIONS_PER_DAY: z.coerce.number().int().min(0).default(50),
});

export type Config = ReturnType<typeof readConfig>;

/** Reads the settings once, at start-up, so a mistake shows immediately. */
export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const values = envSchema.parse(env);
  const onThisComputer = ["localhost", "127.0.0.1"].includes(new URL(values.APP_ORIGIN).hostname);
  const signInReady = values.GOOGLE_CLIENT_ID !== "" && values.GOOGLE_CLIENT_SECRET !== "";
  // Without sign-in every visitor would share one account, so refuse to start with a public address.
  if (!signInReady && !onThisComputer) throw new Error("APP_ORIGIN is a public address, so sign-in is required. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.");
  if (signInReady && values.AUTH_SECRET.length < 32) throw new Error("Set AUTH_SECRET in .env to at least 32 random characters. .env.example says how.");
  if (!onThisComputer && !values.APP_ORIGIN.startsWith("https:")) throw new Error("A public APP_ORIGIN must start with https://");
  return {
    port: values.PORT, contactEmail: values.CONTACT_EMAIL, appOrigin: values.APP_ORIGIN, youtubeKey: values.YOUTUBE_API_KEY,
    signIn: signInReady ? { googleId: values.GOOGLE_CLIENT_ID, googleSecret: values.GOOGLE_CLIENT_SECRET, secret: values.AUTH_SECRET } : null,
    ownerEmail: values.OWNER_EMAIL || values.CONTACT_EMAIL, trustProxy: values.TRUST_PROXY, backupFolder: values.BACKUP_FOLDER || null,
    backupContainer: values.BACKUP_CONTAINER_URL || null, sendPages: values.NODE_ENV === "production",
    chat: { apiKey: values.ANTHROPIC_API_KEY, model: values.CHAT_MODEL, dailyLimit: values.CHAT_QUESTIONS_PER_DAY },
  };
}
