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

**26. The sentence and the pieces come in one tool call.** (Phase 5)
`show_pieces` takes both, so code can check the sentence before anyone sees it. It also ends the conversation, which saves paying for one more round. The cost is that words can't appear one by one, so the page shows what is being looked up instead.

**27. A sentence with an unknown number gets one chance to be put right.** (Phase 5)
We tell the AI which number was wrong. If the second try fails too, the words are dropped, the pieces stay, and the rejected text is kept in `ai_usage`. The check proves a number came from a tool. It can't prove the number was used about the right thing, which is why the real chart is always beside it.

**28. The AI picks named periods such as "last_week". Code turns them into dates.** (Phase 5)
Working out dates is a sum, and the AI doesn't do sums. It also means a kept dashboard for "this month" moves on with the calendar.

**29. Every tool field is required, with "any" as a choice.** (Phase 5)
Claude's strict mode limits how many fields can be optional. Spelling everything out also stops a filter being forgotten silently.

**30. A dashboard keeps how to make its pieces, not the numbers.** (Phase 5)
A piece's "recipe" is a tool name and its input. Opening a dashboard runs them again, so it is always up to date and costs no AI. A saved recipe goes through the same checks as one from the AI.

**31. The picked videos are a file, not database rows.** (Phase 5)
Thirty rows that change by hand belong in version control. Only YouTube searches are stored, in `video_searches`, and they are deleted after 30 days as YouTube asks.

**32. A question is counted before the AI is called.** (Phase 5)
Counting afterwards would let several sent at once slip past the daily limit. If the call fails before costing anything, the question is given back.

**33. The hour chart is a piece of its own.** (Phase 5)
Reference C didn't list one, but "What time of day do I play best?" had nothing good to draw. `GameFilter` gained `hour`, `result` and `ending` so that clicking a bar can list exactly those games.

**34. A place stays a draft until a person has confirmed it.** (Phase 6)
Web pages go out of date: while researching, three sources gave three different venues for one club. The database itself refuses a live place with no `last_checked` date. Drafts are left out by the server, not hidden by the browser, so a visitor is never sent one.

**35. Closed days are ranges, not an on/off switch.** (Phase 6)
A club shut for Christmas goes in with the last day it's closed, and comes back by itself the day after. A switch would rely on someone remembering to flip it.

**36. "Tonight" is worked out by one tested function, on Glasgow's clock.** (Phase 6)
The page and the chat tool both use `shared/src/places.ts`, so they can't disagree. Times are kept as "19:15", not as moments, because a weekly night stays at 7:15pm when the clocks change.

**37. "Not known" is a real answer.** (Phase 6)
Beginner friendly, boards and style can be yes, no or empty. An empty one never matches a filter. Guessing "yes" would send a beginner somewhere they aren't expected.

**38. Editing places only works on your own computer, for now.** (Phase 6)
There is no sign-in until Phase 7. The server only creates the editing addresses when `APP_ORIGIN` is this computer, so putting the app online switches editing off by itself.

**39. Suggestions ask for no name or email.** (Phase 6)
We don't need them, and what we don't keep can't leak. The cost is that we can't ask a follow-up question.

**40. Google sign-in first, email links later.** (Phase 7)
We never hold a password. Email links need an email service and a web address of our own, which cost money. The cost is that everyone needs a Google account. We ask only for name and email, and blank out Google's tokens before they are saved.

**41. Everything is private unless listed.** (Phase 7)
One check in front of every route refuses anyone not signed in, apart from three addresses. A new route that forgets to think about privacy is closed, not open. Someone else's game answers "not found", the same as one that doesn't exist.

**42. A person's number, and a linked account's, is never used twice.** (Phase 7)
SQLite gives a deleted row's number to the next new one. An import still running for a removed account could then have filled a stranger's new account. Two small tables remember the last number used.

**43. Deleting is immediate, and overwrites.** (Phase 7)
Every private table follows `users` through its foreign key, so one delete removes everything. SQLite normally leaves deleted text in the file until the space is reused, so for this we tell it to overwrite. Backups can't be edited, so they are kept for a week and the page says so.

**44. Rate limits count people, not addresses, once they are signed in.** (Phase 7)
A whole club on one wifi shares an internet address. Counts are in memory, which is right for one server.

**45. Usage is one row per person per day, and the questions asked.** (Phase 7)
That answers "did they come back?" and "what do they want?" without following anyone around the site. The owner's page never puts a name beside a question.

