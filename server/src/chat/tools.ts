import {
  clockText, colourSchema, comingUp, holidayOn, mayBeOutOfDate, nextDay, nextVisit, placeClock, reopensOn, sessionsOn, tonight, weekdayNames, weekdayOf,
  endingSchema, localDay, matchOpening, openingFamily, periodRange, periodSchema, resultSchema, resultsByPartOfDay,
  SMALL_SAMPLE, sourceSchema, timeClassSchema,
  type GameFilter, type GameSummary, type Place, type PlaceVisit, type OpeningRow, type PieceData, type PieceType, type RatingProgress, type Tally,
} from "@chess-hub/shared";
import { z } from "zod";
import { gameSorts, type GameRepository } from "../games/repository.ts";
import type { User } from "../http/user.ts";
import type { PlaceRepository } from "../places/repository.ts";
import type { StatsService } from "../stats/service.ts";
import type { VideoService } from "../videos/service.ts";

export interface ToolContext { stats: StatsService; games: GameRepository; videos: VideoService; places: PlaceRepository; now: () => number }

export interface ToolResult {
  /** What the AI reads: small, with every figure already worked out. */
  forAi: Record<string, unknown>;
  /** What the browser would draw. The AI only learns which types there are. */
  pieces: Partial<{ [Type in PieceType]: { title: string; data: PieceData[Type] } }>;
}

/**
 * Every field is required, with "any" as a value, so the AI must say which games it means.
 * It also keeps the schemas inside what Claude's strict mode accepts.
 */
const which = {
  period: periodSchema.describe("Use a named period when one fits. For anything else use custom with from and to."),
  from: z.string().describe("First day, YYYY-MM-DD. Only for custom, otherwise an empty string."),
  to: z.string().describe("Last day, YYYY-MM-DD. Only for custom, otherwise an empty string."),
  site: z.enum(["any", ...sourceSchema.options]),
  time_control: z.enum(["any", ...timeClassSchema.options]),
  colour: z.enum(["any", ...colourSchema.options]).describe("The colour the player had."),
  opening: z.string().describe("An opening name as the player wrote it, or an empty string for all openings."),
  rated_only: z.boolean().describe("False unless the player asks for rated games only."),
};
// No limits like .int() on numbers: Claude's strict mode refuses schemas with a minimum or maximum.
const whichSchema = z.object(which);
type Which = z.infer<typeof whichSchema>;

/** A problem the AI can fix by asking again. Its message goes back to the AI. */
export class ToolInputError extends Error {}

const siteNames = { chesscom: "Chess.com", lichess: "Lichess" } as const;
const className = (name: string) => (name === "ultrabullet" ? "UltraBullet" : name[0]!.toUpperCase() + name.slice(1));
const percent = (share: number | null) => (share === null ? null : Math.round(share * 100));
const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");
const gamesText = (count: number) => `${count.toLocaleString("en-GB")} game${count === 1 ? "" : "s"}${count < SMALL_SAMPLE ? ", small sample" : ""}`;
const sideName = (colour: string) => (colour === "white" ? "White" : "Black");
const direction = (change: number) => (change > 0 ? "up" : change < 0 ? "down" : "no change");

const results = (row: Tally & { score: number | null }) => ({
  games: row.games, wins: row.wins, draws: row.draws, losses: row.losses, score_percent: percent(row.score),
  ...(row.games < SMALL_SAMPLE && { small_sample: true }),
});

