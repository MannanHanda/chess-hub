# How Chess Hub fits together

Read this first if you are new. `DECISIONS.md` says why things are this way.

```mermaid
flowchart LR
  subgraph Browser
    Pages --> Hooks[api.ts hooks]
  end
  subgraph Server
    Routes --> Repos[Repositories]
    Routes --> Queue[(sync_jobs)]
    Runner --> Queue
    Runner --> Sources[GameSource adapters]
    Runner --> Repos
    Sources --> Polite[Polite client]
  end
  Hooks -- JSON --> Routes
  Repos --> DB[(SQLite)]
  Polite --> CC[Chess.com]
  Polite --> LI[Lichess]
```

## The layers, and the one rule for each

| Layer | Where | Rule |
| --- | --- | --- |
| Shared types | `shared/src/` | `zod` schemas both halves use, so they can't disagree about a message's shape |
| Stats | `shared/src/stats/` | Pure functions: same input, same answer. No database, no network |
| Routes | `server/src/*/routes.ts` | Check the input, ask who the user is, call something else |
| Repositories | `server/src/*/repository.ts` | The only code that contains SQL |
| Sources | `server/src/sources/` | The only code that knows Chess.com or Lichess exists. Each turns its site's data into an `ImportedGame` |
| Sync | `server/src/sync/` | Runs imports. Knows about steps and checkpoints, not about sites |
| Pages | `client/src/pages/` | Draw things. All fetching goes through `api.ts` |

`server/src/app.ts` connects them, and is handed the database and chess sites from outside. That is why tests can run the whole server against invented sites.

## What happens when you link an account

1. `POST /api/accounts` checks the player exists. A person is waiting, so this request goes ahead of background work.
2. A row goes into `sync_jobs` and the server answers `202` ("accepted") straight away.
3. The runner takes the job and asks the source for **steps**. For Chess.com a step is one month, newest first.
4. Each step's games, checkpoint and progress are saved in **one transaction**: all of it or none of it.
5. The page asks `GET /api/accounts` every second while a job is active, and redraws when more games arrive.

If the server stops half-way, the job goes back in the queue at the next start, and finished steps are skipped.

## Why importing twice is safe

- `UNIQUE (account_id, source_game_id)`: the database itself refuses a duplicate.
- Months that ended over two days ago are never asked for again.
- For the current month we send the saved **ETag** (the site's fingerprint of what we have). If nothing changed, the site answers `304` with no body.

## Growing it

What is already in place, and what to change when it stops being enough.

| When | Already there | Then do |
| --- | --- | --- |
| Many users | Every private row has `user_id`. Every route gets the user from `currentUser()` | Phase 7: make `currentUser()` read a sign-in session |
| Long game lists | Pages use a cursor, so page 200 costs the same as page 1 | Nothing |
| Many imports at once | A database queue with one lane per site. Claiming a job is a single statement | Run `runner.start()` in its own process. Keep **one** per site: the sites allow one request at a time, so more workers would not help |
| One huge account blocks others | Work is saved in small steps | Put a job back in the queue after N steps so accounts take turns |
| More than one server | Nothing important is kept in memory | Move from SQLite to Postgres. Only the repositories and `db/` hold SQL, though they would need to become `async` |
| A player with over 50,000 games | Stats are cached, and only worked out when asked for | Save each game's time totals as columns at import, so stats stop reading every move |
| A third chess site | The `GameSource` interface | Write one file and list it in `sources/index.ts` |

## The board

`GameBoard` is the only board in the app. It is given a game and a position, and asks its parent to change the position. `shared/src/replay.ts` works out every position once, when the game opens, so stepping is just picking from a list. It is a separate import (`@chess-hub/shared/replay`) so pages without a board don't download the chess rules.

The engine runs in a **Web Worker**, a second thread. The page's own thread is the one that draws and answers clicks. Stockfish would keep it busy for seconds at a time, and the page would freeze.

To check every saved game replays legally: `npx tsx server/src/testing/replay-all.ts` (about a minute for 13,000 games).

## The stats

`GET /api/stats` returns the whole page's numbers at once.

1. The repository loads the player's history as `StatGame` rows (cached).
2. `filterSql` picks the ids that match the filter.
3. `buildReport` in `shared/src/stats/report.ts` calls one small pure function per section. Reference B in `PLAN.md` defines each one.

In Phase 5 the AI will choose which of these results to show. It never does the sums.

To rebuild the opening names after Lichess updates its list, follow the note at the top of `server/src/openings/build.ts`, then raise `OPENINGS_VERSION`.