**46. MapLibre and OpenFreeMap replace Leaflet and OpenStreetMap's tiles.** (Phase 7)
OpenStreetMap's own tiles are for light use, and had no dark version. The base map from glasgow-casefiles had already solved both. Its 3D city was left out. The cost is a bigger download (about 270 KB plus a worker file, zipped) on pages with a map.

**47. Stats refresh during an import each time the games double.** (Phase 7)
A new player used to wait for the whole import to see anything. Now the first month gives a first look, labelled as partial. Doubling means about ten refreshes for a big history, not one a second.

Decision 38 is replaced: editing places now belongs to the signed-in owner.

**48. The whole repo is GPL-3.0.** (Phase 7)
The site sends Stockfish, which is GPL-3.0, to every visitor. It runs as a separate file, so our own code might not have to match, but using the same licence means never having to argue it. The cost is that we can't stop anyone running their own copy.

**49. One small Azure server, without Docker.** (Phase 7)
SQLite needs a real disk, and Azure for Students pays for one. systemd, which comes with Ubuntu, already restarts the app and limits what it can touch. Docker would use memory a 1 GB server doesn't have. The cost is that moving host means running the setup script again.

**50. Our own computer builds, the server only runs.** (Phase 7)
Building the pages needs more memory than the server has. It also means nothing goes live that hasn't passed the checks. Only committed files are sent, so a stray `.env` can't be.

**51. Backups reach Azure with the server's own identity, not a password.** (Phase 7)
Azure can tell its own server who it is, so there is no storage key to leak. The address is limited to Azure Storage, because we send it a sign-in token.

**52. Backups are kept by age, not by number.** (Phase 7)
Every new version makes a backup too. Keeping the newest seven could have meant only an afternoon's worth. Now they go after a week, which is also what the privacy page promises.

**53. Google Maps is a link, not a map inside the page.** (Phase 6)
Google's Maps links need no key and cost nothing, and on a phone they open the app people already use for directions. Embedding their map would need a key and would tell Google about every visitor. We send the venue's name and address, not our coordinates, so Google shows the venue with its opening hours. The cost is that a badly written address could find the wrong building, so check the link when confirming a place.

**54. Holidays come from rules, not a list.** (Phase 6)
Scotland's bank holidays follow fixed rules, so the code works them out and never needs updating. A test compares it with the official GOV.UK dates for 2025 to 2029. We add the days around Christmas and Easter, because clubs often stop then. The app says "maybe" and "check first", never "closed", because it doesn't know. One-off holidays, such as the World Cup one in 2026, are missed.

**55. The style card is drawn in the browser.** (Asked for on 24 December 2026)
The server sends counts and the browser draws the picture, so we never hold a picture of anyone. The title is made by a plain rule: a speed or time of day is named only when it is at least half of the games. Usernames are off until the player turns them on, because a shared picture can travel a long way and many players are children.

**56. The wall is one drawing, not 13,000 elements.** (Asked for on 24 December 2026)
Home shows every game as a square. That many real elements would make the page crawl, so it is one `<canvas>`, which is a picture the code paints. The server sends three short lists (number, result, time), 225 KB for 13,456 games. Who you played is fetched separately, a block of squares at a time. A canvas is invisible to screen readers, so the wall also works with the arrow keys and reads each game out. Its pink and grey are calmer than the charts' and were checked for colour blindness.

**57. "Since you were last here" is remembered by the browser.** (Asked for on 24 December 2026)
The browser keeps the time of the newest game it has shown, and sends it back next time. The server stores nothing new about anyone. The cost is that your phone and your computer each have their own idea of your last visit. Coming back after an hour away counts as a new visit, so reloading the page doesn't lose the news.

**58. The strongest player you've beaten is one per site, never one overall.** (Asked for on 24 December 2026)
2091 on Lichess and 2027 on Chess.com are different scales. Only rated wins count, and not games the opponent walked away from.

**59. Lichess tournaments come from its API. Scottish ones are typed in by hand.** (Asked for on 24 December 2026)
One copy of Lichess's list is shared by everyone and asked for at most every ten minutes. We show only what the player could enter: standard chess, a time control they play, and a rating limit they meet. Chess.com has no documented way to list upcoming tournaments, so we link to its page. Chess Scotland's calendar has no feed and we don't scrape, so a person reads it and Home shows the date that was done. Its calendar gives no venues or fees, so neither do we.