function setup(context: ToolContext, user: User, input: Which) {
  const { stats, now } = context;
  const today = localDay(now(), user.timezone);
  let range: { from?: string; to?: string };
  if (input.period === "custom") {
    const day = z.iso.date();
    for (const value of [input.from, input.to]) {
      if (value !== "" && !day.safeParse(value).success) throw new ToolInputError("Dates must be real days written YYYY-MM-DD.");
    }
    if (input.from === "" && input.to === "") throw new ToolInputError("A custom period needs from, to, or both.");
    if (input.from !== "" && input.to !== "" && input.from > input.to) throw new ToolInputError("from is after to.");
    range = { ...(input.from && { from: input.from }), ...(input.to && { to: input.to }) };
  } else range = periodRange(input.period, today);

  let opening: string | null = null;
  if (input.opening.trim() !== "") {
    const { families, lines } = stats.report(user, {}).openings;
    // The same opening appears once per colour, so add its games up to rank it.
    const played = new Map<string, number>();
    for (const row of [...families.rows, ...lines.rows]) played.set(row.name, (played.get(row.name) ?? 0) + row.games);
    const names = [...played].sort((a, b) => b[1] - a[1]).map(([name]) => name);
    opening = matchOpening(input.opening, names);
    if (!opening) {
      throw new ToolInputError(`The player has no games we've named "${input.opening.slice(0, 80)}". Their most played: ${names.slice(0, 8).join("; ")}. Use another name for the same opening if one of these is it. Otherwise say they haven't played it.`);
    }
  }

  const filter: GameFilter = {
    ...range,
    ...(input.site !== "any" && { source: input.site }),
    ...(input.time_control !== "any" && { timeClass: input.time_control }),
    ...(input.colour !== "any" && { colour: input.colour }),
    ...(opening && { opening }),
    ...(input.rated_only && { rated: "true" as const }),
  };
  const periodName = input.period === "custom"
    ? [input.from && `from ${input.from}`, input.to && `to ${input.to}`].filter(Boolean).join(" ")
    : input.period.replaceAll("_", " ");
  const label = [
    opening, input.colour !== "any" && `as ${sideName(input.colour)}`, input.time_control !== "any" && className(input.time_control),
    input.site !== "any" && siteNames[input.site], input.rated_only && "rated", periodName,
  ].filter(Boolean).join(", ");
  return { filter, label, opening, about: { period: periodName, ...range, ...(opening && { opening }) } };
}

const day = (at: number, user: User) => localDay(at, user.timezone);
const ratingName = (rating: RatingProgress) => `${className(rating.timeClass)} on ${siteNames[rating.source]}`;

function ratingForAi(rating: RatingProgress, user: User) {
  return {
    rating: ratingName(rating), rated_games: rating.games, now: rating.last.rating, last_played: day(rating.last.at, user),
    change: rating.periodChange.value, direction: direction(rating.periodChange.value),
    change_counted_from: rating.periodChange.from === "before" ? "the last rated game before this period" : "the first rated game in this period",
    first: rating.first.rating, first_played: day(rating.first.at, user), peak: rating.peak.rating, peak_date: day(rating.peak.at, user),
    ...(rating.bestMonth && { best_month: rating.bestMonth.month, best_month_change: rating.bestMonth.change }),
  };
}

function gameForAi(game: GameSummary, user: User) {
  return {
    game_id: game.id, date: day(game.playedAt, user), site: siteNames[game.source], time_control: className(game.timeClass),
    colour: game.myColour, opponent: game.oppName, opponent_rating: game.oppRating, my_rating: game.myRating,
    ...(game.oppRating !== null && game.myRating !== null && {
      rating_gap: Math.abs(game.oppRating - game.myRating), opponent_was: game.oppRating < game.myRating ? "lower rated" : "higher rated or equal",
    }),
    result: game.result, ending: game.ending, opening_name: game.openingName, moves_played: Math.ceil(game.plyCount / 2), rated: game.rated,
  };
}

/** One place as the AI reads it. Every time is already in words, so it has nothing to work out. */
const placeForAi = (place: Place, visits: PlaceVisit[], today: string) => ({
  place: place.name, address: place.address,
  usually_on: visits.map(({ day: date, session }) => ({
    weekday: weekdayNames[weekdayOf(date)], date, starts: clockText(session.start), ...(session.end && { ends: clockText(session.end) }),
    ...(session.cost && { cost: session.cost }), ...(session.level && { level: session.level }), ...(session.termTimeOnly && { term_time_only: true }), ...(holidayOn(date) && { holiday_so_may_be_off: holidayOn(date) }),
  })),
  ...(place.suits && { suits: place.suits }), beginners_welcome: place.beginners ?? "not known", has_boards: place.boards ?? "not known",
  ...(reopensOn(place, today) && { closed_now_opens_again: reopensOn(place, today) }),
  last_confirmed: place.lastChecked, ...(mayBeOutOfDate(place, today) && { may_be_out_of_date: true }),
});

