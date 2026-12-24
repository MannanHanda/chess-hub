import { newReportSchema, placeInputSchema } from "@chess-hub/shared";
import { Router } from "express";
import { z } from "zod";
import { AppError } from "../http/errors.ts";
import type { PlaceRepository } from "./repository.ts";

const idFrom = (text: string) => {
  const id = z.coerce.number().int().safeParse(text);
  if (!id.success) throw new AppError(404, "There's nothing with that number");
  return id.data;
};

/**
 * Anyone can read live places and send a suggestion. The rest is for the owner. Until sign-in
 * arrives in Phase 7, "the owner" means the app is running on your own computer.
 */
export function placeRoutes({ places, canEdit }: { places: PlaceRepository; canEdit: boolean }) {
  const router = Router();

  router.get("/", (_request, response) => {
    // Drafts are left out here, not hidden in the browser, so nobody else can ever be sent one.
    response.json({ canEdit, places: canEdit ? places.all() : places.live() });
  });
  router.post("/reports", (request, response) => {
    places.report(newReportSchema.parse(request.body));
    response.status(201).json({ ok: true });
  });
  if (!canEdit) return router;

  router.get("/reports", (_request, response) => void response.json(places.reports()));
  router.put("/reports/:id/done", (request, response) => {
    places.finishReport(idFrom(request.params.id));
    response.status(204).end();
  });
  router.post("/", (request, response) => void response.status(201).json({ id: places.save(placeInputSchema.parse(request.body)) }));
  router.put("/:id", (request, response) => void response.json({ id: places.save(placeInputSchema.parse(request.body), idFrom(request.params.id)) }));
  return router;
}