**60. The year story only shows screens that have something to say.** (Asked for on 24 December 2026)
Each screen is left out when its fact is missing, such as a rival met fewer than three times. So a year with 23 games still tells a shorter, true story. It counts and never judges: no comparison with other people and nothing about days missed. It moves only when you press, because words that disappear on a timer are hard for slow readers. Rating and winning run follow the rules used elsewhere: one site and time control per line, never mixed.

**61. The year is worked out on the server and drawn in the browser.** (Asked for on 24 December 2026)
`yearStory` in `shared/src/stats/year.ts` is one pure function with a test. The pictures (calendar, clock hours, discs, rating line) are small hand-written drawings, not the chart library, because each is one shape on one screen. Nothing new is stored, and nobody but you can open your year. The card at the end is the only part made to be shared.

**62. The growing board uses the browser's own View Transitions.** (Asked for on 24 December 2026)
The browser takes a picture before and after a page change, and slides between any two things that carry the same name. `client/src/gameDoor.ts` gives that name to what you pressed and then to the board, and swaps them to go back. It needs no package. The game is fetched first, for at most 0.4 seconds, so the board never grows into an empty space. Browsers without the feature, and people who ask for less motion, get an ordinary page change. The browser's own Back button returns to the right place but without the movement, because the page has already changed by the time we hear about it.

**63. We remember how far down each page you were ourselves.** (Asked for on 24 December 2026)
The browser tries to, but it does so before our lists have loaded, when the page is still too short. `client/src/scrollMemory.ts` keeps the place for each step in the history and keeps correcting for up to two seconds as the page grows, stopping the moment you scroll. Lists stay in memory for 30 minutes, so a long game doesn't lose your place in a long list. "Back" on a game now really goes back, where it used to add another step.

**64. Move sounds are worked out in the browser, and off until turned on.** (Asked for on 24 December 2026)
Each is a low tone and a very short burst of noise, made by `client/src/sound.ts`. There are no sound files, so there is nothing to download, no licence to check, and nothing copied from another chess site. The switch is beside the move list and beside each puzzle. In a puzzle two notes go up for right, two low ones go down for wrong, and one level note means good but not best.

**65. Numbers count once.** (Asked for on 24 December 2026)
A number moves the first time it is seen and when it changes, never again on coming back, because a page that performs each time is tiring. Ratings start from the old rating, not from zero, so the movement means something. Screen readers are given only the final number.

**66. The search asks the server, and an index makes it quick.** (Asked for on 24 December 2026)
One player here has faced 12,436 different people, too many to send to the browser. The first version took 44 ms a search, because the database opened every game, moves and all, to read one name. An index is a sorted list the database keeps on the side. `games_by_opponent` holds the name and result too, so the answer comes from the index alone, in about 2 ms. Adding the result to `games_by_opening` took that from about 80 ms to 2. The cost is a little disk space and a little more work when saving a game.

**67. Searching for a person means your own games against them.** (Asked for on 24 December 2026)
Results are only usernames from your own games, with the site beside each. The same name on two sites is listed twice, because it may be two people. Openings lead when you have played the best match more than the best opponent, since Enter opens the first result.

**68. A new best rating is celebrated once.** (Asked for on 24 December 2026)
It counts only after 20 earlier rated games in that time control, and never while games are still being imported, because half a history can make an ordinary rating look like a best. The browser remembers what it has celebrated, so our server stores nothing new. We say nothing when a rating falls. People who ask for less motion get the news without the flying squares.

**69. A puzzle needs one move that is clearly best.** (Asked for on 24 December 2026)
The engine glances at every move you made, then looks properly at the few that lost real winning chances. A moment is kept only if the best move is at least 20 points out of 100 better than the second best, so there is one right answer. A pawn matters less when you are far ahead, so we compare chances of winning, not pawns. We skip bullet, the first four moves, moves made with under 20 seconds left, and a second mistake within ten half-moves of the first. In a check of 26 recent games this gave about one puzzle every four games.

**70. The player's own browser does the searching.** (Asked for on 24 December 2026)
An engine keeps a processor flat out for seconds per game. On our server, a few people at once would need a bigger machine. In the browser it costs us nothing and the games stay where they are. The price is that a slow phone finds puzzles slowly, so it stops once four are waiting.

**71. A dropped piece lands where the pointer let go.** (24 December 2026)
The board library reports the square from its last redraw, so quick drags were sometimes lost: 2 of 9 in a test. `BoardView.tsx` now reads the square under the pointer itself. The same test then caught 12 of 12.

