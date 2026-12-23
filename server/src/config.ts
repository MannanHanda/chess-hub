import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().default(3001),
  /** Empty until set. The sources refuse to call out without it. */
  CONTACT_EMAIL: z.union([z.literal(""), z.email()]).default(""),
  /** Where the browser opens the app. Needed to come back from "Log in with Lichess". */
  APP_ORIGIN: z.url().default("http://localhost:5173"),
});

export type Config = ReturnType<typeof readConfig>;

/** Reads the settings once, at start-up, so a mistake shows immediately. */
export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const values = envSchema.parse(env);
  return { port: values.PORT, contactEmail: values.CONTACT_EMAIL, appOrigin: values.APP_ORIGIN };
}
