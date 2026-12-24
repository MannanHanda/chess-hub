# Chess Hub

One home for your whole chess life, online and over the board. Not affiliated with Chess.com.

You need Node 22.12 or later. In a terminal inside this folder:

```
npm install
npm run dev
```

Then copy `.env.example` to `.env`, fill in `CONTACT_EMAIL`, and restart. Chess.com and Lichess ask apps to say who runs them.

The chat needs `ANTHROPIC_API_KEY` and YouTube search needs `YOUTUBE_API_KEY`. Both are optional, and `.env.example` says where to get them. Everything else works without them.

On your own computer there is no sign-in. To try it, add a Google key: `.env.example` says how. A public address won't start without one.

Open http://localhost:5173 and link an account. Press Ctrl+C to stop.

- `npm run check` runs the type checks, lint and tests.
- `npm run db:backup` copies the database to `data/backups`, and `npm run db:restore -- <file>` unpacks one beside it.
- `npm run places:drafts` adds places to confirm to the Glasgow map. Only you can see drafts.
- `npm run chat:test` asks the AI 30 questions about your games and marks the answers. Add `-- --no-ai` to check the questions for free.
- `docs/DEPLOY.md` is the guide to putting it online.
- `docs/ARCHITECTURE.md` says how it fits together, and `docs/DECISIONS.md` says why.
- `PLAN.md` is the build plan. `CLAUDE.md` holds the rules Claude Code follows.

## Licence

Copyright (C) 2026 Mannan Handa. Chess Hub is free software under the GNU General Public License, version 3. See `LICENSE`. It comes with no warranty.
