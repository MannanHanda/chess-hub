import type { GameSummary } from "@chess-hub/shared";
import { endingNames, formatTime, resultWords, sourceNames, timeClassNames, timeControl } from "../format.ts";
import { GameLink } from "./GameLink.tsx";

/** One game as one big link. The opponent, result and opening matter most, so they lead. */
export function GameRow({ game, move }: { game: GameSummary; /** Opens it after this many moves. */ move?: number }) {
  return (
    <li>
      <GameLink id={game.id} door="row" className="game-row" {...(move !== undefined && { move })}>
        <span className="game-mark" data-result={game.result ?? "none"} aria-hidden="true" />
        <span className="game-who">
          <span><span className="piece-colour" data-colour={game.myColour} title={`You played ${game.myColour}`} /> <strong>{game.oppName}</strong> <span className="quiet">{game.oppRating}</span></span>
          <span className="quiet">
            <span className="outcome" data-result={game.result ?? "none"}>{game.result ? resultWords[game.result] : "No result"}</span>
            {game.result && ` by ${endingNames[game.ending]}`}
            <span className="sr"> as {game.myColour}</span>
          </span>
        </span>
        <span className="game-opening">{game.variant === "standard" ? (game.openingName ?? "No named opening") : `Variant: ${game.variant}`}</span>
        <span className="game-time quiet">{timeClassNames[game.timeClass]} {timeControl(game)}{!game.rated && ", unrated"}</span>
        <span className="game-site"><span className="site">{sourceNames[game.source]}</span></span>
        <span className="game-rating"><strong className="num" title="Your rating"><span className="sr">Your rating </span>{game.myRating ?? "–"}</strong><span className="quiet num">{formatTime(game.playedAt)}</span></span>
      </GameLink>
    </li>
  );
}
