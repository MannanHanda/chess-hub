import { SMALL_SAMPLE, type GameFilter, type Piece, type PieceData, type PieceType } from "@chess-hub/shared";
import { replay } from "@chess-hub/shared/replay";
import { lazy, Suspense, useMemo, useState, type ComponentType } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { filterQuery } from "../../api.ts";
import { endingNames, formatDate, formatNumber, outcome, plural, signed, sourceNames, timeClassNames } from "../../format.ts";
import { Segments } from "../Bits.tsx";
import { BoardView } from "../BoardView.tsx";
import { HourChart, RatingChart } from "../Charts.tsx";
import { GameRow } from "../GameRow.tsx";
import { Icon } from "../Icon.tsx";
import { PlaceCard, usePlaceClock } from "../places/PlaceBits.tsx";
import { ratingKey } from "../RatingTile.tsx";
import { Score } from "../Score.tsx";
import { Bars, OpeningTable, WinsDrawsLosses } from "../StatBits.tsx";

// The map code is only fetched when an answer has a map in it.
const PlaceMap = lazy(() => import("../places/PlaceMap.tsx"));

const gamesPath = (filter: GameFilter) => `/games?${filterQuery(filter)}`;

function StatTiles({ tiles }: PieceData["stat_tiles"]) {
  return (
    <dl className="piece-tiles">
      {tiles.map((tile) => <div key={tile.label}><dt>{tile.label}</dt><dd>{tile.value}</dd><dd className="quiet">{tile.detail}</dd></div>)}
    </dl>
  );
}

function ResultsBar({ rows }: PieceData["results_bar"]) {
  return (
    <ul className="piece-rows">
      {rows.map((row) => {
        const inside = <><span className="piece-row-head"><strong>{row.label}</strong><span><Score value={row.score} games={row.games} /></span></span>{row.games > 0 && <WinsDrawsLosses row={row} />}</>;
        return <li key={row.label}>{row.filter && row.games > 0 ? <Link to={gamesPath(row.filter)} title="See these games">{inside}</Link> : <div>{inside}</div>}</li>;
      })}
    </ul>
  );
}

