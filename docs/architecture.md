# Architecture — Cinemetrics

Current system shape, as of 2026-12-24 (front end) and 2026-10-27 (server). This describes what's actually built
and verified, not the target design — see `docs/project-status.md` for
status and `docs/decisions.md` for why specific choices were made.

## Shape

- **Frontend:** vanilla JS, no framework, bundled by Parcel (`npm start` →
  `localhost:1234`). Client-side router is `navigo`.
- **Backend:** Express + MongoDB (Mongoose), run via `npm run server` →
  `node server/start.js` → `localhost:3000` by default (`BACKEND_PORT`).
- **Data sources:** TMDB (movies/TV/cast), a curated set of RSS feeds + The
  Guardian API (news), OpenStreetMap (theater locations).
- **No `.env` in this repo.** Pass `DOTENV_PATH` pointing at the real one, or
  every route silently returns empty data. See the memory/CLAUDE.md note on
  this — it's not discoverable from the repo alone.

## Front end: one look, shared pieces

Every page is built from the same few functions, so pages can't drift apart:

| File | Gives you |
|---|---|
| `views/_ui.js` | `pageHead` (still or poster wall, title, one line, controls), `sectionHead`, `ratingBadge`, `esc` |
| `views/_cards.js` | `movieCard` and `showCard`: the one poster tile. `saveButton`: the larger My List button |
| `views/_services.js` | "Only my services": the switch and the service picker, on Home, TV and My List |
| `views/_wire.js` | `wire`: the one news layout, with the spoiler shield and topic chips |
| `views/_comingUp.js` | The dated list of movies and games |
| `views/_log.js` | "I watched this": the button, the star form and the logged lines |
| `style.css` | Tokens and everything on a page |
| `panels.css` | Pop-ups, comments, toasts, the Marvel tracker |
| `icons.css` | Only the icons in use (Font Awesome class names). Add a line to add one |

**Colour rule:** white is for reading, red is for pressing, gold is for numbers.
Titles are Bebas Neue, everything else Barlow. Sizes and corners come from the
tokens at the top of `style.css`. Big Screen keeps its own scoped styles.

**Pop-ups (`services/overlays.js`).** Movie, show, game, person and video all open
through `openOverlay`. It adds a step to the browser history, so Back closes the
pop-up, and movies and shows get a real address (`/movie/:id`, `/show/:id`) that
opens as a page when shared. It must be imported before the router is created:
its `popstate` listener has to run first.

**Home paints in two steps.** The route waits only for what the first screen
shows (`fetchHomeData`). `loadHomeRest` then fills dates, the movie browser and
news, each into its own section, so a slow one can't hold up the rest. Fonts are
served from `Assets/fonts`, not a third party.

**My List and "My services"** live on the visitor's device
(`services/watchlist.js`, `services/myServices.js`). TMDB numbers movies and shows
separately, so a saved title is its type *and* its number; entries from before
2026-12-24 have no type and are movies. The service filter for movies runs on the
server (`/movies/discover?services=8|1796`), which repeats the services in its
answer. A page that doesn't see them back shows nothing rather than every movie.

**The diary** (`services/diary.js`, key `cm_diary_v1`) is on the device too. Each
watch is its own entry, so a second viewing adds a line. My List shows it at
`?tab=diary` and adds it up at `?tab=stats` (`views/_diary.js`). Every change fires
`diary:change`; `attachLog` and My List redraw from that. Backups and the
Letterboxd file are made in the browser. `restoreBackup` accepts only the shapes
the site writes, because what's in the file ends up on the page. Home's "Up next"
is My List minus the diary.

**This Week (`/this-week`) loads while the server sleeps.** Every social post
links to it, so it can't depend on Render being awake:

| Piece | Job |
|---|---|
| `netlify/lib/week.js` | Asks the server for dates and shows, and decides when the saved copy is old (3 hours) |
| `netlify/lib/savedWeek.js` | Keeps that copy in Netlify Blobs, one for the whole site, previews included |
| `netlify/functions/this-week.mjs` | `GET /api/this-week`: the saved copy at once, renewed after the visitor has been answered |
| `netlify/functions/this-week-renew.mjs` | Renews it morning and evening. Runs twice each time, because the first run may only wake the server |
| `services/week.js` | Works out "this week" from the dates, in the visitor's browser, and writes the captions |