**72. The server rebuilds every puzzle and never trusts the browser's copy.** (24 December 2026)
Anything a browser sends can be made up. So it sends only a game, a move number and the engine's line. The server checks that the game is yours and the moves are legal, then builds the puzzle itself. It can't check that the move is really best without running an engine, but a false one only spoils the sender's own puzzles.

**73. Puzzles come back on a widening gap.** (Asked for on 24 December 2026)
Missed, hinted or shown: 3 days. Found with at most one slip: 3 weeks, then 60 days, then never again. Remembering something just before you would forget it is what makes it stick. There is no streak and nothing is lost by staying away, because due puzzles simply wait.

**74. Each game is searched once, and saved puzzles don't need the engine.** (24 December 2026)
A finished game is marked as searched in the same step that saves its puzzles, so closing the page loses at most the game being looked at. A saved puzzle opens in under half a second, against about 9 seconds for the first search. If the rules in `shared/src/puzzles.ts` change, a migration must empty `puzzle_checks` for old games to be searched again.

**75. We draw arrows ourselves instead of using the board library's.** (Asked for on 24 December 2026)
The library leaves a half-drawn arrow behind if you let go off the board, and forgets arrows as soon as the position changes. Ours (`client/src/useArrows.ts`) keeps each position's arrows, so they are still there when you step back to it. We paint them too (`client/src/components/ArrowLayer.tsx`), because the library's were thick and covered the pieces. Ours are quiet shades of the board's own lilac and pink, and stop just short of the piece they point at. A marked square glows softly from its edges, because a plain fill looked like an ordinary dark square. They live only on the page and are not saved.

**76. Our own `later` instead of React's `lazy`.** (24 December 2026)
Pages are fetched when first opened. React's `lazy` keeps its placeholder up for at least 300 ms, to avoid a flicker, even when the code arrives in 10. Measured on the built app: a game page went from about 415 ms to 120, Stats from 510 to 205, and Home with a processor slowed four times from 2.1 seconds to 1.2. `client/src/later.tsx` is about 25 lines.

**77. Two indexes for what every page waits for.** (24 December 2026)
Counting variant games read all 13,456 rows to find 39, on every page. A small index of only the variants took that from 58 ms to under 0.1. The wall of games went from about 60 ms to 6 once the result was in its index. Measured on a laptop. The server will be slower, so it matters more there.

**78. A closer look at the wall has its own place beside it.** (Asked for on 24 December 2026)
With 13,456 games a square is 5 pixels wide, so a near miss meant searching again. The first try made the squares under the pointer grow. Mannan turned it down, rightly: it covered the squares you were searching and made you wait. Now a panel beside the wall shows the final position, the neighbouring squares made bigger, and who it was against. It never covers anything. Games are fetched in blocks of up to 320, together with the blocks next to them, so the next one is usually already here. The wall gave up a quarter of its width for this. It remembers the last game you looked at, so coming back from a game doesn't lose your place.

The panel follows the pointer at once. That alone made it easy to lose a game with a small slip, so a click holds it until you let go, click another or press Esc, and letting go leaves it showing until the pointer moves on. A double click opens it. We tried waiting for the pointer to rest before changing the panel, but with a hold to rely on it only felt slow. We didn't slow the pointer down either: a page can only do that by hiding the real one and drawing its own.

**79. A game's original text lives in its own squashed table.** (24 December 2026)
It was two thirds of the file and only the data download reads it, yet every count had to step over it. In `game_texts`, squashed with gzip, the file went from 71 MB to 38 and the `games` table from 47 MB to 5. The cost is that the text can't be read or searched with plain SQL: use our `unsquash()`.

**80. Each game's row keeps what the stats and the wall need from its moves.** (24 December 2026)
Its own move times, the clock after move 20 and the final position. They repeat what `game_moves` already says, which is normally a bad idea because copies can disagree. A finished game never changes, so these can't. In return the stats read one row a game instead of 65.

**81. We listen for presses on the board ourselves.** (Asked for on 24 December 2026)
The library took a click for a drag if the mouse moved 2 pixels during it, and then lost the click: in a test, every slightly shaky click was ignored. `BoardView.tsx` now notes the press and the letting go itself, and a drag starts only after 6 pixels. A press chooses the piece at once, so its moves also show while dragging. Clicking the same piece again hides them. No click was lost in the same test afterwards.

**82. Every mark on a board has two shades.** (Asked for on 24 December 2026)
One see-through colour was laid over light and dark squares alike, so it was always faint on one of them. `client/src/squares.ts` picks the shade for the square. The last move is amber, which is far from lilac. That leaves pink and green free to mean wrong and right. A puzzle also shows a cross or a tick, because colour alone fails anyone who can't tell the two apart.

