import { expect, test } from "vitest";
import { buildPuzzle, DAY_MS, findPuzzles, isFair, nextTry, reviewSteps, winChance, type AskEngine, type EngineLine } from "./puzzles.ts";
import { replay } from "./replay.ts";

const line = (cp: number, ...moves: string[]): EngineLine => ({ cp, mate: null, moves });

test("scores become winning chances", () => {
  expect(winChance({ cp: 0, mate: null })).toBe(50);
  expect(winChance({ cp: 300, mate: null })).toBeCloseTo(75, 0);
  expect(winChance({ cp: 100, mate: null }) + winChance({ cp: -100, mate: null })).toBeCloseTo(100);
  expect([winChance({ cp: null, mate: 3 }), winChance({ cp: null, mate: -1 })]).toEqual([100, 0]);
});

test("a puzzle is fair only when one unplayed move stands out", () => {
  expect(isFair([line(300, "a2a4"), line(0, "b2b4")], "h2h3")).toBe(true);
  expect(isFair([line(300, "a2a4"), line(0, "b2b4")], "a2a4")).toBe(false); // they found it
  expect(isFair([line(300, "a2a4"), line(250, "b2b4")], "h2h3")).toBe(false); // two good moves
  expect(isFair([line(-300, "a2a4"), line(-900, "b2b4")], "h2h3")).toBe(false); // losing whatever they do
  expect(isFair([line(300, "a2a4")], "h2h3")).toBe(false); // the only legal move
  expect(isFair([{ cp: null, mate: 2, moves: ["a2a4"] }, { cp: null, mate: 5, moves: ["b2b4"] }], "h2h3")).toBe(false); // both mate
});

// White can play Qxf7 mate on move 5, and castles instead.
const sans = ["e4", "e5", "Bc4", "Nc6", "Qh5", "a6", "a3", "h6", "Nf3", "Nf6"];
const { fens } = replay(sans, null);
const MISSED = 8;
/** Says White is winning at once in the position before the mistake, and that everything else is level. */
const pretend = (asked: number[] = []): AskEngine => (fen, { lines }) => {
  const at = fens.indexOf(fen);
  asked.push(at);
  if (at !== MISSED) return Promise.resolve([line(0, "a7a6")]);
  return Promise.resolve([{ cp: null, mate: 1, moves: ["h5f7"] }, line(200, "c4f7")].slice(0, lines));
};
const game = { id: 7, myColour: "white" as const, initialFen: null, moves: sans.map((san, index) => ({ ply: index + 1, san, clockMs: 60_000, spentMs: 1000 })) };
const find = (changes: object = {}, ask = pretend()) => findPuzzles({ ...game, ...changes }, ask);

test("a missed chance becomes a puzzle that points back at its game", async () => {
  const finds = await find();
  expect(finds).toEqual([{ position: MISSED, line: ["h5f7"], alsoGood: "c4f7" }]);
  expect(buildPuzzle(game, finds![0]!)).toEqual({
    gameId: 7, position: MISSED, setupFen: fens[MISSED - 1], lastMove: { from: "h7", to: "h6" }, fen: fens[MISSED], colour: "white",
    played: "Nf3", answer: { from: "h5", to: "f7", san: "Qxf7#" }, line: ["Qxf7#"], alsoGood: { from: "c4", to: "f7" },
  });
  expect(buildPuzzle({ ...game, myColour: "black" }, finds![0]!)).toBeNull();
  expect(buildPuzzle(game, { ...finds![0]!, position: 99 })).toBeNull();
});

test("a finished puzzle can be stepped through, back into its game", async () => {
  const puzzle = buildPuzzle(game, (await find())![0]!)!;
  const { steps, puzzleAt } = reviewSteps(puzzle, game);
  expect(steps.map((step) => step.san)).toEqual(["", ...sans.slice(0, MISSED), "Qxf7#"]);
  expect(steps[puzzleAt]).toEqual({ fen: puzzle.fen, lastMove: puzzle.lastMove, san: "h6" });
  const early = reviewSteps(puzzle, undefined); // before the game has arrived
  expect(early.steps.map((step) => step.fen)).toEqual([puzzle.setupFen, puzzle.fen, steps.at(-1)!.fen]);
  expect(early.puzzleAt).toBe(1);
});

test("the opponent's mistakes, the opening and time trouble are left alone", async () => {
  const asked: number[] = [];
  expect(await find({ myColour: "black" }, pretend(asked))).toEqual([]);
  expect(asked).toEqual([9, 10]);
  expect(await find({ moves: sans.map((san, index) => ({ ply: index + 1, san, clockMs: 9000, spentMs: 1 })) })).toEqual([]);
});

test("stopping the engine ends the search quietly", async () => {
  expect(await find({}, () => Promise.resolve([]))).toBeNull();
});

test("missed puzzles come back soon, found ones later, and known ones never", () => {
  const days = (result: object, before: number) => { const { dueAt } = nextTry({ found: true, hinted: false, wrong: 0, ...result }, before, 0); return dueAt && dueAt / DAY_MS; };
  expect([days({ found: false }, 1), days({ hinted: true }, 1), days({ wrong: 2 }, 1)]).toEqual([3, 3, 3]);
  expect([days({}, 0), days({ wrong: 1 }, 1), days({}, 2)]).toEqual([21, 60, null]);
});