A copy the server can't renew stays up. With no copy at all, the page asks the
server itself. Dates are US dates of any kind, so the words say "out", never "in
theaters". Shows are only those Nielsen has counted.

**The post maker (`/post-maker`)** turns the same facts into a picture (drawn by
`services/postPicture.js`, loaded only there) and words to post by hand. It's not
in the menu or in search engines, and it has no connection to any social account.

**While the database is off,** `/status` says `accounts: false`, and the site puts
away log-in, sign-up, ratings and the Hot Takes link instead of letting people fill in a form that
can't work. They come back by themselves when the database does.

**Shared links.** Chat apps don't run JavaScript, so
`netlify/edge-functions/link-preview.js` writes a title's own words and picture
into the page for them, and this week's films for `/this-week`. Only their user agents match it; visitors never do.

**Not-found pages.** The build copies `index.html` to `404.html`. Netlify serves
it with a real 404 status for anything `_redirects` doesn't list. A new route
needs a line in both `index.js` and `_redirects`.

## Server entry point

`server/start.js` loads env vars, then imports `server/server.js`, which:
connects MongoDB, starts the HTTP listener, and warms the curated-route
cache. **`server/app.js` itself has no side effects** — it only builds and
exports the Express app (middleware, routes). This split exists so a test can
`import app from "./app.js"` and make real requests against real routes
without opening a network listener or touching the production database (see
`server/app.test.js`).

## Route map and auth model

| Mount | Gate | Notes |
|---|---|---|
| `/movies`, `/person`, `/tv`, `/news` | none | Public, read-only, TMDB/RSS-backed |
| `/comments` | `requireDatabase` | Bot + real-user comments |
| `/auth` | rate-limited (10/15min/IP) + `requireDatabase` | signup/login |
| `/users` | `requireAuth` + hardcoded admin username check | Admin account directory |
| `/user-media` | `requireDatabase` | Native 1-10 ratings, watched/watchlist |
| `/research-cache` | `requireDatabase` + `requireInternalKey` | Bot-comment research fact cache — internal tooling, gated by a shared secret (`RESEARCH_CACHE_KEY`), not a user login. No human reviewer behind a research pass, so this isn't JWT-based. |
| `/editorial-queue` | `requireDatabase` + `requireAuth` + account-policy check | Private queue for researched news candidates. Only the account named in `server/config/publishingPolicy.js` may use it at all. |

Three different auth patterns exist on purpose, for three different trust
models: a user session (`requireAuth`, JWT), an admin check layered on top of
a session (hardcoded username), and a shared-secret header for tooling that
has no human login behind it (`requireInternalKey`). Don't collapse these
into one pattern without checking which trust model actually applies.

## The editorial queue (Gate 2)

`server/models/editorialCandidate.js` — one record per
(storyId, account, platform, angle), enforced by a compound unique Mongo
index (not just an application-level pre-check — see `docs/decisions.md`).
Holds sources, per-claim verification status (`VERIFIED_REPORT` /
`NOT_VERIFIED` / `UNKNOWN` / `CONTRADICTED`), the draft text, and a status
that stops at `READY`. **`READY` means "editorially valid," not "cleared to
publish"** — `AUTHORIZED` / `SCHEDULED` / `PUBLISHED` / `FAILED` /
`CANCELLED` / `MEASURED` exist in the schema's enum for later gates but
nothing in this codebase produces them yet.

`server/services/editorialValidation.js` enforces account/platform/length/
hashtag rules plus a certainty-language check (a draft can't assert an
`UNKNOWN`/`NOT_VERIFIED` claim as settled fact) — but this is explicitly a
defensive check, not the authority on truth: every submission also requires
`claimsReviewed: true`, attributed server-side to the authenticated caller
(`reviewedBy`/`reviewedAt`), never trusted from the request body.

`server/config/publishingPolicy.js` is the single source of truth for which
account may ever publish. `autoPublishingEnabled: false` until Buffer is
connected and verified — nothing currently reads that flag to actually post
anywhere, because no posting code exists yet.

## News discovery

`server/routes/news.js` aggregates RSS + Guardian per category (movies,
Marvel, TV, streaming, gaming), deduped by exact URL and by a normalized
first-8-keyword title signature (`titleKey()`). As of 2026-10-27, a matched
duplicate is attached to the surviving article as `relatedSources[]`
(url, publisher, publishedAt, which rule matched it) instead of being
silently discarded, and every article gets a genuine `firstSeenAt`
persisted in `server/models/newsFirstSeen.js` (Mongo, set once via
`$setOnInsert`, survives restarts — never backfilled from the article's own
`publishedAt`).

