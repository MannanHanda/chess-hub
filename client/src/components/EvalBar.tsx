import type { Colour } from "@chess-hub/shared";
import type { Balance } from "../useEngine.ts";

/**
 * Who is winning, as a bar beside the board. Each side fills its share of the winning chances,
 * so a pawn moves it a lot in a level game and hardly at all in a won one. Null is an empty bar.
 */
export function EvalBar({ balance, orientation }: { balance: Balance | null; orientation: Colour }) {
  if (!balance) return <div className="eval-bar" data-empty="true" aria-hidden="true" />;
  const { chance, score, old } = balance;
  const ahead: Colour = chance >= 50 ? "white" : "black";
  return (
    <div className="eval-bar" data-bottom={orientation} data-old={old} role="img" aria-label={`Engine score ${score}`} title={`${score}. Plus is better for White, minus for Black.`}>
      <span className="eval-white" style={{ height: `${chance}%` }} />
      <span className="eval-score num" data-ahead={ahead} data-end={ahead === orientation ? "bottom" : "top"}>{score.replace(/^[+-]/, "")}</span>
    </div>
  );
}
