import { SMALL_SAMPLE } from "@chess-hub/shared";
import { plural } from "../format.ts";

export const percent = (share: number, digits = 0) => `${(share * 100).toFixed(digits)}%`;

/** A percentage never appears without its number of games, so this always shows both. */
export function Score({ value, games }: { value: number | null; games: number }) {
  if (value === null) return <span className="quiet">No games</span>;
  return (
    <>
      <strong className="figure">{percent(value)}</strong>{" "}
      <span className="quiet">of {plural(games, "game")}{games < SMALL_SAMPLE && ", small sample"}</span>
    </>
  );
}

/** Won, drawn and lost as one bar. The counts are written out too, so colour isn't needed to read it. */
export function ResultBar({ wins, draws, losses }: { wins: number; draws: number; losses: number }) {
  return (
    <span className="result-bar" role="img" aria-label={`${wins} won, ${draws} drawn, ${losses} lost`}>
      {wins > 0 && <i data-part="win" style={{ flexGrow: wins }} />}
      {draws > 0 && <i data-part="draw" style={{ flexGrow: draws }} />}
      {losses > 0 && <i data-part="loss" style={{ flexGrow: losses }} />}
    </span>
  );
}
