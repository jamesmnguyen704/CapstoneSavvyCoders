# Decision log — Cinemetrics

## 2026-12-23 — page edges, title sizes and poster sizes live in `layout.css`, loaded last

`style.css` resets every `<section>`'s margin and padding with `!important`, so
each page had been putting its own back, or not: at 1366px wide, content
started at seven different left edges, and one poster had four sizes across the
phone pages. `layout.css` holds one set of variables (`--edge`,
`--type-section`, `--poster-min`) and is the only place to change them. It's a
separate file, like `marvel-theme.css`, because `style.css` is the most
contested file in the repo. Its `!important` flags exist only to beat that
reset. If the reset is ever removed, most of them can go too.

## 2026-12-23 — Road to Secret Wars progress is saved on the device, not in the database

`services/road.js` uses `localStorage`, like `services/watchlist.js`. It needs
no account and works while the database is down. It is separate from "Mark
Watched" in the movie pop-up, whose `UserMedia` records only cover movies
(see the media-type gap in `docs/project-status.md`), so shows couldn't be
stored there. The saved keys come from `views/_roadData.js`: never rename one.

## 2026-12-04 — Big Screen is a lazy, self-contained route, not a restyle of existing pages

`/big-screen` lives in `bigscreen/` with its own scoped CSS and its own
focus engine, loaded by dynamic import. It doesn't add TV breakpoints to
`style.css` or the shared card templates. Those files are the most-contested
in this repo (see CLAUDE.md), a 10-foot UI needs different units (rem tied to
the viewport), and keeping the code out of the main bundle means the
desktop/mobile site pays nothing for it. Data still flows through the
existing `services/api.js` and `_gamesData.js`, with no parallel inventory.

## 2026-12-04 — the Projectivy tile is a WebView wrapper APK, built without Gradle

Projectivy has no URL tiles, and custom card icons are Premium. A free tile
with its own banner has to come from an APK's `android:banner`. A WebView
wrapper beat a TV Bro trampoline because TV Bro owns the remote's Back
button and defaults to a virtual-mouse cursor mode a page can't disable. It
also beat a Trusted Web Activity (no Chrome on Google TV). The build uses the
bare SDK tools (aapt2/javac/d8/apksigner, about 125 MB) instead of Android
Studio and Gradle: one Java file doesn't justify the bigger stack. The
wrapper has no JS bridge. Native features later (e.g. HDMI switching) must
be individually allowlisted actions, never a generic command channel.

## 2026-12-04 — no game data is shown that the library doesn't actually contain

Big Screen never generates game synopses and never shows installed/owned
status beyond the Games page's own "In library" / "From memory" flags.
Playtime and achievements appear only where `_gamesData.js` notes carry
the Steam export string. A game's hero shows real gaming-wire headlines
mentioning it instead of a description. Unofficial PSN/Nintendo sync APIs
were evaluated and rejected for now: they need password-equivalent tokens
and carry ToS risk.

## 2026-10-27 — source provenance is never inferred from headline-matching method

An editorial-queue news bridge first guessed `SYNDICATION` for exact-URL/
near-identical-title matches and `INDEPENDENT_REPORT` for entity-aware
matches. Caught in independent review (ChatGPT HQ) as unsound: matching
method proves two articles are about the same development, not the
relationship between them — a near-identical headline can still be an
independent summary of a shared wire report, and a differently-worded one
can still just be repeating the same original source. `provenance` now
always defaults to `UNKNOWN`; `matchedBy` is kept as separate, purely
technical grouping metadata that a future evidence-backed classification
pass could use as one input, never as a stand-in for provenance itself.

## 2026-10-27 — test suite requires `--test-concurrency=1`, found while preparing a checkpoint

Running every test file together with plain `node --test file1 file2 ...`
produced one flaky failure that didn't reproduce when files were run
individually. Cause: `editorialQueue.test.js`, `newsFirstSeen.test.js`, and
`newsToEditorialQueue.integration.test.js` all connect to the same isolated
test database and each wipes its own collection in `before()`/`after()` —
Node's test runner executes multiple files concurrently by default, so those
cleanup hooks raced each other. Fixed by requiring `--test-concurrency=1`
(see `docs/architecture.md` for the exact command), not by changing any
test's logic. The real fix — giving each DB-backed test file its own
uniquely-named test database — is a reasonable future cleanup, not urgent
enough to block on.

Short entries for consequential technical decisions, newest first. Not a
changelog — only decisions where the "why" wouldn't be obvious from reading
the code, and a future session might otherwise second-guess or redo.

## 2026-10-27 — `/research-cache` and `/editorial-queue` use different auth patterns, on purpose

`requireInternalKey` (shared secret) gates `/research-cache`;
`requireAuth` + a policy check gates `/editorial-queue`. These look
inconsistent but aren't: a research pass has no human login behind it (a
Claude Code session curling the endpoint directly), so a JWT doesn't fit —
there's no user to issue one to. The editorial queue is used by one specific
human account, so a session-based check is the right model there. Don't
unify these into one pattern without re-checking which trust model actually
applies to the caller.

## 2026-10-27 — `claimsReviewed` is attributed server-side, not trusted from the client

The editorial queue requires `claimsReviewed: true` on submission, but
`reviewedBy`/`reviewedAt` are stamped from the authenticated session
(`req.user.username`), never from the request body. This doesn't make a
false attestation impossible — the one authorized account can still submit
`claimsReviewed: true` without having actually reviewed anything — but it
closes the gap ChatGPT's review flagged: before this, there was no durable
record of *who* attested a review at all. A forged review is now at least
traceable, not anonymous.

