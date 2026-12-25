import type { Finding } from "@chess-hub/shared";
import { useEffect, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { useAccounts, useEvents, useMe } from "../api.ts";
import { Bones } from "../components/Bits.tsx";
import { FindingCard } from "../components/FindingCard.tsx";
import { Icon, type IconName } from "../components/Icon.tsx";
import { LinkForm } from "../components/LinkForm.tsx";
import { BoardEventRow } from "../components/PlayNext.tsx";
import { SignInButton } from "../components/SignIn.tsx";
import { StoryShow, type Screen } from "../components/StoryShow.tsx";
import { GameWindow, SceneWindow, TourDepth, useDepth } from "../components/TourStage.tsx";
import { Squares } from "../components/YearPictures.tsx";
import { later } from "../later.tsx";
import { opera } from "../opera.ts";
import { rememberTour } from "../tour.ts";

const board = <span className="bone board-square" />;
const Showcase = later(() => import("../components/Showcase.tsx"), board);
const TourPuzzle = later(() => import("../components/TourPuzzle.tsx"), board);

/** An invented player's results, always the same ones. The slide says they are an example. */
const exampleResults = (() => {
  let seed = 7;
  return Array.from({ length: 2400 }, () => {
    seed = (seed * 16807) % 2147483647;
    const chance = seed / 2147483647;
    return chance < 0.49 ? "w" : chance < 0.55 ? "d" : "l";
  }).join("");
})();
const exampleFinding: Finding = {
  kind: "clock", strength: 0, title: "Short of time after move 20",
  text: "An example: with under 10% of the time left after move 20 this player scores 31% (140 games), and 54% with more time than that (860 games).",
  compare: [{ label: "Score with under 10% left", share: 0.31, games: 140 }, { label: "Score with more", share: 0.54, games: 860 }],
};

/** "look" names the slides that need their own sizes, in story.css. */
const Split = ({ words, picture, look }: { words: ReactNode; picture: ReactNode; look?: "opening" | "puzzle" | "plate" }) => (
  <div className="tour-split" data-look={look}><div className="tour-words">{words}</div><div className="tour-picture">{picture}</div></div>
);

/**
 * What Chess Hub does, one slide at a time. It opens by itself on a first visit. Each slide shows something real, or
 * says it is an example. When the chat has a key, or the map has places people can visit, they deserve a slide here too.
 */
const screens: Screen[] = [
  { id: "hello", tone: "violet", wide: true, body: (next) => (
    <Split
      look="opening"
      words={<>
        <h1 className="story-big">Your whole chess life in one place</h1>
        <p className="story-lead">Chess Hub reads your games from Chess.com and Lichess, and tells you the story in them.</p>
        <button type="button" className="btn tour-begin" onClick={next}>Show me around <Icon name="next" /></button>
        <p className="tour-note">Not affiliated with Chess.com or Lichess.</p>
      </>}
      picture={<FamousGame />}
    />
  ) },
  { id: "games", tone: "ink", body: <>
    <ExampleWall />
    <div className="story-plate tour-plate">
      <h2 className="story-big">Every game you've played, one square each</h2>
      <p>Both sites and every year together. Press a square to open that game, play it through and check it with a chess engine.</p>
      <ul className="wall-key"><li data-result="win">Won</li><li data-result="draw">Drawn</li><li data-result="loss">Lost</li></ul>
      <p className="tour-note">These squares are an example. Yours will be your own games.</p>
    </div>
  </> },
  { id: "patterns", tone: "lilac", wide: true, body: (
    <Split
      words={<>
        <h2 className="story-big">See what stands out</h2>
        <p>We compare your openings, colours, clock and time of day, then show you the clearest gap in your results.</p>
        <p>Every percentage comes with the number of games behind it, so you know how much to trust it.</p>
      </>}
      picture={<><SceneWindow shape="wide" /><div className="panel"><FindingCard finding={exampleFinding} /><p className="tour-note">An example, not a real player.</p></div></>}
    />
  ) },
  { id: "again", tone: "plum", wide: true, body: (
    <Split
      look="puzzle"
      words={<>
        <h2 className="story-big">Get a second chance</h2>
        <p>We look for moments in your games where one move was clearly best and you played another. Then you try again.</p>
        <p>Here's one to try now, from Paul Morphy's most famous game, played in Paris in 1858.</p>
      </>}
      picture={<TourPuzzle />}
    />
  ) },
  { id: "play", tone: "violet", wide: true, body: (
    <Split
      look="plate"
      words={<>
        <h2 className="story-big">Then go and play</h2>
        <p>Home lists online tournaments that suit your rating, and the next events over the board in Scotland.</p>
      </>}
      picture={<NextEvents />}
    />
  ) },
  { id: "start", tone: "ink", body: <Start /> },
];

/** What the 3D scenes have to show. */
const script = { fens: opera.fens, moves: opera.squares, results: exampleResults };

export default function TourPage() {
  useEffect(rememberTour, []);
  return (
    <TourDepth script={script}>
      {({ ready, backdrop }) => <StoryShow title="Take the tour" screens={screens} controls="arrows" leave="Skip the tour" backdrop={backdrop} backdropReady={ready} />}
    </TourDepth>
  );
}

/** Each picture has a 3D version, drawn behind the slide, and a flat one for browsers that can't or shouldn't show it. */
function FamousGame() {
  if (useDepth().flat) return <Showcase />;
  const about = "Paul Morphy against the Duke of Brunswick and Count Isouard, Paris, 1858";
  return <figure className="showcase"><GameWindow label={`A famous game playing itself: ${about}`} /><figcaption className="quiet">{about}</figcaption></figure>;
}
function ExampleWall() { return useDepth().flat ? <Squares results={exampleResults} fill /> : null; }

function NextEvents() {
  const { data, error } = useEvents();
  if (!data && !error) return <Bones heights={[230]} label="Looking for events" />;
  if (!data || data.board.length === 0) return <p className="panel">Nothing is listed right now. New events appear here as Chess Scotland adds them.</p>;
  return (
    <div className="panel flush">
      <div className="panel-head"><h3>Coming up over the board</h3><span className="site">Scotland</span></div>
      <ul>{data.board.slice(0, 3).map((event) => <BoardEventRow key={event.url} event={event} />)}</ul>
    </div>
  );
}

const starts: { to: string; icon: IconName; question: string; about: string }[] = [
  { to: "/", icon: "home", question: "What happened since I was last here?", about: "Your newest games, and where your ratings went" },
  { to: "/stats", icon: "stats", question: "Where do I win and lose points?", about: "Openings, losses, time and habits" },
  { to: "/puzzles", icon: "again", question: "Can I find the moves I missed?", about: "Puzzles from your own games" },
  { to: "/games", icon: "games", question: "Where's that game I'm thinking of?", about: "Every game, filtered by opening, result, date and more" },
];

/** Newcomers give a username. Anyone who already has games here picks where to go. */
function Start() {
  const me = useMe().data;
  const accounts = useAccounts().data;
  const navigate = useNavigate();
  if (accounts && accounts.length > 0) {
    return (
      <>
        <h2 className="story-big">What do you want to find out?</h2>
        <ul className="tour-starts">
          {starts.map(({ to, icon, question, about }) => <li key={to}><Link to={to}><Icon name={icon} /><span><strong>{question}</strong>{about}</span><Icon name="next" /></Link></li>)}
        </ul>
      </>
    );
  }
  return (
    <>
      <h2 className="story-big">Start with your username</h2>
      <p>We'll fetch your games, newest first, and your story starts as soon as they arrive.</p>
      <LinkForm onLinked={() => void navigate("/")} />
      {me?.signedIn === false && <div className="been-here">Been here before? <SignInButton /></div>}
    </>
  );
}
