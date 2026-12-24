import type { GameDetail, HourRow, Piece } from "@chess-hub/shared";
import { PieceView } from "../components/pieces/PieceView.tsx";

/** Every piece with made-up data, for working on their looks. Only exists while developing. */
const day = 86_400_000;
const start = Date.UTC(2026, 8, 1);
const recipe = (type: Piece["type"]) => ({ type, tool: "get_overview", input: {} });
const tally = (wins: number, draws: number, losses: number) => {
  const games = wins + draws + losses;
  return { games, wins, draws, losses, score: games === 0 ? null : (wins + draws / 2) / games };
};
const points = Array.from({ length: 60 }, (_, index) => ({ at: start + index * day, rating: Math.round(1500 + index * 1.6 + Math.sin(index / 3) * 22) }));
const peak = points.reduce((best, point) => (point.rating > best.rating ? point : best));
const sans = "e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#".split(" ");
const game: GameDetail = {
  id: 1, source: "lichess", url: null, playedAt: start, timeClass: "blitz", baseSeconds: 180, incrementSeconds: 2, rated: true, variant: "standard",
  myColour: "white", myName: "Example", myRating: 1500, oppName: "Test_Opponent", oppRating: 1480, result: "win", ending: "checkmate",
  openingName: "Bishop's Opening", eco: "C23", plyCount: sans.length, initialFen: null,
  moves: sans.map((san, index) => ({ ply: index + 1, san, clockMs: 180_000 - index * 1500, spentMs: 1500 })),
};
const hours: HourRow[] = Array.from({ length: 24 }, (_, hour) => ({ hour, ...(hour < 8 ? tally(0, 0, 0) : tally(12 + (hour % 5) * 3, 2, hour === 8 ? 1 : 16)) }));

const pieces: Piece[] = [
  { type: "stat_tiles", title: "Stat tiles", recipe: recipe("stat_tiles"), data: { tiles: [{ label: "Score", value: "54%", detail: "of 240 games" }, { label: "Bullet on Lichess", value: "1595", detail: "+41 in this period" }] } },
  { type: "results_bar", title: "Results bar", recipe: recipe("results_bar"), data: { rows: [{ label: "As White", ...tally(70, 8, 42), filter: { colour: "white" } }, { label: "As Black", ...tally(6, 1, 9), filter: { colour: "black" } }] } },
  { type: "rating_chart", title: "Rating chart", recipe: recipe("rating_chart"), data: { ratings: [{ accountId: 1, source: "lichess", timeClass: "bullet", games: 312, first: points[0]!, last: points.at(-1)!, change: points.at(-1)!.rating - points[0]!.rating, periodChange: { value: points.at(-1)!.rating - points[0]!.rating, from: "first" }, peak, bestMonth: null, points }] } },
  { type: "board", title: "Board", recipe: recipe("board"), data: { game, position: sans.length } },
  { type: "opening_table", title: "Opening table", recipe: recipe("opening_table"), data: { filter: {}, rows: [
    { name: "Caro-Kann Defense", colour: "black", ...tally(34, 4, 22), score: 0.6, ratingChange: { lichess: 28 } }, { name: "Italian Game", colour: "white", ...tally(8, 0, 9), score: 8 / 17, ratingChange: { lichess: -12 } },
  ] } },
  { type: "time_profile", title: "Time profile", recipe: recipe("time_profile"), data: {
    filter: {}, use: [{ timeClass: "blitz", games: 180, byMove: [], blocks: [{ block: "1 to 10", share: 0.21 }, { block: "11 to 20", share: 0.38 }, { block: "21 to 30", share: 0.25 }, { block: "31 to 40", share: 0.11 }, { block: "41 and over", share: 0.05 }] }],
    byClock: [{ band: "Under 10%", ...tally(9, 1, 31) }, { band: "10 to 25%", ...tally(22, 3, 28) }, { band: "25 to 50%", ...tally(40, 3, 30) }, { band: "Over 50%", ...tally(5, 0, 8) }],
    losses: { losses: 97, endings: [{ ending: "resignation", games: 44, share: 44 / 97 }, { ending: "time", games: 35, share: 35 / 97 }, { ending: "checkmate", games: 18, share: 18 / 97 }] },
  } },
  { type: "hour_chart", title: "Hour chart", recipe: recipe("hour_chart"), data: { filter: {}, rows: hours } },
  { type: "game_list", title: "Game list", recipe: recipe("game_list"), data: { games: [game, { ...game, id: 2, result: "loss", ending: "time", myColour: "black" }], total: 14, filter: {} } },
  { type: "videos", title: "Video cards", recipe: recipe("videos"), data: { videos: [
    { youtubeId: "HvER2idtW6M", title: "Learn the Caro-Kann in 15 Minutes", channel: "Remote Chess Academy", openingName: "Caro-Kann Defense", source: "picked" },
    { youtubeId: "qP_jVuPc3QU", title: "Play the Caro-Kann!", channel: "Saint Louis Chess Club", openingName: "Caro-Kann Defense", source: "picked" },
  ] } },
  { type: "map", title: "Map", recipe: recipe("map"), data: { places: [
    { id: 1, name: "Example Chess Club", kind: "club", lat: 55.8607, lng: -4.2514, address: "1 Example Street, Glasgow", website: "", suits: "Anyone", notes: "", beginners: true, boards: true, style: "both", status: "live", source: "Made up", lastChecked: "2026-12-24", closures: [], sessions: [{ weekday: 2, start: "19:00", end: "22:00", cost: "Free", level: "", termTimeOnly: false }] },
    { id: 2, name: "Example Cafe", kind: "social", lat: 55.8721, lng: -4.2882, address: "2 Example Road, Glasgow", website: "", suits: "Anyone", notes: "", beginners: null, boards: null, style: "casual", status: "live", source: "Made up", lastChecked: "2026-06-01", closures: [], sessions: [] },
  ] } },
];

export default function DevPiecesPage() {
  return (
    <main className="page">
      <header className="page-head"><div><h1>Pieces</h1><p>Everything the chat can draw, with made-up data. The links go to your real games.</p></div></header>
      <div className="pieces">{pieces.map((piece) => <PieceView key={piece.type} piece={piece} />)}</div>
    </main>
  );
}
