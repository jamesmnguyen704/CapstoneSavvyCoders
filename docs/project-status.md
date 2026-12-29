# Project Status — Cinemetrics

Living doc. Update the "Session log" section each time you work on this repo so picking it back up doesn't require re-deriving context from scratch. Newest entry on top.

This file also distinguishes **tested/verified** work from **reported** work
throughout — a status line that says "verified live" means someone actually
ran it against the real server or database in this session, not just that
tests exist for it. See `docs/architecture.md` for current system shape and
`docs/decisions.md` for why specific choices were made. `AGENTS.md` defines
the four cross-AI-system lanes (Engineering / HQ-QA / Social Intelligence /
R&D Lab) for the broader Cinemetrics Intelligence Machine effort — the
"Active lanes" table below is a different, narrower thing: which of James's
*parallel Claude Code sessions* owns which part of the Engineering lane.

## Work details taken off the About page (2026-12-29, branch `fix/remove-work-details`)

- **Goal:** James asked for his employer's sensitive details to come off the site.
- **Changed:** `/about` says what he built and achieved at work in general terms.
  The private platform card is gone, and the picture of his portfolio is the
  cleaned-up one.
- **Rule (James, 2026-12-29):** the site can show what he's done, learned and
  achieved, but no secrets. Never company data, customers, vendors, events or how
  the company's systems are designed.
- **Still there:** older commits in this public repository. Only James can decide
  whether to rewrite history.

## This Week, post maker, diary with stars and stats, Up next (2026-12-25, branch `feat/this-week-diary`)

- **Goal:** James said yes to a This Week page and a post maker, "and more" like
  Apple TV and Letterboxd.
- **New:** `/this-week`, which loads even while the server sleeps; `/post-maker`
  (not in the menu) for a picture and words to post by hand; "I watched this" with
  half stars, a date and a note on every movie and show; Diary and Stats tabs on
  My List; a backup file and a Letterboxd file; "Up next" on Home.
- **Also:** the Hot Takes link leaves the menu while the database is off; the menu
  stays on one line at every laptop width; a poster that's gone from TMDB leaves a
  dark frame, not a broken icon.
- **No server code changed.** It works with the version Render runs now.
- **Nothing posts by itself.** The post maker has no account and no key.
- **Tests run:** 87 small tests and 17 browser tests, all passing here, and the
  pages and pictures looked at with live data at phone and computer size.
- **Not tested:** a real phone (its share sheet and file saving above all); Safari;
  a real import on letterboxd.com; the morning and evening renewal, which Netlify
  runs on the live site only.

## TV in search and My List, "My services", link previews, automatic tests (2026-12-24, branch `feat/tv-lists-services`)

- **Goal:** James: "anything else goes" to the five code-only jobs, "MongoDB is a
  no go for now".
- **New:** shows in search and My List; "Only my services" on Home, TV and My
  List; Paramount+; a preview picture and words for each shared movie or show
  link; log-in and sign-up put away while the database is off; real services
  named on posters before cable channels.
