import type { Request, Response } from "express";
import { expect, test } from "vitest";
import { takeTurns } from "./turns.ts";

test("heavy requests start one at a time, let others in between, and are dropped if nobody is waiting", async () => {
  const turns = takeTurns();
  const order: string[] = [];
  const ask = (name: string, destroyed = false) => void turns({} as Request, { destroyed } as Response, () => { order.push(name); setImmediate(() => order.push(`after ${name}`)); });
  ask("first");
  ask("gone", true);
  ask("second");
  expect(order).toEqual([]); // nothing runs in the same breath as it arrived
  await expect.poll(() => order).toEqual(["first", "after first", "second", "after second"]);
});

test("one that breaks doesn't block the ones behind it", async () => {
  const turns = takeTurns();
  const seen: unknown[] = [];
  let calls = 0;
  void turns({} as Request, { destroyed: false } as Response, (error?: unknown) => { calls++; if (!error) throw new Error("broken"); seen.push(error); });
  void turns({} as Request, { destroyed: false } as Response, () => seen.push("next"));
  await expect.poll(() => seen).toEqual([new Error("broken"), "next"]);
  expect(calls).toBe(2);
});
