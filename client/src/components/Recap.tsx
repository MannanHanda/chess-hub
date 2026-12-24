import type { Home } from "@chess-hub/shared";
import { formatDay, formatRating, resultWords, signed, sourceNames, timeClassNames } from "../format.ts";
import { Count } from "./Count.tsx";
import { GameLink } from "./GameLink.tsx";
import { Icon } from "./Icon.tsx";
import { ResultBar } from "./Score.tsx";

/** What happened since the last visit, or on the last day of play when nothing is new. */
export function Recap({ recap }: { recap: NonNullable<Home["recap"]> }) {
  const { games, wins, draws, losses, results, ratings } = recap;
  return (
    <section className="panel recap" aria-label="What's new">
      <span className="quiet">{recap.kind === "new" ? "Since you were last here" : `The last day you played: ${formatDay(recap.to).replace(/^(To|Yester)day$/, (word) => word.toLowerCase())}`}</span>
      <h2><Count to={games} name="recap" /> {recap.kind === "new" && "new "}{games === 1 ? "game" : "games"}</h2>
      <div className="recap-results">
        <p><strong>{wins}</strong> won, <strong>{draws}</strong> drawn, <strong>{losses}</strong> lost</p>
        <ResultBar wins={wins} draws={draws} losses={losses} />
      </div>
      <ol className="recap-strip" aria-label="Each game, oldest first">
        {results.map(({ id, result }, index) => (
          <li key={id} style={{ animationDelay: `${index * 8}ms` }}><GameLink id={id} door="strip" data-result={result} aria-label={`Game ${index + 1}: ${resultWords[result]}`} title={resultWords[result]} /></li>
        ))}
      </ol>
      {games > results.length && <p className="quiet">Showing the latest {results.length}.</p>}
      {ratings.length > 0 && (
        <ul className="rating-moves">
          {ratings.map((move) => (
            <li key={`${move.source}/${move.timeClass}`}>
              <span><strong>{timeClassNames[move.timeClass]}</strong> <span className="site">{sourceNames[move.source]}</span></span>
              <span className="num">
                {move.before !== null && <><span className="quiet">{move.before}</span> <Icon name="arrow" /> </>}<strong><Count to={move.after} from={move.before ?? move.after} name={`recap-${move.source}-${move.timeClass}`} write={formatRating} /></strong>{" "}
                {move.before !== null && <span className={move.after > move.before ? "up" : move.after < move.before ? "down" : "quiet"}>{signed(move.after - move.before)}</span>}
              </span>
              {move.peak !== null && <span className="new-best"><Icon name="star" /> New best, {move.peak.rating}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
