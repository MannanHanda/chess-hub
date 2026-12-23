import { newDashboardSchema, recipeSchema, type Dashboard, type Piece } from "@chess-hub/shared";
import { Router } from "express";
import { z } from "zod";
import { makePiece } from "../chat/service.ts";
import { runDataTool, type ToolContext } from "../chat/tools.ts";
import type { Db } from "../db/connect.ts";
import { AppError } from "../http/errors.ts";
import { currentUser, type User } from "../http/user.ts";

/** Kept pages of pieces. We store how to make each piece and make it afresh, so no AI is needed to open one. */
export function dashboardRoutes({ db, tools }: { db: Db; tools: ToolContext }) {
  const router = Router();
  const list = db.prepare("SELECT id, title, json_array_length(pieces_json) AS pieces, created_at AS createdAt FROM dashboards WHERE user_id = ? ORDER BY created_at DESC, id DESC");
  const find = db.prepare("SELECT id, title, pieces_json AS recipes FROM dashboards WHERE id = ? AND user_id = ?");
  const insert = db.prepare("INSERT INTO dashboards (user_id, title, pieces_json, created_at) VALUES (?, ?, ?, ?)");
  const remove = db.prepare("DELETE FROM dashboards WHERE id = ? AND user_id = ?");

  const make = async (user: User, recipes: z.infer<typeof recipeSchema>[]) => {
    const pieces: Piece[] = [];
    for (const recipe of recipes) {
      // A piece can stop working, for example if its account was unlinked. The rest still show.
      const result = await runDataTool(tools, user, recipe.tool, recipe.input).catch(() => null);
      const piece = result && makePiece(result, recipe);
      if (piece) pieces.push(piece);
    }
    return pieces;
  };
  const idFrom = (text: string) => {
    const id = z.coerce.number().int().safeParse(text);
    if (!id.success) throw new AppError(404, "We can't find that dashboard");
    return id.data;
  };

  router.get("/", (request, response) => void response.json(list.all(currentUser(db, request).id)));

  router.post("/", async (request, response) => {
    const { title, recipes } = newDashboardSchema.parse(request.body);
    const user = currentUser(db, request);
    if ((await make(user, recipes)).length !== recipes.length) throw new AppError(400, "One of those pieces can't be saved");
    const { lastInsertRowid } = insert.run(user.id, title, JSON.stringify(recipes), tools.now());
    response.status(201).json({ id: Number(lastInsertRowid) });
  });

  router.get("/:id", async (request, response) => {
    const user = currentUser(db, request);
    const row = find.get(idFrom(request.params.id), user.id) as { id: number; title: string; recipes: string } | undefined;
    if (!row) throw new AppError(404, "We can't find that dashboard");
    const recipes = z.array(recipeSchema).parse(JSON.parse(row.recipes));
    const pieces = await make(user, recipes);
    const dashboard: Dashboard = { id: row.id, title: row.title, pieces, missing: recipes.length - pieces.length };
    response.json(dashboard);
  });

  router.delete("/:id", (request, response) => {
    if (remove.run(idFrom(request.params.id), currentUser(db, request).id).changes === 0) throw new AppError(404, "We can't find that dashboard");
    response.status(204).end();
  });

  return router;
}