/** Several ratings mean several charts, one at a time. They are never drawn on one scale. */
function RatingPiece({ ratings }: PieceData["rating_chart"]) {
  const [picked, setPicked] = useState<string | null>(null);
  const rating = ratings.find((row) => ratingKey(row) === picked) ?? ratings[0];
  if (!rating) return null;
  const change = rating.periodChange.value;
  return (
    <>
      {ratings.length > 1 && (
        <div className="piece-pick"><Segments label="Rating" value={ratingKey(rating)} onChange={setPicked}
          options={ratings.map((row) => [ratingKey(row), `${timeClassNames[row.timeClass]}, ${sourceNames[row.source]}`] as const)} /></div>
      )}
      <dl className="facts">
        <div><dt>{timeClassNames[rating.timeClass]} on {sourceNames[rating.source]}</dt><dd>{rating.last.rating} <span className={change < 0 ? "down" : change > 0 ? "up" : "quiet"}>{signed(change)}</span></dd></div>
        <div><dt>Peak</dt><dd>{rating.peak.rating} <span className="quiet">{formatDate(rating.peak.at)}</span></dd></div>
        <div><dt>Rated games</dt><dd>{formatNumber(rating.games)}</dd></div>
      </dl>
      {rating.points.length > 1 ? <RatingChart rating={rating} /> : <p className="quiet">One day of games, so there's no line to draw yet.</p>}
    </>
  );
}

function OpeningPiece({ rows, filter }: PieceData["opening_table"]) {
  const sites = (["chesscom", "lichess"] as const).filter((site) => rows.some((row) => row.ratingChange[site] !== undefined));
  return <div className="piece-flush"><OpeningTable rows={rows} filter={filter} sites={sites} /></div>;
}

function TimeProfile({ use, byClock, losses, filter }: PieceData["time_profile"]) {
  const [picked, setPicked] = useState<string | null>(null);
  const shown = use.find((row) => row.timeClass === picked) ?? use[0];
  return (
    <div className="piece-stack">
      {losses.losses > 0 && (
        <section>
          <h4>How {plural(losses.losses, "loss")} ended</h4>
          <Bars rows={losses.endings.slice(0, 5).map((row) => ({ label: endingNames[row.ending], share: row.share, note: plural(row.games, "game") }))} />
          {losses.endings.some((row) => row.ending === "time") && <Link className="link" to={gamesPath({ ...filter, result: "loss", ending: "time" })}>See the games you lost on time</Link>}
        </section>
      )}
      <section>
        <h4>Results by time left after move 20</h4>
        <div className="bands">{byClock.map((band) => <div key={band.band}><span className="quiet">{band.band} left</span><p className="band-score"><Score value={band.score} games={band.games} /></p></div>)}</div>
      </section>
      {shown && (
        <section>
          <div className="piece-row-head"><h4>Share of your thinking time</h4>
            {use.length > 1 && <Segments label="Time control" value={shown.timeClass} options={use.map((row) => [row.timeClass, timeClassNames[row.timeClass]] as const)} onChange={setPicked} />}</div>
          <p className="quiet">Over {plural(shown.games, "game")}{shown.games < SMALL_SAMPLE && ", small sample"}</p>
          <Bars digits={1} rows={shown.blocks.map(({ block, share }) => ({ label: `Moves ${block}`, share }))} />
        </section>
      )}
    </div>
  );
}

function HourPiece({ rows, filter }: PieceData["hour_chart"]) {
  const go = useNavigate();
  return (
    <>
      <HourChart rows={rows} onPick={(hour) => void go(gamesPath({ ...filter, hour: String(hour) }))} />
      <p className="quiet">Click a bar to see its games. Pale bars have under {SMALL_SAMPLE}. Your own time zone.</p>
      {/* The same links as the bars, for anyone not using a mouse. */}
      <details>
        <summary>Show the numbers</summary>
        <ul className="hours">{rows.filter((row) => row.games > 0).map((row) => <li key={row.hour}><Link className="link" to={gamesPath({ ...filter, hour: String(row.hour) })}>{row.hour}:00</Link> <Score value={row.score} games={row.games} /></li>)}</ul>
      </details>
    </>
  );
}

function GameList({ games, total, filter }: PieceData["game_list"]) {
  return (
    <div className="piece-flush">
      <ul className="game-list">{games.map((game) => <GameRow key={game.id} game={game} />)}</ul>
      {total > games.length && <Link className="btn bare show-more" to={gamesPath(filter)}>See all {plural(total, "game")}</Link>}
    </div>
  );
}

function BoardPiece({ game, position }: PieceData["board"]) {
  const { pathname, search } = useLocation();
  const played = useMemo(() => replay(game.moves.map((move) => move.san), game.initialFen), [game]);
  const last = Math.max(0, played.fens.length - 1);
  const [at, setAt] = useState(Math.min(position, last));
  const fen = played.fens[at];
  return (
    <div className="piece-board">
      {fen && <BoardView id={`piece-${game.id}`} fen={fen} orientation={game.myColour} lastMove={played.squares[at - 1]} />}
      <div>
        <h4>{game.oppName} <span className="quiet">{game.oppRating}</span></h4>
        <p><span className="outcome" data-result={game.result ?? "none"}>{outcome(game)}</span> as {game.myColour === "white" ? "White" : "Black"}</p>
        <p className="quiet">{game.openingName ?? "No named opening"}<br />{timeClassNames[game.timeClass]} on {sourceNames[game.source]}, {formatDate(game.playedAt)}</p>
        <div className="piece-board-buttons">
          <button type="button" className="btn icon-only" aria-label="Previous move" disabled={at === 0} onClick={() => setAt(at - 1)}><Icon name="back" /></button>
          <span className="quiet num">{at} / {last}</span>
          <button type="button" className="btn icon-only" aria-label="Next move" disabled={at === last} onClick={() => setAt(at + 1)}><Icon name="next" /></button>
        </div>
        <Link className="btn" to={`/games/${game.id}?move=${at}`} state={{ from: pathname + search }}>Open the full board</Link>
      </div>
    </div>
  );
}

/** YouTube's own player, loaded only when asked for, so YouTube isn't told about people who don't press play. */
function Videos({ videos }: PieceData["videos"]) {
  const [playing, setPlaying] = useState<string | null>(null);
  return (
    <ul className="videos">
      {videos.map((video) => (
        <li key={video.youtubeId}>
          {playing === video.youtubeId
            ? <iframe src={`https://www.youtube-nocookie.com/embed/${video.youtubeId}?autoplay=1`} title={video.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
            : <button type="button" onClick={() => setPlaying(video.youtubeId)} aria-label={`Play ${video.title}`}><img src={`https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`} alt="" loading="lazy" /><span><Icon name="play" /></span></button>}
          <a href={`https://www.youtube.com/watch?v=${video.youtubeId}`} target="_blank" rel="noreferrer"><strong>{video.title}</strong></a>
          <span className="quiet">{video.channel} on YouTube</span>
        </li>
      ))}
    </ul>
  );
}

function MapPiece({ places }: PieceData["map"]) {
  const now = usePlaceClock();
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <>
      <Suspense fallback={<div className="place-map" />}><PlaceMap places={places} selected={selected} onSelect={setSelected} /></Suspense>
      <ul className="piece-places">{places.map((place) => <PlaceCard key={place.id} place={place} now={now} selected={place.id === selected} onSelect={setSelected} />)}</ul>
    </>
  );
}

const views: { [Type in PieceType]: ComponentType<PieceData[Type]> } = {
  stat_tiles: StatTiles, results_bar: ResultsBar, rating_chart: RatingPiece, opening_table: OpeningPiece, time_profile: TimeProfile,
  hour_chart: HourPiece, game_list: GameList, board: BoardPiece, videos: Videos, map: MapPiece,
};

/** Draws any piece. The type picks the component, and our server filled in the data. */
export function PieceView({ piece }: { piece: Piece }) {
  const View = views[piece.type] as ComponentType<Piece["data"]>;
  return <article className="panel piece" data-type={piece.type}><h3>{piece.title}</h3><View {...piece.data} /></article>;
}