const none = (about: object): ToolResult => ({ forAi: { ...about, games: 0, note: "No games match. Say so, and suggest a wider period." }, pieces: {} });

/** Ties a schema to its function, so "input" has the right type inside. */
interface Tool<Schema extends z.ZodType> {
  description: string;
  /** Shown to the player while it runs. */
  doing: string;
  input: Schema;
  run(context: ToolContext, user: User, input: z.infer<Schema>): ToolResult | Promise<ToolResult>;
}
const tool = <Schema extends z.ZodType>(definition: Tool<Schema>) => definition;

export const dataTools = {
  get_overview: tool({
    description: "Games played, results, score, current ratings, White against Black, and any patterns that stand out. Use for \"how am I doing\" and for White or Black questions.",
    doing: "Adding up your results",
    input: whichSchema,
    run(context, user, input) {
      const { filter, label, about } = setup(context, user, input);
      const report = context.stats.report(user, filter);
      const { overall } = report;
      if (overall.games === 0) return none(about);
      const sides = filter.colour ? [] : colourSchema.options.map((colour) => ({ colour, row: context.stats.report(user, { ...filter, colour }).overall }));
      return {
        forAi: {
          ...about, ...results(overall),
          by_colour: sides.map(({ colour, row }) => ({ colour, ...results(row) })),
          ratings: report.ratings.slice(0, 6).map((rating) => ratingForAi(rating, user)),
          patterns_bigger_than_luck: report.findings.map((finding) => finding.text),
        },
        pieces: {
          stat_tiles: { title: `Overview: ${label}`, data: { tiles: [
            { label: "Score", value: `${percent(overall.score)}%`, detail: `of ${gamesText(overall.games)}` },
            { label: "Won", value: overall.wins.toLocaleString("en-GB"), detail: `${overall.draws} drew, ${overall.losses} lost` },
            ...report.ratings.slice(0, 2).map((rating) => ({ label: ratingName(rating), value: String(rating.last.rating), detail: `${signed(rating.periodChange.value)} in this period` })),
          ] } },
          results_bar: { title: `Results: ${label}`, data: { rows: [
            { label: filter.colour ? `As ${sideName(filter.colour)}` : "All games", ...overall, filter },
            ...sides.map(({ colour, row }) => ({ label: `As ${sideName(colour)}`, ...row, filter: { ...filter, colour } })),
          ] } },
          ...(report.ratings.length > 0 && { rating_chart: { title: `Rating: ${label}`, data: { ratings: report.ratings } } }),
        },
      };
    },
  }),

  get_rating_progress: tool({
    description: "How each rating changed in a period: the change, start, latest, peak and best month. Each site and time control is separate, and they must never be added or averaged. Also use this to show the trend when asked to predict a rating.",
    doing: "Following your rating",
    input: whichSchema,
    run(context, user, input) {
      const { filter, label, about } = setup(context, user, input);
      const { ratings } = context.stats.report(user, filter);
      if (ratings.length === 0) return none({ ...about, note_rated: "Only rated games count here." });
      return {
        forAi: { ...about, ratings: ratings.map((rating) => ratingForAi(rating, user)) },
        pieces: {
          rating_chart: { title: `Rating: ${label}`, data: { ratings } },
          stat_tiles: { title: `Rating change: ${label}`, data: { tiles: ratings.slice(0, 4).map((rating) => ({
            label: ratingName(rating), value: signed(rating.periodChange.value),
            detail: `now ${rating.last.rating}, over ${rating.games.toLocaleString("en-GB")} rated game${rating.games === 1 ? "" : "s"}`,
          })) } },
        },
      };
    },
  }),

  get_openings: tool({
    description: "Results and rating change by opening and colour. Use for one named opening, or to find the best, worst or most played. Best and worst only look at openings with enough games to mean something.",
    doing: "Looking through your openings",
    input: z.object({
      ...which,
      sort: z.enum(["most_played", "best_score", "worst_score", "most_rating_gained", "most_rating_lost"]),
      detail: z.enum(["openings", "exact_lines"]).describe("openings groups all variations together."),
    }),
    run(context, user, input) {
      const { filter, label, about, opening } = setup(context, user, input);
      const { openings } = context.stats.report(user, filter);
      // A named variation only exists in the list of exact lines.
      const lines = input.detail === "exact_lines" || (opening !== null && openingFamily(opening) !== opening);
      let { rows } = openings[lines ? "lines" : "families"];
      if (rows.length === 0) return none(about);
      const enough = rows.filter((row) => row.games >= SMALL_SAMPLE);
      if (input.sort !== "most_played" && enough.length > 0) rows = enough;
      // One site at a time: rating points on two sites aren't the same size.
      const points = (row: OpeningRow) => (filter.source ? row.ratingChange[filter.source] : Object.values(row.ratingChange).toSorted((a, b) => Math.abs(b) - Math.abs(a))[0]) ?? 0;
      const order = {
        most_played: (a: OpeningRow, b: OpeningRow) => b.games - a.games,
        best_score: (a: OpeningRow, b: OpeningRow) => b.score - a.score,
        worst_score: (a: OpeningRow, b: OpeningRow) => a.score - b.score,
        most_rating_gained: (a: OpeningRow, b: OpeningRow) => points(b) - points(a),
        most_rating_lost: (a: OpeningRow, b: OpeningRow) => points(a) - points(b),
      }[input.sort];
      const top = rows.toSorted(order).slice(0, 10);
      return {
        forAi: {
          ...about, sorted_by: input.sort,
          openings: top.map((row) => ({
            name: row.name, colour: row.colour, ...results(row),
            ...Object.fromEntries(Object.entries(row.ratingChange).map(([site, change]) => [`${site}_rating_change`, change])),
          })),
        },
        pieces: {
          opening_table: { title: `Openings: ${label}`, data: { filter, rows: top } },
          results_bar: { title: `Results: ${label}`, data: { rows: top.slice(0, 5).map((row) => ({
            label: `${row.name} as ${sideName(row.colour)}`, ...row, filter: { ...filter, opening: row.name, colour: row.colour },
          })) } },
        },
      };
    },
  }),

  get_time_profile: tool({
    description: "Where thinking time goes, results by time left after move 20, and how losses end, including losses on time. Use for questions about time trouble or losing on time.",
    doing: "Checking your clocks",
    input: whichSchema,
    run(context, user, input) {
      const { filter, label, about } = setup(context, user, input);
      const report = context.stats.report(user, filter);
      if (report.overall.games === 0) return none(about);
      const { losses, time } = report;
      return {
        forAi: {
          ...about, games: report.overall.games, losses: losses.losses,
          how_losses_end: losses.endings.map((row) => ({ ending: row.ending, losses: row.games, percent_of_losses: percent(row.share) })),
          thinking_time_by_own_moves: time.use.slice(0, 3).map((use) => ({
            time_control: className(use.timeClass), games: use.games,
            share: use.blocks.map(({ block, share }) => ({ moves_block: `moves ${block}`, percent_of_time: Number((share * 100).toFixed(1)) })),
          })),
          results_by_time_left_after_move_20: time.byClock.filter((band) => band.games > 0).map((band) => ({ time_left: band.band, after: "move 20", ...results(band) })),
          patterns_bigger_than_luck: report.findings.filter(({ kind }) => kind === "clock" || kind === "flagging").map(({ text }) => text),
        },
        pieces: { time_profile: { title: `Time: ${label}`, data: { filter, use: time.use, byClock: time.byClock, losses } } },
      };
    },
  }),

  get_habits: tool({
    description: "Results by hour and part of the day, and in the very next game after a loss or a win.",
    doing: "Looking for habits",
    input: whichSchema,
    run(context, user, input) {
      const { filter, label, about } = setup(context, user, input);
      const { overall, habits } = context.stats.report(user, filter);
      if (overall.games === 0) return none(about);
      const { afterLoss, afterWin } = habits.after;
      return {
        forAi: {
          ...about, games: overall.games,
          next_game_after_a_loss: results(afterLoss), next_game_after_a_win: results(afterWin),
          next_game_means: "same time control, started within 10 minutes",
          by_part_of_day: resultsByPartOfDay(habits.byHour).map((row) => ({ part: row.part, ...results(row) })),
          by_hour: habits.byHour.filter((row) => row.games >= SMALL_SAMPLE).map((row) => ({ hour: row.hour, games: row.games, score_percent: percent(row.score) })),
        },
        pieces: {
          results_bar: { title: `The very next game: ${label}`, data: { rows: [
            { label: "Straight after a loss", ...afterLoss, filter: null }, { label: "Straight after a win", ...afterWin, filter: null },
          ] } },
          hour_chart: { title: `Score by hour: ${label}`, data: { filter, rows: habits.byHour } },
        },
      };
    },
  }),

  find_games: tool({
    description: "Finds single games and lists them. For the \"worst loss\" use result loss with sort weakest_opponent: the loss to the opponent rated furthest below the player. For the \"best win\" use result win with sort strongest_opponent.",
    doing: "Searching your games",
    input: z.object({
      ...which,
      result: z.enum(["any", ...resultSchema.options]),
      ending: z.enum(["any", ...endingSchema.options]),
      opponent: z.string().describe("An opponent's exact username, or an empty string."),
      sort: z.enum(gameSorts),
      limit: z.number().describe("How many to list, 1 to 10. Use 1 for a single best or worst game."),
    }),
    run(context, user, input) {
      const { filter: base, label, about } = setup(context, user, input);
      const filter: GameFilter = { ...base, ...(input.result !== "any" && { result: input.result }), ...(input.ending !== "any" && { ending: input.ending }) };
      const { games, total } = context.games.search(user, filter, {
        ...(input.opponent.trim() && { opponent: input.opponent.trim() }), sort: input.sort, limit: Math.min(10, Math.max(1, Math.round(input.limit))),
      });
      const first = games[0];
      if (!first) return none(about);
      const board = context.games.find(user, first.id);
      const kind = input.result === "any" ? "Games" : { win: "Wins", draw: "Draws", loss: "Losses" }[input.result];
      return {
        forAi: { ...about, matching_games: total, sorted_by: input.sort, listed: games.map((game) => gameForAi(game, user)) },
        pieces: {
          game_list: { title: `${kind}: ${label}`, data: { games, total, filter } },
          ...(board && { board: { title: `${board.myName} v ${board.oppName}`, data: { game: board, position: board.moves.length } } }),
        },
      };
    },
  }),

  get_game: tool({
    description: "One game in full: moves, clocks and longest thinks. Needs a game_id from find_games. We have no engine analysis here, so don't judge the moves.",
    doing: "Opening the game",
    input: z.object({ game_id: z.number() }),
    run(context, user, input) {
      const game = context.games.find(user, input.game_id);
      if (!game) throw new ToolInputError("There is no game with that id. Use find_games first.");
      const mine = game.moves.filter((move) => (move.ply % 2 === 1) === (game.myColour === "white"));
      const thinks = mine.filter((move) => move.spentMs !== null).toSorted((a, b) => b.spentMs! - a.spentMs!).slice(0, 3);
      const last = mine.at(-1);
      return {
        forAi: {
          ...gameForAi(game, user),
          longest_thinks: thinks.map((move) => ({ move: Math.ceil(move.ply / 2), played: move.san, seconds: Math.round(move.spentMs! / 1000) })),
          ...(last?.clockMs != null && { seconds_left_at_the_end: Math.round(last.clockMs / 1000) }),
          moves: game.moves.map((move) => (move.ply % 2 === 1 ? `${Math.ceil(move.ply / 2)}.${move.san}` : move.san)).join(" "),
        },
        pieces: { board: { title: `${game.myName} v ${game.oppName}`, data: { game, position: game.moves.length } } },
      };
    },
  }),

  find_videos: tool({
    description: "Finds YouTube lessons about an opening or a chess theme such as time trouble or endgames. Use when the player asks for a video or how to learn or improve something.",
    doing: "Finding videos",
    input: z.object({ topic: z.string().describe("An opening name or a short chess theme. Never a person's name or anything private.") }),
    async run(context, _user, input) {
      const topic = input.topic.trim().slice(0, 80);
      if (!topic) throw new ToolInputError("Name an opening or a theme.");
      const { videos, note } = await context.videos.find(topic);
      if (videos.length === 0) return { forAi: { topic, videos: [], note }, pieces: {} };
      return {
        forAi: { topic, videos: videos.map(({ title, channel }) => ({ title, channel })) },
        pieces: { videos: { title: `Videos: ${topic}`, data: { videos } } },
      };
    },
  }),

  find_places: tool({
    description: "Real places to play chess in and near Glasgow, and which nights they are usually on. Use for \"where can I play tonight?\" and any question about clubs. It knows today's date and leaves out places that are closed.",
    doing: "Looking for places to play",
    input: z.object({
      when: z.enum(["tonight", "tomorrow", "next_7_days", "any_time", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]).describe("A weekday means the next one, counting today."),
      beginner_friendly: z.boolean().describe("True only if the player asks for somewhere for beginners."),
      style: z.enum(["any", "casual", "competitive"]),
      boards_provided: z.boolean().describe("True only if the player needs a board to be there."),
    }),
    run(context, _user, input) {
      const now = placeClock(context.now());
      const suitable = context.places.live().filter((place) =>
        (!input.beginner_friendly || place.beginners === true) && (!input.boards_provided || place.boards === true)
        && (input.style === "any" || place.style === input.style || place.style === "both"));
      let date = input.when === "tomorrow" ? nextDay(now.day) : now.day;
      const weekday = weekdayNames.findIndex((name) => name.toLowerCase() === input.when);
      if (weekday > 0) while (weekdayOf(date) !== weekday) date = nextDay(date);
      const visitsTo = (place: Place): PlaceVisit[] => {
        if (input.when === "tonight") return tonight(place, now);
        if (input.when === "next_7_days") return comingUp(place, now, 7);
        if (input.when === "any_time") return comingUp(place, now, 7).slice(0, 3);
        return date === now.day ? comingUp(place, now, 1) : sessionsOn(place, date).map((session) => ({ day: date, session }));
      };
      const first = (visits: PlaceVisit[]) => (visits[0] ? visits[0].day + visits[0].session.start : "9999");
      const found = suitable.map((place) => ({ place, visits: visitsTo(place) })).filter(({ visits }) => visits.length > 0 || input.when === "any_time")
        .toSorted((a, b) => first(a.visits).localeCompare(first(b.visits)));
      const about = { today: now.day, asked_for: input.when.replaceAll("_", " "), ...(input.when === "tomorrow" || weekday > 0 ? { date } : {}) };
      if (found.length > 0) {
        return {
          forAi: { ...about, places_found: found.length, places: found.slice(0, 8).map(({ place, visits }) => placeForAi(place, visits, now.day)), remember: "Say usually on, and tell them to check with the place before travelling. If a night has holiday_so_may_be_off, say it may not be on." },
          pieces: { map: { title: `Places to play: ${input.when.replaceAll("_", " ")}`, data: { places: found.map(({ place }) => place) } } },
        };
      }
      // Nothing then. Say what is next, so the answer is still some use.
      const next = suitable.flatMap((place) => { const visit = nextVisit(place, now); return visit ? [{ place, visits: [visit] }] : []; })
        .toSorted((a, b) => first(a.visits).localeCompare(first(b.visits))).slice(0, 3);
      return {
        forAi: { ...about, places_found: 0, note: "We know of nothing then. Say so.", next_ones: next.map(({ place, visits }) => placeForAi(place, visits, now.day)) },
        pieces: next.length > 0 ? { map: { title: "Next places to play", data: { places: next.map(({ place }) => place) } } } : {},
      };
    },
  }),
};
export type DataToolName = keyof typeof dataTools;
export const isDataTool = (name: string): name is DataToolName => Object.hasOwn(dataTools, name);

/** Runs a tool by name with input we don't trust yet. The chat and saved dashboards both come through here. */
export async function runDataTool(context: ToolContext, user: User, name: string, input: unknown): Promise<ToolResult> {
  if (!isDataTool(name)) throw new ToolInputError("There is no such tool.");
  const definition = dataTools[name] as Tool<z.ZodType>;
  return definition.run(context, user, definition.input.parse(input));
}
