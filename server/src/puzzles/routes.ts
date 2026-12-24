import { Router } from "express";
import type { GameRepository } from "../games/repository.ts";
import { currentUser } from "../http/user.ts";

/** Enough for a long sitting. The browser stops well before the end of it. */
const GAMES_AT_ONCE = 60;

export function puzzleRoutes({ games }: { games: GameRepository }) {
  const router = Router();
  router.get("/games", (request, response) => void response.json({ ids: games.forPuzzles(currentUser(request), GAMES_AT_ONCE) }));
  return router;
}
