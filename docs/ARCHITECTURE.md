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
    Routes --> Login[Lichess login] --> Polite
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
5. The page asks `GET /api/accounts` every second while a job is active. Everything else is asked for again each time the number of games doubles, and at the end. One place decides that: `useFreshGames` in `client/src/api.ts`.

If the server stops half-way, the job goes back in the queue at the next start, and finished steps are skipped.

## Why importing twice is safe

- `UNIQUE (account_id, source_game_id)`: the database itself refuses a duplicate.
- Months that ended over two days ago are never asked for again.
- For the current month we send the saved **ETag** (the site's fingerprint of what we have). If nothing changed, the site answers `304` with no body.

## Growing it

What is already in place, and what to change when it stops being enough.

| When | Already there | Then do |
| --- | --- | --- |
| Many users | Every private row has `user_id`. Every route gets the user from `currentUser()`, which reads the sign-in session | Nothing |
| Long game lists | Pages use a cursor, so page 200 costs the same as page 1 | Nothing |
| Many imports at once | A database queue with one lane per site. Claiming a job is a single statement | Run `runner.start()` in its own process. Keep **one** per site: the sites allow one request at a time, so more workers would not help |
| One huge account blocks others | Work is saved in small steps | Put a job back in the queue after N steps so accounts take turns |
| More than one server | Only rate limit counts and the stats cache are kept in memory | Move from SQLite to Postgres. Only the repositories and `db/` hold SQL, though they would need to become `async` |
| Imports use a whole processor core | Replaying is quick (decision 92) and pauses between games so pages still load | Do the replaying in a worker thread, or run the importer as its own process |
| Many people opening Stats at once | Heavy requests go one by one and quick ones slip in between (`takeTurns` in `server/src/http/turns.ts`). Histories stay in memory up to 150,000 games in total, about 110 MB | Raise `GAMES_IN_MEMORY` if the server has more memory |
| Comparing moves for a player with over 100,000 games | About 1.7 seconds, once after new games, then from memory. It waits in line with the other heavy pages | Keep running totals for each position and move, and add to them as games arrive |
| A player with over 100,000 games | Stats are cached. Each game's row holds its own move times and final position, so nothing reads every move | Work the stats out in a worker thread, so nobody else waits |
| The file gets too big | About 3 KB a game. The original text is squashed and in its own table, `game_texts` | Keep the text somewhere cheaper. Only the data download reads it |
| A third chess site | The `GameSource` interface | Write one file and list it in `sources/index.ts` |

Measured on a laptop on 24 December 2026, with a copy of the real database made ten times bigger. "Before" is before migration 013. The server will be slower.

| | 13,456 games | 134,560 games, before | 134,560 games, now |
| --- | --- | --- | --- |
| File | 38 MB | 690 MB | 380 MB |
| Read the whole history, once after new games | 0.2 s | 3.0 s | 1.2 s |
| First Stats page after that | 0.1 s | 4.5 s | 1.1 s |
| Stats for one site | 0.1 s | 5.0 s | 1.3 s |
| Stats for one time control | 0.04 s | 1.4 s | 0.4 s |

Measured on 25 December 2026, before and after decisions 93 and 94, on a copy of the real database with 13,314 games:

| | Before | Now |
| --- | --- | --- |
| Longest wait for others while an account is removed | 1.3 s | 0.1 s |
| Longest wait for others while someone downloads their data | 0.9 s | 0.1 s |
| Longest wait for others while 20 stats filters are worked out | 1.4 s | 0.2 s |
| Ten players with 13,000 games each come back to Home together | 3.7 s | 0.3 s |

Removing an account takes longer in total: about 3 seconds instead of 1.3.

There is one process and it does one thing at a time. While it adds up one huge history, everybody else waits: about a second for a player with 130,000 games.

## The board

`BoardView` draws a position, and every board in the app goes through it, except the light picture beside the wall. `GameBoard` adds the clocks, moves, time strip and engine around it. It is given a game and a position, and asks its parent to change the position. `shared/src/replay.ts` works out every position once, when the game opens, so stepping is just picking from a list. It is a separate import (`@chess-hub/shared/replay`) so pages without a board don't download the chess rules.

The engine runs in a **Web Worker**, a second thread. The page's own thread is the one that draws and answers clicks. Stockfish would keep it busy for seconds at a time, and the page would freeze.

To check every saved game replays legally, and that the quick replay used for imports agrees with chess.js: `npx tsx server/src/testing/replay-all.ts` (a minute or two for 13,000 games).

## The look

`client/src/styles/` has one file per area. `theme.css` holds every colour, gap, text size and speed as a named variable, for light and dark together. The other files only use those names, so a new colour scheme is a change to one file. `base.css` has the shared pieces (buttons, panels, switches, empty and loading states), and `shell.css` has the menu, which sits at the side on a computer and at the bottom on a phone.

All charts are in `components/Charts.tsx`. The rating chart accepts exactly one rating, so two sites can't end up on one chart by accident.

Search opens over any page with Ctrl+K. `client/src/components/Search.tsx` draws it, and `GET /api/games/search?q=` answers from `search` in `server/src/games/repository.ts`. A result is only a link with a filter in it, such as `/games?opponent=`, so the pages it opens needed no changes. `client/src/celebrate.ts` decides when a new best rating is news.

Puzzles are found in the browser. `client/src/puzzleFinder.ts` asks our server which games to check, and goes through them with Stockfish while the page is open. It sends back only the move number and the engine's line. `server/src/puzzles/repository.ts` rebuilds each puzzle from our own copy of the game, saves it, and decides when it is due. The rules for a fair puzzle are in `shared/src/puzzles.ts`. They are handed the engine as a function, so the tests can pretend to be it. `client/src/engine.ts` is the one place that talks to Stockfish, for puzzles, for "Check with engine", and for the bar beside a board (`EvalBar`). The server never runs an engine.

Moving between pages has three helpers. `GameLink.tsx` is how every page links to a game, `gameDoor.ts` makes the board grow out of it, and `scrollMemory.ts` puts you back where you were. A new link to a game should use `GameLink`, with a `door` name that is unique to that spot on the page.

## Home

`client/src/pages/HomePage.tsx` tells one story in a fixed order: what happened, what stands out, a second chance, your whole story, where to play next. Each part is a `Chapter` (in `Bits.tsx`): a heading, one sentence on why it is here, then the thing itself. `client/src/homeStory.ts` writes the sentences that change with the player. Something new on Home should join a chapter, not add a loose panel. Linked accounts are managed on `/account`.

The answers come from `server/src/home/routes.ts`, each loaded on its own so a slow one doesn't hold up the rest:

- `GET /api/home?since=`: the recap and the best wins, worked out by `recap` and `bestWins` in `shared/src/stats/recap.ts`. It uses the same cached history as the stats. `client/src/lastVisit.ts` remembers `since`.
- `GET /api/home/wall`: every game in three short lists. `client/src/components/GameWall.tsx` paints them, and `client/src/wallLayout.ts` works out which square is where.
- `GET /api/home/wall/games?ids=`: up to 400 of those games with their final positions. The wall fetches them in blocks, ahead of the pointer, and `WallPanel.tsx` shows one.
- `GET /api/home/year/:year`: one year's facts, from `yearStory` in `shared/src/stats/year.ts`. `client/src/pages/YearPage.tsx` turns them into full screens, and the address remembers which one you are on.
- `GET /api/home/tournaments`: `server/src/tournaments/lichess-arenas.ts` asks Lichess, and `board-events.ts` is the list typed in by hand. When you update that list, change the date at the top of the file too.

## The tour

`client/src/pages/TourPage.tsx` is the list of slides, at `/tour`. Home sends a visitor there once, the first time they open the app signed out, and `client/src/tour.ts` remembers it in the browser. `StoryShow.tsx` runs the slideshow (buttons, keys, swipes) for both the tour, with an arrow at each side, and the year story, with a bar along the bottom. The board and the puzzle use one famous game, in `client/src/opera.ts`. `GET /api/events` gives the over-the-board events to anyone, because visitors aren't signed in yet.

Behind the slides is one 3D canvas, in `client/src/stage/`:

| File | What it does |
| --- | --- |
| `stage.ts` | Owns the canvas. Knows which scene goes with which slide, draws both while a page turns, and lowers the sharpness if the machine can't keep up |
| `views.ts` | The six scenes: the game, the sea of blocks, the chess clock and its gears, the puzzle, the flight through a hall of games, and the fresh set |
| `board.ts` | A 3D board that can play from any position to any other, mark squares, and say which square the pointer is over |
| `pieces.ts` | The chess set, made of code, so there are no model files to download |
| `men.ts` | Works out which pieces moved between two positions, and follows each piece through a whole game. Plain functions with tests |
| `motion.ts` | Everything that is on its way somewhere |

`components/TourStage.tsx` joins the two worlds: it decides between 3D and flat, fetches the 3D code, and turns presses on the puzzle into moves. A slide says where its scene goes with an empty box, and the camera lines the scene up with that box.

## The stats

`GET /api/stats` returns the whole page's numbers at once.

1. The repository loads the player's history as `StatGame` rows (cached).
2. `filterSql` picks the ids that match the filter.
3. `buildReport` in `shared/src/stats/report.ts` calls one small pure function per section. Reference B in `PLAN.md` defines each one.

In Phase 5 the AI will choose which of these results to show. It never does the sums.

To rebuild the opening names after Lichess updates its list, follow the note at the top of `server/src/openings/build.ts`, then raise `OPENINGS_VERSION`.

## Positions you've had before

```
a game arrives -> played through once -> its first 31 positions -> a fingerprint of each -> game_positions
a board asks   -> play the line -> fingerprint of the last position -> one short stretch of game_positions
```

- **What is kept.** One row for each early position of each game: the position, what was played next, your colour and the result. Two orders of moves that reach the same position give the same fingerprint, so they are counted together. `server/src/openings/positions.ts` makes the fingerprint and `server/src/positions/repository.ts` asks the questions.
- **Why it is quick.** The table is sorted by account and then position, so everything about one position sits together on disk. The colour and result are copied in, so most answers never open the games.
- **Three questions.** `GET /api/positions?line=e4.c5` for the Openings page, `/api/positions/game/:id` for the panel beside a game, and `/api/positions/choices` for the comparisons.
- **Older games** are gone through at the next start by `replayOldGames`, the same way opening names are. Until it finishes, answers carry `waiting`, and the page says so.
- **To change what is kept,** add a migration that empties `game_positions` and raise `OPENINGS_VERSION`.
- **Left out:** variants, games without a result, and games that began from a set-up position. So Stats can count a game or two more.

Measured on a laptop on 25 December 2026, on a copy of the real database. The larger one repeats the same games ten times, so its positions come up far more often than a real player's would.

| | 13,314 games | 133,140 games |
| --- | --- | --- |
| Rows, and what they add to the file | 395,000, 11 MB | 3,950,000 |
| The starting position | 5 ms | 62 ms |
| A rare position | 1 ms | 3 ms |
| The panel beside a game | 16 ms | 101 ms |
| Comparing every pair of moves, once after new games | 0.2 s | 1.7 s |
| Going through older games once, in the background | 13 s | not measured |

## Two sites, one interface

`GameSource` in `server/src/sources/types.ts` asks two things of a site: `findPlayer` and `sync`. The runner, database, stats and pages only ever see `ImportedGame`. The differences are hidden inside each file:

| | Chess.com | Lichess |
| --- | --- | --- |
| Comes as | One JSON file per month | A stream, one game per line |
| Knows what's new by | ETag and finished months | The time the last game began |
| Rating given | After the game | Before it, plus the change. We add them |
| Clock given | In the PGN text | A list, in hundredths of a second |
| Draw type | Named | Mostly just "draw", so we look at the final position |

To add a third site, write one file with those two functions, add its name to `sourceSchema` in `shared/src/games.ts`, and list it in `server/src/sources/index.ts`. TypeScript then points at every place that still needs its name.

## Logging in with Lichess

The steps are written out at the top of `server/src/auth/lichess.ts`. Unfinished attempts are kept in the database, not in memory, so it still works with more than one server.

## The chat

```
browser            our server                                  Claude
question  ----->   count it against today's limit
                   question + tool list            ----->      "run get_openings for Owen's Defence"
                   run it with the stats service   ----->      reads the numbers and result id "r1"
                                                   <-----      show_pieces: a sentence, "opening_table from r1"
                   check every number in the sentence
                   fill the table in from r1
pieces    <-----   one JSON object per line
```

- **The AI never sends a figure to draw.** It names a type and a result. `makePiece` in `server/src/chat/service.ts` puts in the data our own code worked out.
- **Its words are checked too.** `server/src/chat/number-check.ts` collects every number the tools returned and refuses a sentence with any other.
- **Same numbers as the Stats page.** The tools in `server/src/chat/tools.ts` and the page both ask `server/src/stats/service.ts`, and share its cache.
- **Shapes live in one place.** `shared/src/pieces.ts` describes every piece. The server and browser both check against it.
- **To add a piece:** add its shape there, its component in `PieceView.tsx`, and let a tool return it. TypeScript points at what is missing. `/dev/pieces` shows them all with made-up data.
- **To add a tool:** add it to `dataTools`. The chat, dashboards and tests pick it up from there. Phase 6 added `find_places` this way.
- **Outside text is only data.** Usernames and video titles could contain instructions. The tools can only read this one player's games, so the worst a trick could do is a strange sentence.
- **What leaves the computer:** the question, the results that answer it, and the usernames in any games looked up go to Anthropic. A video topic goes to YouTube. The player's email never does.

`npm run chat:test` asks 30 questions about your own games and marks them. Add `-- --no-ai` to check the right answers for free.

## The map of places

- **Rules:** `shared/src/places.ts` decides what is on tonight, when a closed place opens again, and what is out of date. It is pure and takes the time as an input, so tests can pick any day.
- **Storage:** `server/src/places/repository.ts`. A place has weekly nights (`place_sessions`) and closed days (`place_closures`).
- **Life of a place:** draft, then confirmed and live, then perhaps closed for good. `npm run places:drafts` adds the starters in `server/src/places/starters.ts` as drafts, and is safe to run twice.
- **Chat:** `find_places` only ever sees live places.
- **Map:** MapLibre in `client/src/components/places/PlaceMap.tsx`, loaded only on pages with a map. `mapStyle.ts` draws it in our colours from OpenFreeMap's tiles, so OpenFreeMap sees a visitor's internet address, as with any embedded map.

## Who is asking

```
request -> safeHeaders, sameSiteOnly   another website can't change anything
        -> identify                    reads the session cookie, finds or makes the user
        -> limits.everything           300 a minute per person. Chat, linking and others are stricter
        -> requireSignIn               401, unless the address is on a short open list
        -> the route                   currentUser(request) gives the user, and every query uses its id
```

- **Two tables of people.** `auth_users` belongs to Better Auth. `users` is ours, joined by `users.auth_id`. The rest of the app only knows ours, so changing the library would touch one file, `server/src/auth/sign-in.ts`.
- **On your own computer** there is no Google key and so no sign-in: everyone is the one local user, and the owner. The server refuses to start like that on a public address.
- **The owner** is whoever signs in with `OWNER_EMAIL`, as checked by Google. Their first sign-in takes over the local user's games.
- **Adding a table with private data:** give it `user_id ... REFERENCES users(id) ON DELETE CASCADE`, and add it to the download in `server/src/me/routes.ts` and to the privacy page. A test checks that deleting someone empties every table with a `user_id`.

## Where the data lives, and what a restart does

Everything is in one SQLite file. On a host it must be on a permanent disk, or every restart would wipe it. A restart loses only what is in memory: rate limit counts, cached stats and Lichess's tournament list. Sessions, the import queue and its checkpoints are in the file, so people stay signed in and imports carry on.

`server/src/ops/housekeeping.ts` looks once an hour. It makes the day's backup, and throws away questions after 90 days, visits after 180 and errors after 30. The privacy page repeats those numbers, so change both together.

## Known limits

- Backups only leave the server once `BACKUP_CONTAINER_URL` is set. Until then they protect against mistakes, not a lost disk.
- Going back to an older version keeps the newer database. That works while migrations only add things. One that removes something needs a restore as well.
- Putting a new version live takes the site down for a few seconds.
- Restoring an old backup brings back anyone who deleted their account since. Delete them again before opening the site.
- While the Google project is in testing, only the test users listed there can sign in. Publish it in the Google console before inviting anyone.

- A group that meets every second week has no night listed, because we can't yet say which weeks.
- OpenFreeMap doesn't promise to be up. If it's down the map is blank, and the list still works.

- Openings remembers the first 15 moves of a game. Deeper than that, almost no position ever comes up twice.
- The allowance for luck covers one list. Someone who tries ten filters is looking at ten lists, and one of them may flatter a move.
- The number check can't tell that a true number was used about the wrong thing. The chart beside it can.
- An opening outside a player's 200 most played exact lines can't be asked about by its exact name.
- The daily question limit is per user. The monthly spending cap must be set in the Claude Console.

- Lichess finds games by when they **began**. A daily game that began over three days before the last sync and ended after it is missed until the account is removed and added again.
- The queue for each site assumes one server process talks to that site.
- The app only ever listens on its own computer. Online, Caddy sits in front of it, does HTTPS and passes requests on. With `NODE_ENV=production` the app also sends the built pages.
