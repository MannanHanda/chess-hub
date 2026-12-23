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