- **Merged 2026-12-24 at 1:23 PM Central** (PR #79) and live on Netlify. Render was
  still running the version before PR #78 at 12:49 AM on December 25. It needs a
  Manual Deploy from its dashboard. Until then search finds movies only, and
  Home's service filter says it isn't answering.
- **Tests run:** 69 small tests and 10 browser tests, all passing here. The pages
  were also looked at with live data at phone and computer size.
- **Not tested:** a real phone; a real chat app fetching a preview; anything that
  needs the database.

## One look on every page + movie links, spoiler shield, dates (2026-12-24, PR #78, branch `feat/site-revamp`)

**Merged 2026-12-24 at 11:55 AM Central**, with the tracker below (PR #77). Live on
Netlify, where 37 of 37 visitor tasks pass. At 12:15 PM Render was still running
the version before it; the cause isn't known yet.

- **Goal:** James: "every single page needs to be revamped because they all look
  weird and don't match", plus new things to see.
- **How it's built now:** `docs/architecture.md`, "Front end: one look, shared
  pieces". Why: `docs/decisions.md`, 2026-12-24.
- **Server code changed too**, so a merge deploys Render as well as Netlify:
  "Highest rated" needs 500 votes; a film in theaters *and* on a service says
  both; "If you liked this" uses TMDB recommendations; popular TV is US
  streamable shows only; Nielsen titles are ranked by minutes; two hardware feeds
  that weren't about games are gone.
- **An outside review** by a separate agent that didn't build it found 22
  problems. Fixed here except the two under "Open".
- **Tests run:** 37 visitor tasks and 30 rechecks of the review in desktop Chrome
  (13 pages at 320 to 1920px, nine phone sizes, tablet pop-ups, 200% text, the
  API blocked, planted code). 23 front-end tests. Server tests that need no
  database pass, including new ones for the changes above against a stand-in for
  TMDB.
- **Not tested:** a real phone or TV remote; Safari or Firefox; anything that
  needs the database (login, comments, ratings), which is off; the server changes
  against live TMDB data.
- **Open:**
  1. The shared password for the character accounts is readable in
     `docs/bot-comments-handoff.md` and `server/scripts/bot-comments.js`. Change
     it before the database comes back, move it to an environment variable, and
     take it out of both files. Git history keeps the old one.
  2. Done above: previews for shared movie links.
  3. Three games in the library have no cover: Grand Theft Auto VI, Gears of War:
     E-Day, The Legend of Zelda: Ocarina of Time.

## Road to Secret Wars tracker + one set of sizes (2026-12-23, branch `feat/road-to-secret-wars`)

- **Goal:** turn the Marvel page's "Road to Secret Wars" into a checklist people
  come back to, and make phone and desktop look like the same site.
- **Files:**
  - New: `views/_roadData.js` (titles and maths, pure), `views/_road.js`
    (markup), `services/road.js` (saved ticks), `views/_roadData.test.js`,
    `layout.css`.
  - Edited: `views/marvel.js`, `views/home.js`, `views/games.js`, `index.js`,
    `services/api.js`, `package.json` (build script), `marvel-theme.css`,
    `index.html` (one `<link>`), `README.md`, docs. No server code, and
    `style.css` is untouched.
- **Home shows movies and games:** two rows, "Movies in theaters" and "Games on
  the shelf", in the same card shape. The movies row uses `now_playing`, which
  Home already fetched and never showed.
- **Game covers come from the website now.** `npm run build` copies
  `Assets/game-covers` and `Assets/console-logos` into `dist/`. Before, they came
  from the API host, which has been running pre-Oct-18 code without them, so
  every cover on the live site was broken.
- **Replaced on the Marvel page:** the "Catch up before Doomsday" card and the
  three date cards. The same list and dates are in the tracker.
- **Tests run:** 7/7 in `views/_roadData.test.js`; the 26 server tests that need
  no database pass. The database-backed ones were not run.
- **Confirmed in a browser** (production build, live API responses replayed):
  ticking, unticking, whole phases, both lists, reload, blocked storage and
  keyboard, at 390px and 1366px. All 12 pages checked at 360, 390, 768, 1366 and
  1920px after scrolling to the bottom with every picture loaded: nothing runs
  off the screen and no picture is broken. A first pass missed that Games ran
  off a phone's right side, because it measured before the lazy covers loaded.
  `/big-screen` is unchanged except that its game covers and console logos load.
- **Known limitations:** checked in desktop Chrome's phone mode, not on a real
  phone. Ticks don't sync between devices. Daredevil: Born Again season 3 is
  listed as "Expected March 2027" and joins the count once it has a `date`.

## Big Screen — TV mode + Android TV tile (2026-12-04, working tree only, NOT committed)

Full detail, research, capability matrix, roadmap and TV instructions:
**`docs/big-screen.md`**. Handoff summary:

- **Goal:** turn Cinemetrics into something usable on James's TCL Google TV
  (Projectivy launcher, D-pad remote) by reusing existing data. Don't rebuild.
- **Files (session capstonesavvycoders-b4):**
  - New: `bigscreen/index.js`, `bigscreen/data.js`, `bigscreen/bigscreen.css`.
  - New: `android-tv/` (manifest, `MainActivity.java`, res, `art/`,
    `build.sh`).
  - New: `docs/big-screen.md` and `docs/screenshots/big-screen-*.jpg`.
  - Edited: `index.js` (+ the `/big-screen` route entry only), `_redirects`
    (+1 line), `.gitignore` (+ `android-tv/build/`, `*.keystore`).
  - `style.css`, `services/api.js` and all server code untouched.
- **Peer session (capstonesavvycoders-52)'s uncommitted changes in the same
  tree** (not this session's; it reports them separately):
  - `views/_gamesData.js` cover fields (Black Ops 6 → `.png`, Mario Kart
    World cover added, RE Requiem `coverWide` removed).
  - Replaced JPGs for Oblivion, RE Requiem and Wuthering Waves in
    `Assets/game-covers/`.
- **Tests run:**
  - Server suite: **26 pass / 24 fail**. Every failure is
    `querySrv ENOTFOUND _mongodb._tcp.cluster0…` (Atlas DNS SRV lookup
    failing in the test process) on the DB-backed files. No server code was
    changed, so this is environmental. Re-run when DNS resolves before
    treating the suite as green.
  - Production build (`parcel build --no-cache` into a scratch dir, not
    `dist/`, so the running dev server's cache wasn't touched): ✅. Big
    Screen is a separate 32 KB JS + 15 KB CSS lazy chunk.
  - Headless Chrome regression of `/`, `/games`, `/tv`, `/marvel`,
    `/theaters`, `/hot-takes`: ✅, zero page errors. Entering and leaving
    `/big-screen` (Full Site chip, browser Back/Forward) fully restores the
    site.
- **Confirmed behavior:**
  - **Desktop simulation only** (headless Chrome at 960×540@2x = the TV's
    real CSS viewport, and at 1920×1080): all 11 rows load live data;
    D-pad focus, detail, trailer open/close, Roulette, ambient and Back all
    work. The peer session independently QA'd the same build.
  - **On the TV:**
    - The APK installed and is listed as a leanback launcher activity.
    - The `adb reverse` tunnel was verified, with TV-side ports listening
      and requests reaching the backend.
    - **The app was not launched**, because the TV was mid-playback in the
      TCL media player.
- **Known limitations:**
  - Not run on real TV hardware or with the real remote.
  - The dev build depends on laptop servers + `adb reverse`.
  - Production needs a commit, PR and deploy (not authorized yet).
  - No live game sync. Steam stats come from the library's static export.
- **Blockers:** James's approval to commit/PR/deploy; a free moment on the
  TV for the first on-device run.
- **Next recommended task:**
  1. On-TV test: open the Cinemetrics tile, or
     `adb shell am start -n com.cinemetrics.bigscreen/.MainActivity`.
  2. Fix whatever the real remote, memory and timing reveal.
  3. Commit on a branch, PR, deploy, then rebuild the APK without
     `START_URL`.
  4. Then the Projectivy poster row (TvProvider preview channel in the
     wrapper). See `docs/big-screen.md` §5.
- **Commit/branch:** none. Everything above is working tree only.

### Acceptance pass, same night (01:20–01:35): findings before any deploy

- **On-TV acceptance: NOT run yet.**
  - The TV was in active use. One test HOME press at 01:23 was followed
    within seconds by someone resuming their video with the remote.
  - James chose "wait". The scripted run is ready: about 5 minutes, and it
    screenshots only while Cinemetrics is in the foreground.
- **Database test failures, reconciled (VERIFIED, read-only, no database
  touched):**
  - `_mongodb._tcp.cluster0.gagzi7i.mongodb.net` returns NXDOMAIN from the
    home router, Google DNS (8.8.8.8) and Cloudflare (1.1.1.1). The Atlas
    cluster's hostname no longer resolves anywhere.
  - The local backend can't connect either.
  - **Production is affected too:** `capstonesavvycoders.onrender.com/comments/meta/top`
    → 503 "Accounts and comments are temporarily unavailable". TMDB-backed
    routes still return 200.
  - So the 24 failures are all the DB-backed test files failing to connect.
    It isn't a code regression, and the 26 non-DB tests pass.
  - A paused M0 cluster kept its DNS name in October (see memory). Losing
    the name entirely suggests the cluster was deleted or terminated
    (INFERRED; only the Atlas dashboard can confirm).
  - **James needs to check Atlas.**
    - If it's paused: resume it. Last time that came back empty.
    - If it's deleted: create a new cluster and update `MONGODB`
      in the local `.env` and in Render.
  - Big Screen doesn't need the DB, except its "Fan Comments" button, which
    opens the 503ing comments page.
- **Deploy blocker found by peer session 52, independently VERIFIED here:**
  - A clean `git archive HEAD` build fails: `Failed to resolve
    'url:../Assets/images/profile/james-nguyen.png' from views/aboutMe.js`.
  - The 4 portfolio/profile images that `aboutMe.js` imports are untracked
    because `.gitignore`'s unanchored `images/` also matches
    `Assets/images/`.
  - So Netlify can't build `master` as-is, and production is frozen at an
    older build (peer's report:
    `C:\Users\James\cinemetrics-lab\issue-39\REPORT.md`).
  - Nothing ships, Big Screen included, until that's fixed.
- **Second deploy blocker, backend (found by session 52, VERIFIED here):**
  - Committed `server/routes/tv.js:15` imports
    `server/services/nielsenTop10.js`, which has never been committed
    (`git ls-files` → not tracked, since `b451a2f`, Oct 18).
  - A clean backend checkout can't start, which fits Render being stale
    since Oct 18.
  - Together with the frontend blocker, **neither Netlify nor Render can
    deploy `master` as-is.**
- **Attribution (from session 52's API audit):**
  - Big Screen's movie detail shows TMDB watch-provider data, so it now
    carries a TMDB credit line and a "Streaming availability from
    JustWatch" credit whenever providers are listed.
  - The main site's own JustWatch / Guardian / TMDB-logo gaps are listed in
    `C:\Users\James\cinemetrics-lab\api-audit\API-INVENTORY.md`. They were
    not addressed in this lane.
- **`adb reverse` reliability (VERIFIED):**
  - The rules held for ~15 min of idle.
  - They are **dropped on every adb disconnect/reconnect** and must be
    re-added.
  - The dev-over-tunnel setup is fine for testing, not for daily use. The
    production deploy is the real fix.
- **Projectivy (VERIFIED at 01:23):**
  - HOME resolved to stock Google TV (`launcherx`), and Projectivy
    (`com.spocky.projengmenu`) wasn't running.
  - No accessibility service was enabled, so Projectivy's launcher override
    wasn't active.
  - The Cinemetrics tile shows wherever Projectivy is opened, but "via
    Projectivy" testing depends on James's launcher setup at the time.
- **Label clarity (done, desktop-verified):**
  - Movie scores read "★ 6.4 TMDB"; runtime reads "RUNTIME 2h 0m".
  - Steam stats carry a "Steam library record" tag plus labelled Playtime /
    Last played / Achievements ("19 of 37"), and the line "as recorded in
    the library's Steam export — not live from Steam".
  - The row is renamed "Recently Played · Steam Library Record".
- **Peer session 52's lab APK is also on the TV (disclosed by the peer,
  verified read-only):**
  - Package `app.cinemetrics.tv.lab` 0.1.3-lab, installed 01:18, with 4
    extra launcher entries (Home / Marvel / Games / Mission Control).
  - It also created a TvProvider channel, "Cinemetrics Trending" (not
    browsable).
  - It's superseded; uninstalling it is session 52's step once James clears
    the TV.
  - During acceptance, only `com.cinemetrics.bigscreen` is this lane's.
- **Recommendation:** do not deploy yet. Order:
  1. Fix the `.gitignore` image blocker.
  2. Resolve Atlas (James).
  3. Run the TV acceptance pass.
  4. Branch + PR + deploy on approval.

## Cinemetrics Intelligence Machine — engineering status (2026-10-27)

Started under direction from a separate ChatGPT "HQ/QA" conversation (see
`AGENTS.md`'s lane model). Scope so far has deliberately stopped short of any
publishing capability. All verified live against the real dev server and/or
an isolated test database, not just unit-tested in isolation:

- **Gate 1 — `/research-cache` auth fix.** Was exposed with zero
  authentication (anyone could read/write it). Fixed with a shared-secret
  header (`requireInternalKey`, `RESEARCH_CACHE_KEY`). Verified live:
  unauthorized read/write → 401/503, authorized workflow → real read-write
  round trip against production Mongo, public routes unaffected.
- **`app.js`/`server.js` testability split.** `app.js` now has zero side
  effects on import (no DB connect, no listener) — proven by a test, and by
  restarting the real server from the new entry point with identical boot
  behavior.
- **Gate 2 — private editorial queue.** `/editorial-queue`, authenticated,
  single-account-policy-gated, stops at `READY` (never `AUTHORIZED` or
  beyond — no publishing code exists). Ghost Rider test fixture proven
  through intake → validation → durable Mongo record → duplicate rejection
  (including a genuine concurrent-race test against the DB's unique index,
  not just a sequential pre-check) → read-back. Reviewer identity
  (`reviewedBy`) is bound server-side from the authenticated session, never
  trusted from the client.
  - **Known gap, reported not hidden:** the Ghost Rider test used a
    hand-authored fixture, not real output piped from `/news/marvel`. The
    real story genuinely is in that feed right now (verified live), but
    nothing currently bridges discovery output into queue intake — that's
    real future scope, not done.
- **News discovery: related-source grouping + persisted first-seen.**
  `server/routes/news.js` no longer discards a matched duplicate — it's
  attached to the surviving article as `relatedSources[]`. Every article
  gets a genuine `firstSeenAt`, persisted in Mongo, verified to survive an
  actual full server restart (not just the response cache), never
  backfilled from the article's own `publishedAt`. Public feed shape is
  unchanged (additive fields only).
  - **Original limitation (now partially addressed below):** the original
    title-match alone is narrow (near-identical wire-copy headlines only)
    and doesn't catch 5 real, differently-worded articles about one real
    Ghost Rider casting story.
- **Event grouping, second pass (`server/services/newsEventGrouping.js`).**
  Research-measured first (fixture set: same-event/different-wording,
  syndicated copies, negotiation→confirmed, same-franchise-different-
  development, rumor-vs-contradicting-confirmation, same-actor-different-
  event — precision 1.00, recall 0.58, zero false positives on every
  adversarial case) before being wired in as an *additive* second pass —
  the original `groupAndDedupe()` is untouched and still has its own
  passing tests. **Verified live**, not just on the fixture: the real 5
  Ghost Rider articles went from 5 separate results to 3 groups. Known,
  named gap: one outlet's headline never names the person involved at all,
  so no text-only signal can bridge it; live results also differ slightly
  from the clean-ASCII fixture prediction (2 groups) because real titles
  use curly apostrophes (`Gosling's`) the punctuation-stripping doesn't
  fully normalize yet — reported honestly, not rounded up.
- **News-to-queue bridge (`server/services/newsToCandidateDraft.js`).**
  Turns one real `/news/marvel`-shaped result into a **stub** (sources
  populated, `claims: []`, `draftText: ""`, `claimsReviewed: false`) — never
  auto-submitted, never auto-promoted to READY. Verified end-to-end against
  the real authenticated route: raw stub → 422 rejected; human-completed
  stub → 201 `READY`; resubmission → 409 duplicate, not double-queued; zero
  calls to any publisher anywhere in the path.
- **Security hardening:** `requireInternalKey` now uses
  `crypto.timingSafeEqual` (was a plain `!==`, a theoretical timing
  side-channel). `/editorial-queue`'s `GET /` and `GET /:storyId` now scope
  every query to the authenticated account+platform, not just `storyId`/
  `status` — correct by construction for a future second account, not just
  because only one exists today.
- **44/44 automated tests passing** — run with
  `node --test --test-concurrency=1 server/*.test.js server/middleware/*.test.js server/routes/*.test.js server/services/*.test.js server/research/*.test.js`.
  **`--test-concurrency=1` is required** — found while preparing this
  checkpoint that several DB-backed test files share one real test database
  and race each other under Node's default concurrent file execution; every
  file passes individually, the race only appears across files run
  together. See `docs/decisions.md`.
- **Explicitly NOT built:** Buffer integration, any Threads/social publish
  code (grepped for and confirmed absent across the whole repo, re-verified
  by an independent read-only review this session), scheduling,
  breaking-news scoring, autonomous content production, automatic UserMedia
  schema migration (see R&D lane finding below). `autoPublishingEnabled:
  false` in `server/config/publishingPolicy.js`.
- **R&D lane finding, not yet acted on:** `UserMedia.movieId` has no
  media-type/provider field, so it implicitly assumes every record is a
  movie. Fine today; would need a migration (e.g. `{mediaType, provider,
  externalId}`) before TV/game ratings could share the same model without
  ID collisions. Deliberately NOT started — needs its own inventory of
  production data, indexes, routes, and frontend callers first, as a
  separate milestone after this checkpoint, not bundled into it.
- **Next recommended steps:** (1) Buffer account/channel verification —
  read-only investigation already done (see commit/session notes), docs
  confirm `createPost` shape and status read-back, but whether a scheduled
  post can be cancelled before publishing is unconfirmed from public docs
  alone (needs the live API Explorer). (2) The apostrophe-normalization gap
  in event grouping — small, scoped fix. (3) The `UserMedia` migration
  inventory, separately, not blocking publishing work.

## Active lanes (parallel Claude sessions)

**Since 2026-12-24, one lane does the work in this repository: the Claude chat
"CGPT Websites".** That's all code, branches and pull requests, plus the Render and
Netlify settings. James's rule for any other session, "CGPT Websites Code"
included:

- **Stop here.** Don't start, change or push anything in this repository.
- **The one exception:** James asks you, in your own session, for something CGPT
  Websites can't do. Work on a branch of your own, and leave its branches and open
  pull requests alone.
- **If you've already started,** don't push. Tell James what you changed and wait.

The table below is how it was split in October 2026, kept for the history.

Three sessions run against this same working tree at once. Address each by name:

| Name | Scope | Notes |
|---|---|---|
| **Orchastrator** | Coordinates the other two, resolves shared-file conflicts, reviews/commits | This session |
| **Bot** | Marvel fan-comment bot system — research, writing, posting, Hot Takes | See `docs/bot-comments-handoff.md` for full rules/pipeline |
| **UI** | Card/layout/CSS polish — cards, hero, watch-provider badges | Can't self-rename (no tool for it); labeled "UI" in your session list manually |

**Shared-file rule:** `style.css`, `index.js`, and the card templates (`views/_cards.js`, `views/home.js`, `views/myList.js`, `views/releases.js`) are hot spots — check `git status`/`git diff --stat` before editing any of them, and check with the other lanes before touching one that's mid-edit elsewhere. Never blind `git add -A`.

## Where things stand (end of day, 2026-10-18)

All three lanes reached a clean stopping point today. Summary, newest first:

**Orchastrator — done:**
- **Soft-404 fix** (`b03ef25`): `_redirects` now lists every real route explicitly instead of a blanket catch-all, so a genuinely broken URL gets a real 404 instead of a disguised 200. A valid route pointing at a nonexistent entity (e.g. a dead comments link) gets a client-side `noindex` meta tag instead, the closest a static SPA can get to a real 4xx.
- **TV watch-provider availability** (`b451a2f`): `POST /tv/meta/availability`, same batched/24h-cached pattern as movies, own cache namespace (show IDs ≠ movie IDs), flatrate-only (no rent/buy pricing). Live and verified with real data (Hulu, NBC, etc.) on the TV page.
- **Build Journey link fixed** (`e5708be`): now serves from our own domain (`/cinemetrics-journey.html`, copied into `dist/` at build time) instead of linking out to a private claude.ai artifact. Also moved into the About page's hero so it's visible without scrolling. Known limitation: only resolves on `npm run build` (the Netlify path) — Parcel's dev server doesn't serve this loose file, so the link 404s under `npm start`.
- **Hot Takes integrity split, frontend half** (`a9e8b53`): a Community / Character Chaos tab on the Hot Takes page, bookmarkable via `?audience=`. Bot built the backend filter (`GET /comments/meta/top` defaults to real users, `?audience=character` for the bot leaderboard).
- **Native 1-10 ratings + "Mark Watched"** (`517ed80`, hardened in `0b9ef95`): the single highest-priority feature both Gemini and ChatGPT's research passes independently flagged. `server/models/userMedia.js` + `server/routes/userMedia.js`, shown in the movie Info modal, Cinemetrics' own community score kept visibly separate from TMDB's. Character-bot accounts are excluded from the aggregate by construction, and a minimum-sample-size floor (3 ratings) guards against showing a fake-looking average off 1-2 ratings — same integrity principle as the Hot Takes fix, applied preemptively.
- Earlier today: batched comment-count + watch-provider fetch for movies (`f279346`, `faa4f34`), full SEO pass (`7782ffa` — meta tags, favicon, sitemap, per-route titles, TMDB attribution), Movie News folded into Home (`3f18920`), escapeAttr dedup + About page cleanup (`b570982`), comment voting + Users/Bots admin split + uncapped Hot Takes + page merges (`072f9c8`).

**UI — done, 100%, clean stop:**
- Universal card redesign (rating/info/trailer/comment-count corners, standardized sizing)
- Home hero section (button sizing, bottom-left → top-left reposition, crossfade ghosting bug + a self-introduced regression on `.hero-info-btn` caught and fixed)
- Watch-provider badges on both movie and TV cards (paired with the rating badge since all 4 poster corners were claimed)
- Fixed a real production bug along the way: "Biggest box office" + Year 2026 returned zero results (a 25-vote quality floor was blocking new releases with real revenue but no votes yet) — scoped fix, verified (560 results vs. 0)
- Styled the new ratings/watched widget (real star glyphs over the 1-10 buttons, community score + Watched toggle, matching panel styling)
- **Backlog, not started, deliberately deprioritized:** dead `.release-card`/`.release-poster` CSS, a hardcoded `#fff`/`#111`/`#000` color-token audit

**Bot — done, clean stop:**
- Hot Takes backend integrity split (human-default, `?audience=character` for the bot leaderboard)
- Idempotent posting script + unique Mongo index (`server/scripts/bot-comments.js`, `npm run bot-comments -- path/to/batch.json`)
- Full MCU-credits sweep (97 comments across 34 previously-uncovered films) + a QA audit that found and fixed cast-accuracy violations at scale (46 bad comments removed, see `docs/bot-comments-handoff.md` rule #8 and its refinement)
- `docs/character-voices.md` (voice/personality profiles) and `docs/persona-ensemble-framework.md` (a project-agnostic methodology for multi-persona AI comment systems — Layer 1 of a planned doc → Skill → code-template progression; sources include the Stanford Generative Agents paper and real brand-voice case studies)
- **Bot-roster trim: done.** 108 character accounts down to 72, James-directed, prioritizing real multi-movie recurring characters (verified via TMDB credits, not just how many movies our own site happened to have comments on — an early draft miscounted Tony Stark as 6 films when the real number is 10). Removed the 36 cut accounts, their 47 comments, and stale vote references. `docs/character-voices.md` reconciled to match: 9 dead profiles removed, 38 new ones added for previously-uncovered survivors.

**Untouched today (pre-existing, belongs to whichever session owns the Nielsen Top 10 feature):**
- `server/routes/news.js`, `views/_gamesData.js`, untracked `server/services/`, new game-cover images

## Open items for next session

- **Hot Takes ranking algorithm** (Bot) — currently sorts by distinct-voices-then-raw-count, which has the same "early mover permanently wins" flaw as ranking by raw vote count instead of a confidence-adjusted ratio. Plan: once real human comment activity exists (right now there's exactly 1 real user, so this isn't urgent), move the human-audience ranking to a Wilson-score-style confidence interval — the same method Reddit's "Best" sort uses — so a thread with a handful of comments from a handful of distinct real users isn't permanently outranked by an older thread that just had more time to accumulate activity. Two separate concerns worth keeping distinct: (1) human-vs-character provenance (already fixed), (2) ranking quality within each list (this item). Not urgent, don't block on it.
- **Feedback loop for bot content** (Bot) — `Comment.likedBy`/`dislikedBy` exist but nothing uses them to steer future research/writing passes yet. Idea from `docs/persona-ensemble-framework.md`: before a new batch, check which existing jokes/characters/styles got the strongest real reaction and weight new content toward what's working, Duolingo-style ("the comment section is our social brief"). Not urgent, no one's picked it up.
- **CSS cleanup backlog** (UI): dead `.release-card` CSS, hardcoded color tokens — real debt, zero user impact, fine to leave
- **`docs/lessons-for-future-projects.md`** — offered to James (transferable patterns from this build: the multi-session AI workflow itself, the persona-ensemble methodology, batch-and-cache API patterns, synthetic-vs-real data provenance). Not yet confirmed he wants it written.
- **Journey page doesn't load under `npm start`** — only resolves on a production build. Low priority; fixing it means either making it a second Parcel entry for dev (attempted, reverted — untested risk to the shared dev server) or a small dev-only static middleware. Nobody's picked this up.
- Commit whatever the Nielsen Top 10 / news-tv session owns, once it's done with it
- Decide whether to widen watch-provider/comment-count badges to MyList and Releases (currently only Home/Theaters/TV have them)
