/** An invented Lichess for tests. */
interface FakeGame { id: string; createdAt: number; [other: string]: unknown }

export function fakeLichessGame(game: Partial<FakeGame> & { id: string; createdAt: number }): FakeGame {
  return {
    rated: true, variant: "standard", speed: "blitz", lastMoveAt: game.createdAt + 200_000, status: "resign", winner: "white",
    players: {
      white: { user: { name: "TestPlayer", id: "testplayer" }, rating: 2000, ratingDiff: 6 },
      black: { user: { name: "Opponent2", id: "opponent2" }, rating: 1990, ratingDiff: -6 },
    },
    moves: "e4 c6 d4 d5", clocks: [18003, 18003, 17900, 17750, 17600], clock: { initial: 180, increment: 0 },
    pgn: '[Opening "Something Lichess Says"]\n\n1. e4 c6 2. d4 d5 1-0', ...game,
  };
}

/** Sends games in awkward chunks, as a real connection does. "failAfter" cuts it off once. */
export function fakeLichess(games: FakeGame[], options: { failAfter?: number } = {}) {
  const asked: URL[] = [];
  let failAfter = options.failAfter;
  const fakeFetch = (async (input, init) => {
    const url = new URL(String(input));
    asked.push(url);
    if (url.pathname === "/api/user/testplayer") return Response.json({ username: "TestPlayer", count: { all: games.length } });
    if (url.pathname === "/api/token") {
      return init?.method === "DELETE" ? new Response(null, { status: 204 }) : Response.json({ access_token: "invented-token" });
    }
    if (url.pathname === "/api/account") return Response.json({ username: "TestPlayer" });
    if (url.pathname.toLowerCase() !== "/api/games/user/testplayer") return Response.json({ error: "Not found" }, { status: 404 });

    const since = Number(url.searchParams.get("since") ?? 0);
    const until = Number(url.searchParams.get("until") ?? Infinity);
    const ascending = url.searchParams.get("sort") === "dateAsc";
    const page = games.filter((game) => game.createdAt >= since && game.createdAt <= until)
      .sort((a, b) => (ascending ? 1 : -1) * (a.createdAt - b.createdAt)).slice(0, Number(url.searchParams.get("max")));
    const bytes = new TextEncoder().encode(page.map((game) => JSON.stringify(game) + "\n").join(""));
    const size = 997;
    let sent = 0;
    const stop = failAfter === undefined ? Infinity : new TextEncoder().encode(page.slice(0, failAfter).map((game) => JSON.stringify(game) + "\n").join("")).length + 20;
    failAfter = undefined;
    return new Response(new ReadableStream<Uint8Array>({
      pull(stream) {
        if (sent >= stop) return stream.error(new Error("Connection lost"));
        if (sent >= bytes.length) return stream.close();
        stream.enqueue(bytes.slice(sent, sent + size));
        sent += size;
      },
    }));
  }) as typeof fetch;
  return { fetch: fakeFetch, asked, games };
}
