import { existsSync, openAsBlob, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { z } from "zod";

const TOKEN = "http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https%3A%2F%2Fstorage.azure.com%2F";
const marker = (folder: string) => join(folder, "last-copied.txt");

/** The newest backup that reached Azure, or null. */
export const lastCopied = (folder: string): string | null => (existsSync(marker(folder)) ? readFileSync(marker(folder), "utf8") : null);

/**
 * Copies a backup to Azure Storage, so losing the server doesn't lose the data. There is no
 * password to steal: Azure tells its own server who it is, at an address only that server can reach.
 */
export async function copyToAzure(file: string, folder: string, container: string, fetchIt: typeof fetch = fetch): Promise<void> {
  const answer = await fetchIt(TOKEN, { headers: { Metadata: "true" }, signal: AbortSignal.timeout(10_000) });
  if (!answer.ok) throw new Error(`Azure didn't say who this server is (${answer.status})`);
  const { access_token: token } = z.object({ access_token: z.string() }).parse(await answer.json());
  const sent = await fetchIt(`${container}/${basename(file)}`, {
    method: "PUT", body: await openAsBlob(file), signal: AbortSignal.timeout(10 * 60_000),
    headers: { Authorization: `Bearer ${token}`, "x-ms-version": "2023-11-03", "x-ms-blob-type": "BlockBlob" },
  });
  if (!sent.ok) throw new Error(`Azure refused the backup (${sent.status} ${sent.headers.get("x-ms-error-code") ?? ""})`);
  writeFileSync(marker(folder), basename(file)); // only now, so a failed copy is tried again in an hour
}
