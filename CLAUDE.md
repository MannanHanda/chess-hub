# Chess Hub (working name)

One home for a player's whole chess life, online and over the board. Link Chess.com and Lichess, ask questions in plain English, get answers as boards, charts and videos, and find real places to play in Glasgow.

The full plan is in `PLAN.md`. Read only the section for the phase we are on, plus the reference sections that phase names. Don't load the whole file for a small task.

## Who you are working with

Mannan: a Computing Science student and serious club player. He directs and you build, but he wants to understand what he ships and be able to explain it in an interview.

- Explain in plain, clear English. Define a technical term the first time you use it.
- Before each step, say in one or two sentences what you are about to build and why.
- After each step, say what changed, which file matters most, and how to see it working in the browser.
- He loses momentum when nothing is visible. Get something on screen early in every phase.

## How to work

1. Work on one phase at a time, one step at a time, in the order in `PLAN.md`.
2. Before a phase, give a short plan of the files you will touch and wait for his OK.
3. After each step, run the checks, tick its box in `PLAN.md`, and suggest a commit message.
4. A phase is finished only when every "Done when" line has been checked by running it. Then stop. Do not start the next phase unasked.
5. Don't add features that aren't in the current phase. Put new ideas under "Parking lot" in `PLAN.md`.
6. If the plan is wrong or an API behaves differently, say so, then update `PLAN.md`. Don't quietly work around it.
7. If the same fix fails twice, stop and explain what you think is really wrong.

## Stack

- TypeScript everywhere. Node 22 or later.
- `client/`: React + Vite. `server/`: Express. `shared/`: types and pure stats functions.
- SQLite through `better-sqlite3`, with plain SQL and numbered migration files. No ORM.
- `chess.js` for rules, `react-chessboard` for boards, `recharts` for charts, `maplibre-gl` with OpenFreeMap for the map. `better-auth` for sign-in.
- `zod` to check anything arriving from outside. `vitest` for tests.
- `@anthropic-ai/sdk` for the AI, called from the server only.
- The dev machine is Windows. Commands and scripts must work in PowerShell.

Check current versions before installing. Don't add a dependency without saying why.

## Rules that must not be broken

**Numbers**
- The AI never calculates or invents a statistic. Code computes it, and the AI chooses what to show.
- Every stats function is pure, lives in `shared/src/stats/`, and has a test.
- Chess.com, Lichess and over-the-board ratings are different scales. Never average, add or plot them as one line.
- Show the number of games beside every percentage. Under 20 games, label it "small sample".

**Outside services**
- Chess.com and Lichess: one request at a time, always with a `User-Agent` containing the app name and a contact email. On a 429, wait at least 60 seconds.
- Use documented APIs only. No scraping of Chess.com, Chess Scotland or anyone else.
- Never copy Chess.com's board colours, pieces, sounds, move symbols, layouts or feature names such as "Game Review". Show "Not affiliated with Chess.com".
- Tests never call a live API. Use saved fixtures.

**Secrets and people**
- Keys live in `.env`, which is in `.gitignore`. Never put a key in `client/`.
- Never guess or reveal which online account belongs to a real person. Only show links that person made themselves.
- Never show where a person is or will be unless they opted in. Many chess players are children, so all people-matching is for adults only and off by default.

## Commands

Create these in Phase 0 and keep this list correct:

- `docs/ARCHITECTURE.md` says how the parts fit and `docs/DECISIONS.md` says why. Keep both up to date.
- `npm run dev`: start client and server together
- `npm test`: run all tests
- `npm run check`: type-check, lint and test. Must pass before any step is ticked
- `npm run db:migrate`: apply database migrations
- `npm run db:backup`: back up the database to `data/backups` and delete those over a week old
- `npm run db:restore -- data/backups/<name>.db.gz`: unpack a backup to `data/restored.db`. Never touches the live file
- `npm run deploy -- -Server you@address -Key <key file>`: check, build and put the committed code live. `docs/DEPLOY.md` is the full guide
- `npm run places:drafts`: add the starter places to the map as drafts. Safe to run twice
- `npm run chat:test`: ask the AI the 30 test questions and mark them (costs money). `-- --no-ai` checks the questions for free