## 2026-10-27 — the certainty-language check is a regex, deliberately not the authority on truth

`editorialValidation.js` rejects a draft that states an `UNKNOWN`/
`NOT_VERIFIED` claim as settled fact (e.g. "confirmed"), but this is a
defensive net, not fact-checking — a misleading draft with no certainty
words at all ("basically a done deal") sails through the regex untouched.
`claimsReviewed` is the actual backstop. Tests exist proving both halves:
that the regex catches the pattern it's designed for, and that it does
*not* catch what it can't, on purpose (see `editorialQueue.test.js`).

## 2026-10-27 — duplicate prevention is a DB-level unique index, not just a pre-check

`EditorialCandidate` has a compound unique index on
`(storyId, account, platform, angle)`. The route also does a `findOne`
pre-check for a fast, friendly 409 — but the pre-check alone can't survive
two concurrent identical submissions (a true race). The index is the real
guarantee; the pre-check is just better UX on the common path. Proven with
a concurrent-`Promise.all` test, not just a sequential one.

## 2026-10-27 — test suites that touch Mongo use a real Atlas database with `_test` suffixed, not a mocked DB

No `mongodb-memory-server` or similar was added — this repo already has one
real MongoDB Atlas connection string available locally, and swapping the
database name in that same connection string gives a genuinely isolated
database with zero new dependencies. The risk (a broken regex silently
falling back to the production database name) is handled with an explicit
guard that throws if the derived name doesn't visibly differ and contain
`_test` — see `editorialQueue.test.js`'s top-of-file check. If this ever
needs to run in CI without access to that Atlas cluster, that's the point
to revisit, not before.

## 2026-10-27 — `app.js`/`server.js` split, not a bigger refactor

`app.js` used to call `mongoose.connect` and `app.listen` at import time,
which meant no test could import it without opening a real port and
touching production Mongo. Fixed by moving only those two side effects (plus
cache warm-up) into a new `server.js` — no dependency injection, no test
framework added, no unrelated routes touched. The acceptance bar was
narrow on purpose: "can be imported and tested without side effects," not
"is now a fully layered architecture."

## 2026-10-27 — news.js grouping preserves the existing dedupe algorithm's actual matching behavior, doesn't improve it

The milestone was "stop discarding what the existing algorithm already
groups," not "group more things." Verified live that the existing
first-8-keyword title match is narrow enough that 5 real, differently-worded
articles about the same Ghost Rider story aren't grouped by it at all. That's
accurately reported as a known limitation, not quietly patched over by
loosening the match — a looser match is a separate, deliberate algorithm
decision (see `docs/project-status.md`'s next-milestone notes) that needs its
own precision/recall evaluation against real fixtures before shipping.

## 2026-12-24: one stylesheet for the look, not a third layer on top

The site was first themed gold on navy, then `marvel-theme.css` turned the
accent red, then `layout.css` evened out the sizes. Each layer fixed what it
touched and left the rest, which is why pages stopped matching: 80 colours, 89
text sizes and 424 `!important`s, measured. Adding a fourth layer would have
repeated the mistake, so all three were replaced by `style.css` (tokens, pages)
and `panels.css` (pop-ups and the tracker, cleaned from the old rules).

## 2026-12-24: spoilers are matched by film title, not by the word "spoiler"

The server's Doomsday feed drops headlines containing words like "spoiler". A
headline that simply says what happens gets through. So the site covers any
headline naming a film in `FRESH_FILMS` from a week before release until ten
weeks after. To cover another film, add a line there. Covered headlines are left
out with one sentence saying how many; a page of grey "covered" cards was tried
first and was useless on the Marvel page, where it is all of them.

## 2026-12-24: no default ZIP

In Theaters used to look up one fixed ZIP for every new visitor, so
everyone saw one town's listings. It now shows what's playing nationwide until
the visitor types a ZIP.

## 2026-12-24: the poster names a service people have, before a cable channel

The label used to take the shortest name TMDB listed, which was meant to pick
"Netflix" over "Netflix Standard with Ads" but also picked TNT over HBO Max, and
TBS over everything. The eight services on the site now come first, and a visitor
who picked their own services sees one of those when it carries the title.

## 2026-12-24: browser tests use the real server with pretend data

Tests against live TMDB change every day and need a key. Tests against a fake API
miss the server, where several of the December bugs were. So the tests run the
real Express app and swap only what it calls out to.

## 2026-12-25: the diary is on the device, not in the database

Stars, dates, notes and stats work without an account, the way My List and the
Marvel tracker do, because the database is off and most visitors won't sign up to
write down a film. The cost is that a cleared browser or a new phone starts empty,
so the diary has a backup file, and a Letterboxd file so nobody is stuck here.
The signed-in 1 to 10 rating stays separate: it feeds the site's own score.

## 2026-12-25: This Week is a saved copy on Netlify, not a call to the server

Render's free server sleeps, and a cold start takes up to a minute. Someone coming
from a post won't wait that long. Keeping the server awake around the clock was the
other choice; it spends hosting hours all month and still fails when Render does.

## 2026-12-25: the build doesn't reuse Parcel's cache

A build that reused `.parcel-cache` left a newly added lazy file out of the page's
import map, so the post maker's picture silently never loaded. `npm run build` now
passes `--no-cache`. It takes about four seconds either way.