**83. The bar beside the board shows winning chances, not pawns.** (Asked for on 24 December 2026)
A pawn matters a lot in a level game and hardly at all in a won one, so each side fills its share of the winning chances, on the same curve the puzzles use. The number is still in pawns. In a puzzle the bar stays empty until it is over, because it would give the answer away. The engine switch is remembered, so it is asked for once.

**84. Home is a story, not a dashboard.** (Asked for on 25 December 2026)
Home had grown to ten panels of equal weight, with the most useful one ninth, and it greeted people on their first visit with "Welcome back". Now it has five chapters in a fixed order, each with one sentence of context. The page a stranger sees promises the same story, and leaves out menu links that would only ask them to sign in. During a first import, only the last day played is shown, because findings and totals based on half a history jump about. The cost is that a newcomer with many games waits longer for what stands out. The rating tiles left Home because Stats has the same ones, and managing accounts moved to the account page. A failed import still shows on Home.

**85. The tour shows the real thing, and only what works.** (Asked for on 25 December 2026)
Modelled on the slideshow in Glasgow Case Files: few words, something real on each slide, a way to skip, and an ending that asks what you want to do. A visitor has no games yet, so it uses Morphy's game of 1858, with a puzzle they can solve, and the next events in Scotland. The two invented examples say so. The chat and the Glasgow map are left out until the chat has a key and the map has confirmed places, because a promise that leads to an empty page costs more trust than a missing slide. It opens by itself once, never on a timer, and shares its slideshow with the year story. It first had Back, Next and named steps along the bottom, as Case Files does. Mannan didn't like that bar, so the tour has an arrow at each side and thin progress bars at the top.

**86. Theme colours are named again for each full-screen tone.** (25 December 2026)
The build rewrites `light-dark()` for older browsers, which settles light or dark wherever the colour is written. Written only on `:root`, a light slide in the dark theme got dark panels with dark words. It showed only in the built app, never in development, so check new full-screen colours with `npm run build -w client`.

**87. The tour's pictures are real 3D, with three.js.** (Asked for on 25 December 2026)
Mannan wanted more wow without changing the slides, and his 3D product page already had a chess set made of code. We added `three` (MIT) because drawing in 3D by hand would take thousands of lines. It is about 160 kB, and only the tour fetches it. The scenes show the same things the flat pictures did. The flat ones are kept, and are used when a browser has no graphics chip, when someone asked for less motion, or if the 3D fails. The typed-move box from the puzzle page is there for the keyboard, as a 3D board has no squares to tab through.

**88. In the tour, only what the slide is about may move.** (25 December 2026)
The first 3D version was impressive on all six slides, so nothing stood out. Now there are two big moments: the game on the first slide, and mate in the puzzle, with confetti only for people who found the move themselves. Elsewhere the scene serves the words. The last set is still beside the form. Panels with text never move. Ask of any new effect: does it help the slide make its point?

**89. Quieter pieces, no gold, and a clock where the pawns were.** (25 December 2026)
Mannan's notes on the first 3D tour. Taken pieces were thrown off the board and the set rained down, so now a taken piece shrinks away and the set is simply there. The gold trim drew the eye away from the game, so the pieces are plain, and the last move on the first slide is marked in violet. The last slide keeps its gold, because he likes that slide as it is. The army of pawns only said "one is different", so the third slide has a chess clock with each dial above its own number on the card. The hall has 140 boards, with moves being played on them, to feel like a room full of people. That many full pieces would be too slow, so only the three nearest rows use the finer ones.

**90. Every slide of the tour looks like itself.** (25 December 2026)
Mannan's second round of notes. The first slide's text was three sizes that all shouted, so it is now one headline, one quiet sentence, one button and small print, beside a bigger board that hardly moves. The water keeps up with the mouse: the blocks under it rise at once, and a quick flick is drawn as many small pushes, so it leaves a wake and not a splash (`PACE` in `views.ts` is how fast that wake spreads). The clock got its works, a train of gears that really do turn each other: each wheel's angle is worked out from its neighbour's teeth. The puzzle looked like the first slide again, so it has berry and cream squares and swaps sides. In the hall the camera travels, comes down to a game, watches a few moves and climbs again. Its blurred patch behind the words is gone: the words have a plate like the card beside them. Colours made for one scene are written in `views.ts`, and the app's own boards keep the theme's.

