import { CALENDAR_WEEKS, calendarDates, calendarFile, newReportSchema, placeClock, placeInputSchema } from "@chess-hub/shared";
import { Router } from "express";
import { z } from "zod";
import { AppError } from "../http/errors.ts";
import { isOwner, requireOwner } from "../http/user.ts";
import type { createLimits } from "../http/guards.ts";
import type { PlaceRepository } from "./repository.ts";

const idFrom = (text: string) => {
  const id = z.coerce.number().int().safeParse(text);
  if (!id.success) throw new AppError(404, "There's nothing with that number");
  return id.data;
};

const nightSchema = z.object({ weekday: z.coerce.number().int(), start: z.string(), repeat: z.literal("weekly").optional() });

/**
 * Anyone can read live places and send a suggestion. The rest is for the owner:
 * the person signed in with OWNER_EMAIL, or whoever is at the computer when there is no sign-in.
 */
export function placeRoutes({ places, limits, appOrigin, now }: { places: PlaceRepository; limits: ReturnType<typeof createLimits>; appOrigin: string; now: () => number }) {
  const router = Router();

  router.get("/", (request, response) => {
    const canEdit = isOwner(request);
    // Drafts are left out here, not hidden in the browser, so nobody else can ever be sent one.
    response.json({ canEdit, places: canEdit ? places.all() : places.live() });
  });
  // A real address, not a file made in the browser, because phones only offer "Add to calendar" for one of those.
  router.get("/:id/calendar.ics", (request, response) => {
    const id = idFrom(request.params.id);
    const { weekday, start, repeat } = nightSchema.parse(request.query);
    const place = (isOwner(request) ? places.all() : places.live()).find((one) => one.id === id);
    const session = place?.sessions.find((one) => one.weekday === weekday && one.start === start);
    const dates = place && session ? calendarDates(place, session, placeClock(now()), repeat ? CALENDAR_WEEKS : 1) : [];
    if (!place || !session || dates.length === 0) throw new AppError(404, "We can't find that night");
    response.attachment("chess-night.ics").type("text/calendar").send(calendarFile({ place, session, dates, link: `${appOrigin}/places/${id}` }, now()));
  });
  router.post("/reports", limits.reports, (request, response) => {
    places.report(newReportSchema.parse(request.body));
    response.status(201).json({ ok: true });
  });
  router.use(requireOwner);

  router.get("/reports", (_request, response) => void response.json(places.reports()));
  router.put("/reports/:id/done", (request, response) => {
    places.finishReport(idFrom(request.params.id));
    response.status(204).end();
  });
  router.post("/", (request, response) => void response.status(201).json({ id: places.save(placeInputSchema.parse(request.body)) }));
  router.put("/:id", (request, response) => void response.json({ id: places.save(placeInputSchema.parse(request.body), idFrom(request.params.id)) }));
  return router;
}
