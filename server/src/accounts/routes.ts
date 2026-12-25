import { linkAccountSchema, type Source } from "@chess-hub/shared";
import { Router, type Request } from "express";
import { z } from "zod";
import { AppError } from "../http/errors.ts";
import { currentUser } from "../http/user.ts";
import type { GameSource } from "../sources/types.ts";
import type { JobQueue } from "../sync/jobs.ts";
import type { SyncRunner } from "../sync/runner.ts";
import type { RemoveAccount } from "./removal.ts";
import type { AccountRepository } from "./repository.ts";

interface Parts { accounts: AccountRepository; removeAccount: RemoveAccount; jobs: JobQueue; runner: SyncRunner; sources: Record<Source, GameSource> }

export function accountRoutes({ accounts, removeAccount, jobs, runner, sources }: Parts) {
  const router = Router();

  function ownAccount(request: Request) {
    const account = accounts.find(z.coerce.number().int().parse(request.params.id));
    if (!account || account.userId !== currentUser(request).id) throw new AppError(404, "No such account");
    return account;
  }

  router.get("/", (request, response) => {
    response.json(accounts.list(currentUser(request).id));
  });

  router.post("/", async (request, response) => {
    const { source, username } = linkAccountSchema.parse(request.body);
    const site = sources[source];
    const found = await site.findPlayer(username);
    if (!found) throw new AppError(404, `We can't find that ${site.name} player`);
    const account = accounts.link(currentUser(request).id, source, found);
    jobs.add(account.id, source);
    runner.wake();
    // 202 means "accepted": the import carries on after this answer.
    response.status(202).json({ id: account.id });
  });

  router.post("/:id/sync", (request, response) => {
    const { full } = z.object({ full: z.boolean().default(false) }).parse(request.body ?? {});
    const account = ownAccount(request);
    jobs.add(account.id, account.source, full);
    runner.wake();
    response.status(202).json({ id: account.id });
  });

  router.delete("/:id", async (request, response) => {
    await removeAccount(ownAccount(request).id);
    response.status(204).end();
  });

  return router;
}
