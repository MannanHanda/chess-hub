import type { Finding } from "@chess-hub/shared";
import { SMALL_SAMPLE } from "@chess-hub/shared";
import { plural } from "../format.ts";
import { percent } from "./Score.tsx";

/** Two groups of games side by side. The full sentence is there for screen readers and on hover. */
export function FindingCard({ finding }: { finding: Finding }) {
  return (
    <article className="finding" title={finding.text}>
      <h3>{finding.title}</h3>
      <p className="sr">{finding.text}</p>
      <div className="versus" aria-hidden="true">
        {finding.compare.map((side, index) => (
          <div key={side.label} data-lead={index === 0}>
            <strong>{percent(side.share)}</strong>
            <span className="meter"><i style={{ width: percent(side.share, 1) }} /></span>
            <span className="quiet">{side.label}<br />{plural(side.games, side.of ?? "game")}{side.games < SMALL_SAMPLE && ", small sample"}</span>
          </div>
        ))}
      </div>
    </article>
  );
}
