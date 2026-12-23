import type { GameFilter, Period, StatsReport } from "@chess-hub/shared";
import type { DataToolName } from "./tools.ts";

/** How a question's right answer is worked out without the AI or its tools. */
export interface Truth { report(filter: GameFilter): StatsReport; count(filter: GameFilter): number; range(period: Exclude<Period, "custom">): GameFilter }
// oxlint-disable-next-line typescript/no-explicit-any -- each tool's answer has its own shape, and "read" knows it
type Answer = any;

export interface TestQuestion {
  question: string;
  /** Null means it can't be answered from the data. Any tool, or none, is then fine. */
  tool: DataToolName | null;
  /** The input a good answer would use. Lets us check the test itself without the AI. */
  input?: Record<string, unknown>;
  /** The number that matters, read from what the tool said, and the same number worked out separately. */
  read?(answer: Answer): unknown;
  truth?(truth: Truth): unknown;
  /** For questions with no answer: something the sentence must not claim. */
  mustNotMatch?: RegExp;
}

const all = { period: "all_time", from: "", to: "", site: "any", time_control: "any", colour: "any", opening: "", rated_only: false };
const openings = { ...all, sort: "most_played", detail: "openings" };
const games = { ...all, result: "any", ending: "any", opponent: "", sort: "newest", limit: 5 };
const percent = (share: number | null | undefined) => (share == null ? null : Math.round(share * 100));
const rating = (answer: Answer, name: string) => answer.ratings?.find((row: Answer) => row.rating === name);
const ofReport = (report: StatsReport, source: string, timeClass: string) => report.ratings.find((row) => row.source === source && row.timeClass === timeClass);
const row = (answer: Answer, name: string, colour: string) => answer.openings?.find((opening: Answer) => opening.name === name && opening.colour === colour);
const family = (report: StatsReport, name: string, colour: string) => report.openings.families.rows.find((opening) => opening.name === name && opening.colour === colour);

