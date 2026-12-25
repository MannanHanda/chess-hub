import {
  bestWins, homeQuerySchema, localDay, recap, startOfDay, wallGamesQuerySchema, yearSchema,
  type Home, type Tournaments, type YearAnswer,
} from "@chess-hub/shared";
import { Router } from "express";
import type { GameRepository } from "../games/repository.ts";
import { currentUser } from "../http/user.ts";
import type { PoliteClient } from "../sources/polite-client.ts";
import type { StatsService } from "../stats/service.ts";
import { eventsFrom } from "../tournaments/board-events.ts";
import { createArenaList, suitable } from "../tournaments/lichess-arenas.ts";

interface Parts { games: GameRepository; stats: StatsService; lichessClient: PoliteClient; now: () => number }

/** What Home shows: what is new, every game at once, the best wins, and somewhere to play next. */
export function homeRoutes({ games, stats, lichessClient, now }: Parts) {
  const router = Router();
  const arenas = createArenaList(lichessClient, now);

  router.get("/", (request, response) => {
    const user = currentUser(request);
    const { since } = homeQuerySchema.parse(request.query);
    const history = stats.history(user);
    const newestAt = history.reduce<number | null>((newest, game) => Math.max(newest ?? 0, game.playedAt), null);
    const fresh = since === undefined ? null : recap(history, since);
    const lastDay = fresh || newestAt === null ? null : recap(history, startOfDay(localDay(newestAt, user.timezone), user.timezone) - 1);
    const wins = bestWins(history).map(({ id }) => id);
    const answer: Home = {
      recap: fresh ? { kind: "new", ...fresh } : lastDay && { kind: "last_day", ...lastDay },
      newestAt, wins: games.summaries(user, wins),
    };
    response.json(answer);
  });

  router.get("/wall", (request, response) => void response.json(games.wall(currentUser(request))));

  router.get("/wall/games", (request, response) => void response.json(games.closeUp(currentUser(request), wallGamesQuerySchema.parse(request.query).ids)));

  router.get("/year/:year", (request, response) => {
    const user = currentUser(request);
    const story = stats.year(user, yearSchema.parse(request.params.year));
    const answer: YearAnswer = { story, wins: games.summaries(user, story?.bestWins ?? []) };
    response.json(answer);
  });

  router.get("/tournaments", async (request, response) => {
    const user = currentUser(request);
    const list = await arenas();
    const answer: Tournaments = { online: list && suitable(list, stats.history(user), now()), ...eventsFrom(now()) };
    response.json(answer);
  });
  return router;
}
