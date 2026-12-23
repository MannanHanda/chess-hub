# Decisions

One entry per choice that would be expensive to reverse. Newest last.

**1. Imports are jobs in the database, not work done inside a web request.** (Phase 1)
A first import takes most of a minute, far longer than a request should. A saved queue also survives a restart. We use a table instead of Redis because one more service isn't worth running for this many jobs.

**2. A source yields steps and the runner saves them.** (Phase 1)
Sources never touch the database. This gives one place for transactions, progress and duplicates, and makes a source easy to test.

**3. Each move is a row.** (Phase 1)
The time stats need every clock reading. 13,292 games came to 866,691 rows and a 68 MB file. `WITHOUT ROWID` keeps one game's moves together on disk.

**4. The original PGN is kept.** (Phase 1)
If we find a mistake in how games are read, we can work everything out again without asking the site.

**5. Unknown results are stored as "no result".** (Phase 1)
Guessing would quietly corrupt the stats. Leaving the game out would make the totals wrong.

**6. Times are whole numbers: UTC milliseconds.** (Phase 1)
Easy to compare and index. They become local time only when grouping by day or hour, or when shown.

**7. `react-router` and `@tanstack/react-query`.** (Phase 1)
The router gives each game its own address. React Query handles caching, polling during an import and throwing away out-of-date answers, which is easy to get wrong by hand.

**8. The filter lives in the page address.** (Phase 1)
It survives a refresh and can be shared, and games and stats read the same filter.

**9. `?move=24` counts each side's move separately.** (Phase 2)
"Move 24" in chess means both sides' 24th, so it can't say whose turn it is. Counting single moves (plies) points at exactly one position.

**10. The board keeps its own position, and the address follows.** (Phase 2)
We first drove the board from the address. Fast arrow keys got lost, because the router treats address changes as low priority.

**11. Stockfish is copied into `client/public/engine/` when the app starts or builds.** (Phase 2)
It stays a separate, unmodified file with its GPL licence beside it, and isn't stored in git. It only downloads when someone turns the engine on.

**12. The engine starts a new search only after the old one says `bestmove`.** (Phase 2)
Otherwise the last lines of an old search could be shown against a new position.

**13. Openings are named by us, from positions, when a game is saved.** (Phase 3)
Both sites get the same names, and different move orders reach the same name. `opening_version` records which rules named a game. Raise `OPENINGS_VERSION` and the server renames old games in the background.

**14. Stats load the whole history, then a filter picks games.** (Phase 3)
"The rating before this game" and "the game before this one" need games outside the filter. The filter itself is the same SQL the game list uses, so the two can't disagree.

**15. Stats are cached by a version number, never cleared.** (Phase 3)
Each account has a `data_version` that goes up when its games change, and it is part of the cache key. On 13,292 games the first answer takes about 1.8 seconds and a repeat about 7 milliseconds.

**16. Findings are rules with a bar to clear.** (Phase 3)
A finding needs 20 games on each side and a gap at least twice its standard error (the usual wobble from luck). Openings need three times and times of day two and a half, because the best of many groups looks good by luck alone.

**17. Wins are blue and losses pink, not green and red.** (Phase 3)
Our green and pink look nearly the same to someone with red-green colour blindness. This pair passes a colour-blindness check in both themes.

**18. Lichess is read in pages of 300, saved 50 at a time.** (Phase 4)
One endless stream would hold Lichess's single request slot for 16 minutes on a 24,000-game account, and nobody else could even link an account. Pages let others in between. Saving as games arrive keeps memory flat.

**19. A Lichess import remembers two places: "older" and "newer".** (Phase 4)
"older" works back in time and can stop and resume. "newer" starts from the moment of the first import, so games played during a long import aren't missed.

**20. The Lichess login token is used once, then cancelled.** (Phase 4)
We only need to know whose account it is. A token we don't keep can't be stolen. The cost is importing at 25 games a second instead of 60.

**21. UltraBullet and classical are their own time controls.** (Phase 4)
Lichess rates them separately. Folding UltraBullet into bullet would mix two ratings in one line.

**22. Naming an opening stops replaying below 22 pieces.** (Phase 4)
Naming made imports slower: replaying takes most of the time. No named position has fewer than 22 pieces, and pieces never come back, so stopping there can't change the answer. It was about 40% faster on a real month of 488 games, with every name the same.

**23. The design is named variables and plain CSS, with no component library.** (Polish, before Phase 5)
A library would bring its own look and a lot of code to override. Our list of colours, gaps and sizes is one short file. The cost is building our own buttons and switches, which are small.

**24. Score by hour is drawn from 50%, not from 0%.** (Polish, before Phase 5)
Most hours sit between 45% and 60%, so bars from zero all looked the same. 50% is an even score, so bars now go up for good hours and down for bad ones. The axis is labelled, so the gaps aren't exaggerated without saying so.

**25. A finding carries its two numbers as well as its sentence.** (Polish, before Phase 5)
The page draws them side by side. Reading numbers back out of a sentence would break the first time the wording changed.
