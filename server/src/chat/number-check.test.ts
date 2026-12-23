import { expect, test } from "vitest";
import { addFacts, checkSentence, noFacts } from "./number-check.ts";

const facts = noFacts();
addFacts(facts, {
  games: 1240, score_percent: 57, share: 41.5, change: -23, small: { games: 12, score_percent: 67 }, from: "2026-12-01", peak_date: "2024-05-04", best_month: "2025-03",
  game_id: 9876, time_left: "Under 10%", opponent: "knight88", title: "7 traps", moves: "1.e4 e5 2.Nf3 Nc6 31.Qh5",
});
const ok = (sentence: string) => expect(checkSentence(sentence, facts), sentence).toEqual([]);
const bad = (sentence: string) => expect(checkSentence(sentence, facts).length, sentence).toBeGreaterThan(0);

test("numbers a tool returned pass, with rounding", () => {
  ok("You score 57% of 1,240 games.");
  ok("You lost 23 points.");
  ok("About 42% of your time over 1240 games went there.");
  ok("With under 10% left you scored 57% over 1,240 games.");
  ok("Your peak was on 4 May 2024, and March 2025 was your best month.");
  ok("You beat knight88 with Nf3.");
  ok("There is no single best player ever.");
});

test("numbers nobody computed are caught", () => {
  bad("You score 58% of 1,240 games.");
  bad("That's 1,241 games.");
  bad("Your rating will be 1700.");
  bad("You lose twice as often.");
  bad("You won seven of them.");
  bad("Your peak was on 5 May 2024.");
  bad("Your best month was April 2025.");
  bad("See game 9876."); // an id, not a statistic
  bad("You had 88 games."); // only part of a username
  bad("Try 7 of them."); // only part of a video title
  bad("It went wrong on move 31.");
});

test("a percentage needs its games, and a small sample must say so", () => {
  bad("You score 57%.");
  bad("You score 67% of 12 games.");
  ok("You score 67% of 12 games, a small sample.");
});
