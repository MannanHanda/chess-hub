import type { RequestHandler } from "express";

/** Lets anything already waiting go first. */
export const breathe = () => new Promise<void>((next) => setImmediate(next));

/**
 * The server does one thing at a time. Without this, twenty people opening Stats together
 * would make a twenty-first wait for all of them, even just to see a list of games. Heavy
 * requests go through here instead: they start one by one, and quick ones slip in between.
 */
export function takeTurns(): RequestHandler {
  let last = Promise.resolve();
  return (_request, response, next) => {
    last = last.then(breathe).then(() => {
      // They changed the filter again or left while this waited, so nobody wants the answer.
      if (!response.destroyed) next();
    }).catch(next);
  };
}
