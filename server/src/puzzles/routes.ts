import { checkedGameSchema, tryResultSchema } from "@chess-hub/shared/puzzles";
import { Router } from "express";
import { z } from "zod";
import { currentUser } from "../http/user.ts";
import type { PuzzleRepository } from "./repository.ts";

const GAMES_AT_ONCE = 60;
const listSchema = z.object({ limit: z.coerce.number().int().min(1).max(20).default(20) });
const idSchema = z.coerce.number().int();

/** The browser finds the puzzles. These keep them, and decide when each comes back. */
export function puzzleRoutes({ puzzles }: { puzzles: PuzzleRepository }) {
  const router = Router();
  router.get("/", (request, response) => void response.json(puzzles.ready(currentUser(request), listSchema.parse(request.query).limit)));
  router.get("/games", (request, response) => void response.json({ ids: puzzles.unchecked(currentUser(request), GAMES_AT_ONCE) }));
  router.post("/checked", (request, response) => {
    const { gameId, finds } = checkedGameSchema.parse(request.body);
    puzzles.saveChecked(currentUser(request), gameId, finds);
    response.status(204).end();
  });
  router.post("/:id/tries", (request, response) => void response.json(puzzles.record(currentUser(request), idSchema.parse(request.params.id), tryResultSchema.parse(request.body))));
  return router;
}