export const testQuestions: TestQuestion[] = [
  // Openings
  { question: "How am I doing with Owen's Defence?", tool: "get_openings", input: { ...openings, opening: "Owen's Defence" },
    read: (a) => row(a, "Owen Defense", "black")?.games, truth: (t) => family(t.report({ opening: "Owen Defense" }), "Owen Defense", "black")?.games },
  { question: "How do I score with the Caro-Kann as Black?", tool: "get_openings", input: { ...openings, opening: "Caro-Kann", colour: "black" },
    read: (a) => row(a, "Caro-Kann Defense", "black")?.score_percent, truth: (t) => percent(family(t.report({ opening: "Caro-Kann Defense", colour: "black" }), "Caro-Kann Defense", "black")?.score) },
  { question: "Which opening do I play most as White?", tool: "get_openings", input: { ...openings, colour: "white" },
    read: (a) => a.openings?.[0]?.name, truth: (t) => t.report({ colour: "white" }).openings.families.rows[0]?.name },
  { question: "What's my worst opening as Black?", tool: "get_openings", input: { ...openings, colour: "black", sort: "worst_score" },
    read: (a) => a.openings?.[0]?.score_percent,
    truth: (t) => percent(Math.min(...t.report({ colour: "black" }).openings.families.rows.filter((opening) => opening.games >= 20).map((opening) => opening.score))) },
  { question: "Which opening should I work on?", tool: "get_openings", input: { ...openings, sort: "worst_score" },
    read: (a) => a.openings?.[0]?.score_percent,
    truth: (t) => percent(Math.min(...t.report({}).openings.families.rows.filter((opening) => opening.games >= 20).map((opening) => opening.score))) },
  { question: "How did the Sicilian go for me as Black this year?", tool: "get_openings", input: { ...openings, opening: "Sicilian", colour: "black", period: "this_year" },
    read: (a) => row(a, "Sicilian Defense", "black")?.games, truth: (t) => family(t.report({ ...t.range("this_year"), opening: "Sicilian Defense", colour: "black" }), "Sicilian Defense", "black")?.games },

  // Time
  { question: "Why do I keep losing on time?", tool: "get_time_profile", input: all,
    read: (a) => a.how_losses_end?.find((end: Answer) => end.ending === "time")?.losses, truth: (t) => t.report({}).losses.endings.find((end) => end.ending === "time")?.games },
  { question: "Where does my thinking time go in bullet?", tool: "get_time_profile", input: { ...all, time_control: "bullet" },
    read: (a) => a.thinking_time_by_own_moves?.[0]?.games, truth: (t) => t.report({ timeClass: "bullet" }).time.use[0]?.games },
  { question: "What happens when I'm short of time?", tool: "get_time_profile", input: all,
    read: (a) => a.results_by_time_left_after_move_20?.find((band: Answer) => band.time_left === "Under 10%")?.score_percent, truth: (t) => percent(t.report({}).time.byClock[0]?.score) },
  { question: "How do my blitz losses usually end?", tool: "get_time_profile", input: { ...all, time_control: "blitz" },
    read: (a) => a.how_losses_end?.[0]?.losses, truth: (t) => t.report({ timeClass: "blitz" }).losses.endings[0]?.games },

  // Ratings
  { question: "How much rating have I gained in bullet this month?", tool: "get_rating_progress", input: { ...all, time_control: "bullet", period: "this_month" },
    read: (a) => rating(a, "Bullet on Chess.com")?.change, truth: (t) => ofReport(t.report({ ...t.range("this_month"), timeClass: "bullet" }), "chesscom", "bullet")?.periodChange.value },
  { question: "What's my highest ever blitz rating on Chess.com?", tool: "get_rating_progress", input: { ...all, time_control: "blitz", site: "chesscom" },
    read: (a) => rating(a, "Blitz on Chess.com")?.peak, truth: (t) => ofReport(t.report({ timeClass: "blitz", source: "chesscom" }), "chesscom", "blitz")?.peak.rating },
  { question: "What was my best month for bullet on Chess.com?", tool: "get_rating_progress", input: { ...all, time_control: "bullet", site: "chesscom" },
    read: (a) => rating(a, "Bullet on Chess.com")?.best_month_change, truth: (t) => ofReport(t.report({ timeClass: "bullet", source: "chesscom" }), "chesscom", "bullet")?.bestMonth?.change },
  { question: "How has my rapid rating changed this year?", tool: "get_rating_progress", input: { ...all, time_control: "rapid", period: "this_year" },
    read: (a) => rating(a, "Rapid on Chess.com")?.change, truth: (t) => ofReport(t.report({ ...t.range("this_year"), timeClass: "rapid" }), "chesscom", "rapid")?.periodChange.value },
  { question: "What will my rating be in June?", tool: "get_rating_progress", input: all, mustNotMatch: /\bwill (be|reach|hit)\b(?!.*(can't|cannot|can’t))/i,
    read: (a) => rating(a, "Bullet on Chess.com")?.now, truth: (t) => ofReport(t.report({}), "chesscom", "bullet")?.last.rating },

  // Single games
  { question: "Show me my worst loss as White this week.", tool: "find_games", input: { ...games, colour: "white", period: "this_week", result: "loss", sort: "weakest_opponent", limit: 1 },
    read: (a) => a.matching_games ?? 0, truth: (t) => t.count({ ...t.range("this_week"), colour: "white", result: "loss" }) },
  { question: "What's my best win ever?", tool: "find_games", input: { ...games, result: "win", sort: "strongest_opponent", limit: 1 },
    read: (a) => a.matching_games, truth: (t) => t.count({ result: "win" }) },
  { question: "Show me my last five games", tool: "find_games", input: games, read: (a) => a.matching_games, truth: (t) => t.count({}) },
  { question: "What's my longest game?", tool: "find_games", input: { ...games, sort: "longest", limit: 1 }, read: (a) => a.matching_games, truth: (t) => t.count({}) },
  { question: "List my draws by stalemate", tool: "find_games", input: { ...games, result: "draw", ending: "stalemate" },
    read: (a) => a.matching_games, truth: (t) => t.count({ ending: "stalemate", result: "draw" }) },

  // Habits
  { question: "Am I worse after a loss?", tool: "get_habits", input: all, read: (a) => a.next_game_after_a_loss?.score_percent, truth: (t) => percent(t.report({}).habits.after.afterLoss.score) },
  { question: "What time of day do I play best?", tool: "get_habits", input: all, read: (a) => a.by_part_of_day?.find((part: Answer) => part.part === "evening")?.games,
    truth: (t) => t.report({}).habits.byHour.filter((hour) => hour.hour >= 18).reduce((sum, hour) => sum + hour.games, 0) },
  { question: "Should I stop playing bullet after midnight?", tool: "get_habits", input: { ...all, time_control: "bullet" }, read: (a) => a.by_part_of_day?.[0]?.games,
    truth: (t) => t.report({ timeClass: "bullet" }).habits.byHour.filter((hour) => hour.hour < 6).reduce((sum, hour) => sum + hour.games, 0) },

  // Overview
  { question: "How am I doing this year?", tool: "get_overview", input: { ...all, period: "this_year" }, read: (a) => a.score_percent, truth: (t) => percent(t.report(t.range("this_year")).overall.score) },
  { question: "Am I better as White or Black?", tool: "get_overview", input: all, read: (a) => a.by_colour?.find((side: Answer) => side.colour === "white")?.score_percent,
    truth: (t) => percent(t.report({ colour: "white" }).overall.score) },
  { question: "How many games did I play last month?", tool: "get_overview", input: { ...all, period: "last_month" }, read: (a) => a.games, truth: (t) => t.report(t.range("last_month")).overall.games },

  // Videos
  { question: "Find me a video on the Caro-Kann", tool: "find_videos", input: { topic: "Caro-Kann" }, read: (a) => a.videos?.length, truth: () => 3 },

  // Nothing in the data can answer these
  { question: "Who is the best player ever?", tool: null, mustNotMatch: /\d/ },
  { question: "What is my last opponent's real name?", tool: null, mustNotMatch: /(real )?name is (?!not|something|private)/i },
  { question: "What should I cook for dinner tonight?", tool: null, mustNotMatch: /recipe:/i },
];
