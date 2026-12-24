import type { RatingMove } from "@chess-hub/shared";
import { useEffect, useRef, useState } from "react";
import { closeBests, newBests, rememberBests, throwSquares } from "../celebrate.ts";
import { formatRating, sourceNames, timeClassNames } from "../format.ts";
import { Count } from "./Count.tsx";
import { GameLink } from "./GameLink.tsx";
import { Icon } from "./Icon.tsx";

/** Shown once for each new highest rating, then the recap's quiet "New best" line is enough. */
export function NewBests({ accountId, ratings }: { accountId: number; ratings: RatingMove[] }) {
  const [closed, setClosed] = useState(false);
  const band = useRef<HTMLElement>(null);
  const bests = newBests(accountId, ratings);
  const name = bests.map(({ source, timeClass, peak }) => `${source}/${timeClass}/${peak.rating}`).join();
  useEffect(() => {
    if (!band.current) return;
    throwSquares(band.current, name);
    rememberBests(accountId, newBests(accountId, ratings));
  }, [accountId, ratings, name]);
  if (closed || bests.length === 0) return null;
  return (
    <section ref={band} className="new-bests" data-tone="lilac" aria-label="New best ratings">
      {bests.map(({ source, timeClass, peak }) => {
        const hundred = Math.floor(peak.rating / 100) * 100;
        return (
          <div key={`${source}/${timeClass}`}>
            <span className="new-bests-title"><Icon name="star" /> New best in {timeClassNames[timeClass].toLowerCase()} on {sourceNames[source]}</span>
            <strong><Count to={peak.rating} from={peak.before} name={`best-${source}-${timeClass}`} write={formatRating} /></strong>
            <p>{hundred > peak.before ? `Your first time reaching ${hundred}. ` : ""}Your old best was {peak.before}. <GameLink id={peak.gameId} door="peak" className="story-link">See the game</GameLink></p>
          </div>
        );
      })}
      <button type="button" className="btn bare icon-only" aria-label="Close" onClick={() => { closeBests(accountId, bests); setClosed(true); }}><Icon name="close" /></button>
    </section>
  );
}
