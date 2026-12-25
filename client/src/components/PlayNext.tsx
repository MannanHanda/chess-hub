import type { BoardEvent, OnlineEvent } from "@chess-hub/shared";
import { Link } from "react-router";
import { useTournaments } from "../api.ts";
import { formatDate, formatNumber, formatSoon, plural, timeClassNames, timeControl } from "../format.ts";
import { Bones, Chapter } from "./Bits.tsx";
import { Icon } from "./Icon.tsx";

/** Tournaments to enter: a few starting soon online, and the next ones over the board. */
export function PlayNext() {
  const { data, error } = useTournaments();
  if (error) return null; // extra to the page, so a failure shouldn't shout
  return (
    <Chapter title="Where to play next" line="Tournaments you could enter, online and over the board.">
      {!data ? <Bones heights={[260]} label="Looking for tournaments" /> : (
        <div className="play-next">
          <div className="panel flush">
            <div className="panel-head"><h3>Online</h3><span className="site">Lichess</span></div>
            {data.online === null ? <p className="quiet play-note">Lichess isn't answering right now.</p>
              : data.online.length === 0 ? <p className="quiet play-note">Nothing suits you in the next few hours.</p>
              : <ul>{data.online.map((event) => <Online key={event.id} event={event} />)}</ul>}
            <p className="play-foot">
              <a className="link" href="https://lichess.org/tournament" target="_blank" rel="noreferrer">All on Lichess</a>
              <a className="link" href="https://www.chess.com/tournaments" target="_blank" rel="noreferrer">Tournaments on Chess.com</a>
            </p>
          </div>
          <div className="panel flush">
            <div className="panel-head"><h3>Over the board</h3><span className="site">Scotland</span></div>
            {data.board.length === 0 ? <p className="quiet play-note">We don't know of any coming up.</p> : <ul>{data.board.slice(0, 5).map((event) => <BoardEventRow key={event.url} event={event} />)}</ul>}
            <p className="play-foot">
              <a className="link" href="https://www.chessscotland.com/calendar/" target="_blank" rel="noreferrer">Chess Scotland's calendar</a>
              <Link className="link" to="/places">Clubs near you</Link>
            </p>
            <p className="quiet play-note">Dates read from the calendar on {formatDate(Date.parse(data.boardRead))}. Check them before you travel.</p>
          </div>
        </div>
      )}
    </Chapter>
  );
}

function Online({ event }: { event: OnlineEvent }) {
  const started = event.startsAt <= Date.now();
  return (
    <li>
      <a className="play-row" href={event.url} target="_blank" rel="noreferrer">
        <span className="play-when" data-now={started}>{started ? "On now" : formatSoon(event.startsAt)}</span>
        <span className="play-what">
          <strong>{event.name}</strong>
          <span className="quiet">{timeClassNames[event.timeClass]} {timeControl(event)}, {started ? `ends ${formatSoon(event.finishesAt)}` : `lasts ${plural(Math.round((event.finishesAt - event.startsAt) / 60_000), "minute")}`}{event.players > 0 && `, ${formatNumber(event.players)} joined`}</span>
          {event.gamesNeeded > 0 && <span className="quiet">You need {plural(event.gamesNeeded, `more rated ${event.timeClass} game`)} on Lichess first</span>}
        </span>
        <Icon name="out" />
      </a>
    </li>
  );
}

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const span = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export function BoardEventRow({ event }: { event: BoardEvent }) {
  const from = new Date(event.from);
  return (
    <li>
      <a className="play-row" href={event.url} target="_blank" rel="noreferrer">
        <span className="play-day" aria-hidden="true"><strong>{day.format(from)}</strong>{month.format(from)}</span>
        <span className="play-what">
          <strong>{event.name}</strong>
          <span className="quiet">{event.from === event.to ? span.format(from) : span.formatRange(from, new Date(event.to))}. {event.pace}{event.adultsOnly && ". Adults only"}</span>
        </span>
        <Icon name="out" />
      </a>
    </li>
  );
}
