import { choicesQuerySchema, positionQuerySchema } from "@chess-hub/shared";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { AppError } from "../http/errors.ts";
import { currentUser } from "../http/user.ts";
import type { PositionRepository } from "./repository.ts";

export function positionRoutes({ positions, turns }: { positions: PositionRepository; turns: RequestHandler }) {
  const router = Router();
  router.get("/", (request, response) => {
    const { line, ...filter } = positionQuerySchema.parse(request.query);
    response.json(positions.report(currentUser(request), line, filter));
  });
  // This one reads every position the player has, so it waits in line with the other heavy pages.
  router.get("/choices", turns, (request, response) => {
    response.json(positions.choices(currentUser(request), choicesQuerySchema.parse(request.query)));
  });
  router.get("/game/:id", (request, response) => {
    const id = z.coerce.number().int().safeParse(request.params.id);
    if (!id.success) throw new AppError(404, "We can't find that game");
    response.json(positions.memory(currentUser(request), id.data));
  });
  return router;
}
