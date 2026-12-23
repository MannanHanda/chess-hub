import { gameFilterSchema } from "@chess-hub/shared";
import { Router } from "express";
import type { Db } from "../db/connect.ts";
import { currentUser } from "../http/user.ts";
import type { StatsService } from "./service.ts";

export function statsRoutes({ db, stats }: { db: Db; stats: StatsService }) {
  const router = Router();
  router.get("/", (request, response) => {
    response.json(stats.report(currentUser(db, request), gameFilterSchema.parse(request.query)));
  });
  return router;
}
