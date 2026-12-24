import type { TimeClass } from "@chess-hub/shared";
import { buildPuzzle, nextTry, type Find, type Puzzle, type PuzzleList, type TryResult } from "@chess-hub/shared/puzzles";
import type { Db } from "../db/connect.ts";
import type { GameRepository } from "../games/repository.ts";
import { AppError } from "../http/errors.ts";
import type { User } from "../http/user.ts";

export function createPuzzleRepository(db: Db, games: GameRepository, now: () => number) {
  // Slower than bullet, and long enough to have a middle.
  const unchecked = db.prepare(`
    SELECT g.id FROM games g LEFT JOIN puzzle_checks c ON c.game_id = g.id
    WHERE g.user_id = ? AND g.variant = 'standard' AND g.time_class IN ('blitz', 'rapid', 'classical') AND g.ply_count > 20 AND c.game_id IS NULL
    ORDER BY g.played_at DESC, g.id DESC LIMIT ?`).pluck();
  const markChecked = db.prepare("INSERT INTO puzzle_checks (game_id) VALUES (?) ON CONFLICT DO NOTHING");
  const add = db.prepare("INSERT INTO puzzles (user_id, game_id, position, puzzle_json) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING");
  // Ones coming back first, longest waiting first. Then new ones, from the newest game.
  const due = db.prepare(`
    SELECT p.id, p.puzzle_json AS json, p.tried_at IS NOT NULL AS again, g.opp_name AS oppName, g.time_class AS timeClass, g.played_at AS playedAt
    FROM puzzles p JOIN games g ON g.id = p.game_id WHERE p.user_id = @userId AND p.due_at <= @now
    ORDER BY p.due_at = 0, p.due_at, g.played_at DESC, p.position LIMIT @limit`);
  const counts = db.prepare("SELECT COUNT(*) AS total, COALESCE(SUM(due_at <= ?), 0) AS ready FROM puzzles WHERE user_id = ?");
  const findOne = db.prepare("SELECT found_in_row AS foundInRow, due_at AS dueAt FROM puzzles WHERE id = ? AND user_id = ?");
  const saveTry = db.prepare("UPDATE puzzles SET found_in_row = ?, due_at = ?, tried_at = ? WHERE id = ?");

  return {
    /** The newest games not looked through yet. */
    unchecked: (user: User, limit: number) => unchecked.all(user.id, limit) as number[],

    /** Keeps what the browser found in one game. We rebuild each puzzle from our own copy of the game, and refuse any that doesn't fit it. */
    saveChecked: db.transaction((user: User, gameId: number, finds: Find[]) => {
      const game = games.find(user, gameId);
      if (!game) throw new AppError(404, "We can't find that game");
      for (const find of finds) {
        const puzzle = buildPuzzle(game, find);
        if (!puzzle) throw new AppError(400, "That puzzle doesn't fit the game");
        add.run(user.id, gameId, find.position, JSON.stringify(puzzle));
      }
      markChecked.run(gameId);
    }),

    ready(user: User, limit: number): PuzzleList {
      const rows = due.all({ userId: user.id, now: now(), limit }) as { id: number; json: string; again: number; oppName: string; timeClass: TimeClass; playedAt: number }[];
      return {
        ...(counts.get(now(), user.id) as { total: number; ready: number }),
        puzzles: rows.map(({ json, again, ...row }) => ({ ...row, again: again === 1, puzzle: JSON.parse(json) as Puzzle })),
      };
    },

    /** Notes how it went and says when the puzzle comes back. */
    record(user: User, id: number, result: TryResult): { dueAt: number | null } {
      const before = findOne.get(id, user.id) as { foundInRow: number; dueAt: number | null } | undefined;
      if (!before) throw new AppError(404, "We can't find that puzzle");
      // Already answered in another tab, so it isn't due. Counting it twice would push it too far away.
      if (before.dueAt === null || before.dueAt > now()) return { dueAt: before.dueAt };
      const next = nextTry(result, before.foundInRow, now());
      saveTry.run(next.foundInRow, next.dueAt, now(), id);
      return { dueAt: next.dueAt };
    },
  };
}
export type PuzzleRepository = ReturnType<typeof createPuzzleRepository>;