**91. No bar across the top of the tour.** (25 December 2026)
The bar was a strip that faded out behind its own words, so gears and boards ran into "Skip the tour" and the top of each scene looked foggy. Now the logo, the steps and the way out each stand on a small solid plate in the slide's colour. On a plain slide the plates can't be seen, and over a scene they keep the words clear. Without 3D the solid bar stays. On a phone a slide that scrolls stops below the plates.

**92. Imports replay games with our own quick code, and chess.js is the judge.** (25 December 2026)
Mannan's 43 months took 115 seconds to import, and about 94 of them went on chess.js, which lists every legal move twice for each move played. An import only needs the opening's name and the final position, from games the sites have already checked. `quick-replay.ts` finds the one piece that can make each move and is about 25 times faster. If it isn't sure, that game goes to chess.js. A test compares the two on random games, and `server/src/testing/replay-all.ts` does it on every saved game: all 879,319 positions matched. Doing the old work in several threads was the other choice, but the small server has two slow processors to share between everyone. Boards and puzzles still use chess.js.

**93. Slow work is cut into steps, so nobody waits for somebody else.** (25 December 2026)
Found by asking for something small while each heavy action ran. Removing 13,000 games held everyone up for 1.3 seconds, and the data download said it let others in but didn't. Both now stop for breath every few hundred games. Heavy pages wait in one line and quick requests slip between them, and a request nobody is waiting for any more is skipped. The cost is that removing an account takes longer in total, and can be cut off part-way. So the first thing it forgets is how far the import got: whatever was lost comes back with the next check for new games.

**94. Histories are kept in memory by number of games, not number of players.** (25 December 2026)
Only five histories were kept, so a sixth active player pushed out the first, and everybody's was read again and again. Most players have a few hundred games, so a limit on games fits far more people in the same memory.

**95. One place notices new games.** (25 December 2026)
Every part of a page that showed an account also marked everything out of date as it appeared, so the Games page asked for the same list four times. The menu bar does it now, and only when the number of games has really changed (`client/src/freshGames.ts`). During a first import the list says "so far", because it is refreshed as the games double and not every second.

**96. "Less motion" means no transitions, not very short ones.** (25 December 2026)
The usual advice is to shorten them to 1ms. But the wall, the year story and the tour set a colour and read it straight back, and even a 1ms transition hands them the old one. For anyone who had asked for less motion, every square was the same colour.

**97. "Can't reach the server" takes two misses.** (25 December 2026)
One slow answer was enough to show it, and online it would have told visitors to run `npm run dev`. Now it takes two misses in a row, and only says that during development. The page asks every ten seconds instead of three, and not at all while it is out of sight. When the server is back, everything that failed is asked for again.

**98. Every early position is remembered, as a number, beside its result.** (25 December 2026)
Opening names can't answer "what do I play here, and does it work?", because a name covers many positions. We looked at the real games first: after 2 moves each, 93% of positions had come up before, after 6 it was 19%, and after 12 it was 1 in 500. So only the first 15 moves are kept, a little under half of all positions. Each is stored as a 53-bit number made from the position, a fifth of the size of the text. Two different positions could in theory get the same number, but the chance of it happening anywhere among a million is about 1 in 18,000. We compared two layouts. One sorted by position is smaller and quicker to write than one sorted by game, and answers without opening the games. The price is that it has no link the database can check, so removing an account deletes the positions before any game. If that is cut off, the next start puts back whatever should still be there.

**99. Pick the games first, then tick positions off.** (25 December 2026)
Filtering the comparison to blitz took 9 seconds with 133,000 games, because for each of two million rows the database looked up a game somewhere else in the file. Reading the games once, keeping a list of the ones that match and checking each row against it takes about 1.5.

**100. A gap between two scores is judged by both groups together.** (25 December 2026)
`gapStrength` measured each group's own luck. A small group that had only lost then looked as if there were no luck in it at all. We tested it on thousands of pretend players for whom the move made no difference. It was meant to mislead at most 22% of them, and misled between 31% and 80%. Measuring luck from both groups together gives 20% to 22%. The Stats page uses the same formula. On the real games it shows the same findings as before, a little less strongly.

**101. The more pairs we compare, the bigger a gap has to be.** (25 December 2026)
Compare 97 pairs of moves and a few will look impressive by luck. So a gap stands out only if luck alone would put 0.25 or fewer that big in the whole list, and both colours share one list so none are left out of the count. On the real games nothing passes, not even 68% against 46%, and the page says so. That is less exciting than an arrow saying "play this", but it is true.