**Known limitation:** the title-similarity match only catches near-identical
wire-copy headlines. Differently-worded independent reports on the same
underlying development (e.g. 5 real outlets all covering one casting story
with 5 different headlines) are NOT currently grouped — each shows up as a
separate result with `relatedSources: []`. This is accurately reported
behavior, not a bug introduced by the first-seen work. See
`docs/project-status.md` for the proposed next step (entity-aware
clustering, deterministic-first).

## Tests

No test framework dependency — uses Node's built-in test runner
(`node --test`), available since Node 18+, this repo runs on Node 22.

```
DOTENV_PATH=/path/to/.env node --test --test-concurrency=1 server/*.test.js server/middleware/*.test.js server/routes/*.test.js server/services/*.test.js server/research/*.test.js
node --test views/*.test.js services/*.test.js netlify/lib/*.test.js   # no database or .env needed
```

**In a browser.** `tests/browser/site.test.mjs` does what a visitor does, in real
Chrome, against the built site and the real API server with a stand-in for TMDB
and the news (`stand-in.mjs`). No keys, no network, no database.

```
VITE_BACKEND_URL=http://127.0.0.1:4998 npm run build
npm install --prefix tests/browser
node --test tests/browser/site.test.mjs
```

`.github/workflows/check.yml` runs these, plus the server tests that need no
database, on every pull request.

**`--test-concurrency=1` is required, not optional.** Node's test runner
executes multiple test *files* concurrently by default. Several files here
(`editorialQueue.test.js`, `newsFirstSeen.test.js`,
`newsToEditorialQueue.integration.test.js`) share one real, isolated test
database and each wipes its own collection in `before()`/`after()` — run
concurrently, those cleanup hooks race each other and produce a flaky
failure that has nothing to do with the code under test (found while
preparing the 2026-10-27 checkpoint; every file passes individually, the
race only appears across files). Forcing `--test-concurrency=1` serializes
file execution and removes the race. A future fix would give each DB-backed
test file its own uniquely-named test database instead of sharing one.

`DOTENV_PATH` is required for any test file that touches MongoDB — those
tests connect to an isolated database (same Atlas cluster, a database name
suffixed `_test`), guarded against accidentally falling back to the
production database if the connection-string derivation ever fails (see the
guard at the top of `editorialQueue.test.js` / `newsFirstSeen.test.js`).
Pure-logic tests (`requireInternalKey.test.js`, `news.grouping.test.js`,
`server/research/*.test.js`) need no database and no env file.

## Big Screen (TV mode) and the Android TV wrapper

Added 2026-12-04 (working tree; see `docs/big-screen.md`).

- **`/big-screen`** is a client route whose handler dynamically imports
  `bigscreen/`, a separate Parcel chunk.
  - It renders straight into `#root` with no Header/Footer and doesn't go
    through `render()`/`Main`.
  - It has its own `keydown` focus engine and overlay stack (history
    entries per overlay).
  - Navigo's route-level `already` hook keeps popstate from remounting it.
  - Its `leave` hook unmounts it: listeners, timers and the
    `html.bs-active` root-font override are removed.
  - The global `before` hook has no case for it, so it's a no-op.
  - It reads only public, existing endpoints plus `views/_gamesData.js`.
    No auth, no writes.
- **`android-tv/`** is a standalone APK (`com.cinemetrics.bigscreen`)
  with no build-system dependency on the web app.
  - It loads a configured URL (default: production `/big-screen`) in a
    fullscreen WebView.
  - Contract with the page: the remote's BACK dispatches a cancelable
    `tvback` window event. The page calls `preventDefault()` when it
    handled it; otherwise the app goes back or exits.
  - No `addJavascriptInterface`. Cross-origin navigation is handed to TV
    Bro.
- **No hardware control exists anywhere in the public site or the APK.**
  Input switching, console wake and lighting are roadmap items. They must
  run on-device (inside the wrapper, allowlisted) or in a LAN-only helper,
  never as a public endpoint.

## What does NOT exist yet

No Buffer integration, no Threads publishing code, no scheduling, no
breaking-news scoring, no autonomous content producer. Grepping the repo for
Buffer/Threads publish signatures returns nothing — this is a verified
absence, not an assumption.
