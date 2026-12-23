import type { Colour, GameMove } from "@chess-hub/shared";

interface Props { moves: GameMove[]; myColour: Colour; at: number; onPosition(position: number): void }

/** One bar per move: the taller the bar, the longer the think. Click one to go there. */
export function TimeStrip({ moves, myColour, at, onPosition }: Props) {
  const longest = Math.max(0, ...moves.map((move) => move.spentMs ?? 0));
  if (longest === 0) return null;
  return (
    <figure className="time-strip">
      <div className="time-bars">
        {moves.map((move, index) => {
          const mine = (move.ply % 2 === 1) === (myColour === "white");
          const label = `${Math.ceil(move.ply / 2)}${move.ply % 2 ? "." : "…"} ${move.san}: ${((move.spentMs ?? 0) / 1000).toFixed(1)} seconds`;
          return (
            // Arrow keys already step through the moves, so these stay out of the tab order.
            <button
              key={move.ply} tabIndex={-1} title={label} aria-label={label}
              data-mine={mine} data-current={index + 1 === at} onClick={() => onPosition(index + 1)}
            >
              <span style={{ height: `${((move.spentMs ?? 0) / longest) * 100}%` }} />
            </button>
          );
        })}
      </div>
      <figcaption className="quiet">
        <span className="key" data-mine="true" /> your thinking time <span className="key" data-mine="false" /> theirs. Longest: {(longest / 1000).toFixed(1)} seconds.
      </figcaption>
    </figure>
  );
}
