import { gameFilterSchema } from "@chess-hub/shared";
import { Router } from "express";
import { z } from "zod";
import type { Db } from "../db/connect.ts";
import { AppError } from "../http/errors.ts";
import { currentUser } from "../http/user.ts";
import type { GameRepository } from "./repository.ts";

const pageSchema = gameFilterSchema.extend({ cursor: z.string().regex(/^\d+_\d+$/).optional() });

export function gameRoutes({ db, games }: { db: Db; games: GameRepository }) {
  const router = Router();

  router.get("/", (request, response) => {
    const { cursor, ...filter } = pageSchema.parse(request.query);
    response.json(games.page(currentUser(db, request), filter, cursor));
  });

  router.get("/:id", (request, response) => {
    const id = z.coerce.number().int().safeParse(request.params.id);
    const game = id.success && games.find(currentUser(db, request), id.data);
    if (!game) throw new AppError(404, "We can't find that game");
    response.json(game);
  });

  return router;
}
