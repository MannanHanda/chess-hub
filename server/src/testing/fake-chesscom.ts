/** An invented Chess.com for tests. No real players and no network. */
export const API = "https://api.chess.com/pub";

interface FakeGame {
  id: string; endTime: number; colour?: "white" | "black"; mine?: string; theirs?: string; rating?: number;
  timeControl?: string; timeClass?: string; rules?: string; rated?: boolean; moves?: string; setup?: string;
}

export function fakeGame(game: FakeGame) {
  const me = { username: "TestPlayer", rating: game.rating ?? 1500, result: game.mine ?? "win" };
  const opponent = { username: "Opponent1", rating: 1490, result: game.theirs ?? "resigned" };
  const [white, black] = game.colour === "black" ? [opponent, me] : [me, opponent];
  const start = new Date((game.endTime - 60) * 1000).toISOString();
  const headers = [
    `[White "${white.username}"]`, `[Black "${black.username}"]`,
    `[UTCDate "${start.slice(0, 10).replaceAll("-", ".")}"]`, `[UTCTime "${start.slice(11, 19)}"]`,
    `[ECO "B12"]`, `[ECOUrl "https://www.chess.com/openings/Caro-Kann-Defense-Advance-Variation-3...c5"]`,
  ];
  const moves = game.moves ?? "1. e4 {[%clk 0:02:59.9]} 1... c6 {[%clk 0:02:58]} 2. d4 {[%clk 0:03:00.4]} 2... d5 {[%clk 0:02:55.5]} 1-0";
  return {
    url: `https://www.chess.com/game/live/${game.id}`, uuid: game.id, pgn: `${headers.join("\n")}\n\n${moves}\n`,
    time_control: game.timeControl ?? "180+2", end_time: game.endTime, rated: game.rated ?? true,
    time_class: game.timeClass ?? "blitz", rules: game.rules ?? "chess", initial_setup: game.setup ?? "", white, black,
  };
}

/** Months are named "2026/11". Answers 304 when the caller already has the newest copy. */
export function fakeChesscom(months: Record<string, unknown[]>) {
  const asked: string[] = [];
  const fakeFetch = (async (input, init) => {
    const url = String(input);
    asked.push(url);
    const player = `${API}/player/testplayer`;
    if (url === player) return Response.json({ username: "testplayer", url: "https://www.chess.com/member/TestPlayer" });
    if (url === `${player}/games/archives`) {
      return Response.json({ archives: Object.keys(months).sort().map((month) => `${player}/games/${month}`) });
    }
    const games = months[url.replace(`${player}/games/`, "")];
    if (!games) return Response.json({ code: 0 }, { status: 404 });
    const etag = `W/"${games.length}"`;
    if (new Headers(init?.headers).get("if-none-match") === etag) return new Response(null, { status: 304 });
    return Response.json({ games }, { headers: { etag } });
  }) as typeof fetch;
  return { fetch: fakeFetch, asked, months };
}
