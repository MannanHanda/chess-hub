import { gameFilterSchema } from "@chess-hub/shared";
import { Router } from "express";
import { currentUser } from "../http/user.ts";
import type { StatsService } from "./service.ts";

export function statsRoutes({ stats }: { stats: StatsService }) {
  const router = Router();
  router.get("/", (request, response) => {
    response.json(stats.report(currentUser(request), gameFilterSchema.parse(request.query)));
  });
  return router;
}
