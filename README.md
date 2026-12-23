# Chess Hub

One home for your whole chess life, online and over the board. Not affiliated with Chess.com.

You need Node 22.12 or later. In a terminal inside this folder:

```
npm install
npm run dev
```

Then copy `.env.example` to `.env`, fill in `CONTACT_EMAIL`, and restart. Chess.com and Lichess ask apps to say who runs them.

Open http://localhost:5173 and link an account. Press Ctrl+C to stop.

- `npm run check` runs the type checks, lint and tests.
- `docs/ARCHITECTURE.md` says how it fits together, and `docs/DECISIONS.md` says why.
- `PLAN.md` is the build plan. `CLAUDE.md` holds the rules Claude Code follows.
