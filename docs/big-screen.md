# Big Screen — Cinemetrics on the TV

Feature doc for the 10-foot TV mode (`/big-screen`) and its Android TV
wrapper (`android-tv/`). Started 2026-12-04. Status tags used throughout:
**VERIFIED** (checked against the repo, the real TV, or a primary source),
**INFERRED** (reasoned from sources, not tested), **CONFLICTED** (sources
disagree), **UNKNOWN**.

Screenshots: `docs/screenshots/big-screen-*.jpg` (desktop Chrome at
1920×1080. **Not** screenshots from the TV itself; see "Testing").

---

## 1. What already existed (reuse map)

Big Screen is a new **presentation** of existing data. It adds no endpoints,
no database, and no second game inventory.

| Need | Existing source reused | Notes |
|---|---|---|
| Featured premiere + trailer + cast | `GET /movies/doomsday` via `fetchDoomsday()` | Has `trailer.key`, 8 backdrops, 38 cast |
| Trending / Top Rated movies | `/movies/trending`, `/movies/top_rated` via `fetchHomeData()`, `fetchTopRated()` | |
| Popular TV | `GET /tv` via `fetchTvShows()` | |
| MCU timeline | `/movies/marvel` via `fetchMarvelMovies()` | 40 films, shown newest-first |
| Coming Soon | `/movies/upcoming-curated` via `fetchUpcomingCurated()` | Future-dated only |
| Marvel + gaming news | `/news/marvel`, `/news/gaming` via `fetchNewsTab()` | Image-bearing stories only |
| Movie detail | `/movies/:id/details` via `fetchMovieDetails()` | Genres, director, cert, cast, stream providers |
| Trailers | `/movies/:id/videos` via `fetchMovieVideos()` | YouTube keys |
| Game library (58 titles) | `views/_gamesData.js` (`GAMES`, `RIGS`, `PLATFORMS`) | Counts verified live: psn 23, switch 19, steam 13, xbox 5, discord 3 |
| Cover art / console logos | `Assets/game-covers/`, `Assets/console-logos/` via `gameCoverUrl()`, `assetUrl()` | Production: the website itself (`npm run build` copies both folders into `dist/`). Development: the backend's scoped static routes |
| HTML escaping | `escapeAttr()` from `views/_cards.js` | |

Not reused, on purpose: the editorial queue, `/research-cache`, the
bot-comment system, user auth (Big Screen is fully public and read-only),
and `/users`.

## 2. What was built

**`/big-screen` route** (`bigscreen/index.js`, `bigscreen/data.js`,
`bigscreen/bigscreen.css`, plus a ~10-line route entry in `index.js` and one
line in `_redirects`):

- Its own lazy Parcel chunk (32 KB JS + 15 KB CSS in a production build). The
  main bundle doesn't carry it. It takes over `#root` without Header/Footer
  and hands the page back on leave (verified: root font, header, footer and
  scroll all restored).
- **No changes to `style.css`.** Every rule is scoped under `.bs` /
  `html.bs-active`.
- Layout units: `1rem = viewport/120`, so one layout is exact at the TV's
  960×540@2x CSS viewport, at 1080p, and at 4K.
- **Hero:** full-bleed backdrop that follows focus, with a debounced
  two-layer crossfade (the next image is decoded before it fades in). The
  featured premiere (Avengers: Doomsday) gets a live countdown and
  Play Trailer / Details / Surprise Me.
- **Rows** (in the brief's order): PlayStation 5 · Nintendo Switch 2 ·
  PC/Steam/Xbox · **Recently Played on Steam** · Trending Movies · Popular
  on TV · Marvel Cinematic Universe · Marvel Intel (news) · Coming Soon ·
  All-Time Top Rated · Gaming Wire.
- **Doomsday Catch-Up (added 2026-12-04, from the Social/Tech cross-project
  ideas):**
  - The first row, plus a "Catch-Up Guide" button on the featured hero.
  - Released MCU films ranked by how many of Doomsday's top-18 billed cast
    appear in them. Each cast member's TMDB filmography (`/person/:id/details`)
    is intersected with the `/movies/marvel` list, so every "Doomsday cast
    in this film: X as Y" line is a real credit.
  - The row header does the runtime math against the countdown, e.g.
    "12 films · 27 hrs · ~1.9 hrs a night to Dec 18".
  - Caveat: person filmographies are capped at 30 popular credits, so an
    obscure cameo can be missed, but never invented.
- **Backlog Roulette (the "Backlog" chip):**
  - The roulette reel run over the game library.
  - Titles with low recorded Steam playtime are weighted 3×, featured
    games 2×.
  - Each pick states its real reason, e.g. "Only 8 min on record —
    unfinished business." No installed or unplayed claims.
  - "Spin Again" stays in game mode. The "Upcoming" chip was dropped for
    it; Coming Soon is still a row.
- **Recently Played on Steam:**
  - Built from the library's own `notes.steam` export strings, parsed into
    labelled stats ("29.5 hrs played · Last played May 11, 2025 ·
    🏆 19/37"). 12 titles, sorted by last played.
  - Dated by that export, not live.
  - Other notes are only shown when they're an "also on X" remark.
    Provenance notes ("separate recalled mention…") stay off the TV.
- **Games are never embellished.**
  - The library has no synopses. The hero shows real gaming-wire headlines
    that mention the title, or "Part of the X library."
  - Ownership labels are only the two flags the Games page already uses:
    "In library", or "From memory" for `recalled: true`.
  - No installed or played status is shown anywhere.
- **Detail overlay:**
  - Movies: tagline, runtime, certification, genres, director, streaming
    providers, top-7 cast, Play Trailer, Fan Comments (opens the site's
    comments page).
  - Games: matching headlines.
  - News: Read Article.
- **Trailer player:**
  - One YouTube (nocookie) embed at a time.
  - Focus stays on the page, so the remote keeps working. OK toggles
    play/pause via the iframe API; the control bar auto-hides.
- **Quick actions:**
  - **Roulette:** a reel animation lands on a random movie, then Spin Again.
  - **Trailers:** Trailer Night, shuffled trending/upcoming trailers with
    Next.
  - Jumps to Games / Marvel / Upcoming.
  - **Ambient:** a Ken Burns backdrop slideshow with a clock. It also starts
    automatically after 4 minutes idle (`?ambient=<secs>` overrides this
    for testing).
  - Full Site.
- **Input:**
  - D-pad / arrow keys, Enter / OK, and Back via Escape / Backspace /
    `GoBack` / the wrapper's `tvback` event.
  - Mouse click and wheel also work.
  - Hand-rolled `{zone, row, col-per-row}` focus model with a fixed focus
    position, Netflix style: tracks slide under a pinned focus slot.
  - Every overlay has an on-screen Back/Close button, because TV Bro never
    passes the remote's Back to the page.
- **Performance:**
  - Only `transform`/`opacity` animate.
  - Images load only for rows near focus, and only ~10 cards ahead.
  - Card posters are w342. The detail poster is sized to the pixels it paints
    (w500 on the TCL, w780 on a 4K monitor). Backdrops are w1280 up to a
    1920px-wide panel and `original` only above that, so the TV stays on
    w1280. `?bd=w780|w1280|original` overrides it for on-TV memory trials
    without a rebuild (an `original` backdrop is typically 1920×1080 but can
    be 3840×2160, ~33 MB decoded, on a TV with ~600 MB free).
  - One blur layer (game backdrops).
  - No autoplay video outside the explicit trailer player.
  - Held keys are throttled to ~9/s.
- **Resilience:**
  - Every row loads independently. A feed that is still on skeletons after
    12 s (a cold Render backend, a hung request) flips to "trying again…"
    and retries at +8 s, +20 s and +45 s. A late answer from any attempt
    still fills the row in. After the last retry the row shows an inline
    message and is skipped by navigation. Failed or empty answers are never
    memoized, so a retry really re-asks.
  - The static game rows render instantly, and a game stands in as the hero
    until the featured premiere lands, so the screen is never empty. The last
    featured premiere is cached in `localStorage` (3 days) and paints at
    once on the next cold start.
  - Leaving `/big-screen` closes any open overlay first, so the screensaver
    and trailer timers stop with it.
  - Detail screens are bounded: the cast row gives way before Back can be
    pushed off-screen, and the TMDB credit sits at the top. Text is at least
    1.4rem with 4.5:1 contrast against the real backdrop.
  - Broken or missing art becomes a designed title tile.
  - Banner-shaped covers are letterboxed automatically.

**Android TV wrapper** (`android-tv/`):

- A 131 KB APK, `com.cinemetrics.bigscreen`: one Java file, a fullscreen
  WebView, `LEANBACK_LAUNCHER`, and a 320×180 `android:banner`
  (`android-tv/art/banner.html` → PNG).
- No JS bridge. Only the configured origin loads in-app; other links open
  in TV Bro.
- Remote BACK → cancelable `tvback` DOM event. The page closes its
  overlay, or the app goes back / exits.
- Cleartext is allowed for `localhost` only (dev over `adb reverse`).
- Built without Android Studio or Gradle (`android-tv/build.sh`).

## 3. Consolidated research findings

**Note on the brief vs. the repo:** the counts the brief quoted (58 games,
45 covers) match the header comment in `_gamesData.js`. Live counts on
2026-12-04: 58 titles, 52 files in `Assets/game-covers/`.

### The TV (VERIFIED over ADB, 2026-12-04)

| Fact | Value |
|---|---|
| OS / ABI / RAM | Android 14, `armeabi-v7a`, 1.9 GB RAM (~650 MB available) |
| Display | Physical 3840×2160, override 1920×1080, density 320, so the web CSS viewport is ~960×540 at dpr 2 |
| Browser engines | System WebView 144.0.7559.109; TV Bro 3.1.1 (`com.phlox.tvwebbrowser`); Projectivy 4.74 (`com.spocky.projengmenu`) |
| Projectivy icon pack | `dev.projectivy.blueprint.app` is an icon pack (Blueprint/Kuper), **not** a Projectivy API |
| Default browser | None is set, so a URL intent must name TV Bro's package |

### 10-foot UI

- VERIFIED from Chromium source + Amazon docs: remote keys arrive as
  `ArrowUp/Down/Left/Right` (37–40), OK as `Enter` (13), and Play/Pause as
  `MediaPlayPause` (179).
- VERIFIED from TV Bro source:
  - BACK is consumed by the host app and doesn't reach the page.
  - By default TV Bro drives a **virtual mouse cursor** with the D-pad. A
    page receives arrow keys only after the user turns on **Direct
    navigation** in the cursor menu, and a page cannot enable it itself.
  - Big Screen shows a one-time hint when it sees mouse movement but no
    arrow keys.
- The Android TV WebView reports ~960×540 @2x even on 4K panels (VERIFIED
  across several developer reports; matches the density above).
- Spec followed: Apple tvOS / Android TV guidance (VERIFIED):
  - 1.1× focus scale with a solid ring.
  - 150–300 ms transform transitions.
  - Body ≥ 23 px-equivalent at 1080p.
  - ~5 % horizontal safe area.

### Projectivy Launcher (VERIFIED against the developer's GitHub, release notes and site unless marked)

- **Premium** (one-time purchase) covers custom wallpapers, card-icon
  customization, fonts and parental controls.
  - So a custom banner on someone else's app or shortcut is not free.
  - A **free** custom tile needs an APK with its own `android:banner`.
    That's why `android-tv/` exists.
- **The only public plugin API is the wallpaper provider**
  (`spocky/projectivy-plugin-wallpaper-provider`).
  - It receives `CARD_FOCUSED` (with the focused app's package name since
    4.70), `NOW_PLAYING_CHANGED`, `TIME_ELAPSED` and idle events.
  - It returns backgrounds only, never cards or rows.
  - Whether third-party wallpaper plugins need Premium: CONFLICTED (the
    site lists "custom wallpapers" under Premium).
- **Projectivy displays Android TV preview channels and Watch Next**
  (TvProvider), per changelogs 4.30 → 4.74.
  - This is the only route to **Cinemetrics poster rows on the Projectivy
    home screen**: a `PreviewChannel` plus `PreviewProgram`s with TMDB
    `posterArtUri`s and deep-link intents, published by the wrapper APK.
  - It's plain platform API (`android.media.tv.TvContract`, API 26+),
    free, and **not built yet**.
  - Whether Projectivy shows a newly created channel without a user
    toggle: UNKNOWN until tried.
- Google TV's own home screen does not show third-party preview channels
  (INFERRED: no official statement found). Watch Next on Google TV needs
  Google certification (INFERRED).
- No URL/web-link tile exists in Projectivy (INFERRED: undocumented and not
  found).
- TV Bro gained a "Bookmarks as a home-screen channel" feature on
  2026-10-26 (VERIFIED commit). It uses favicon tiles, not posters, and
  may not be in the installed 3.1.1 yet.

### Wrapper options compared

| Option | Verdict |
|---|---|
| Browser bookmark in TV Bro | Works today. No tile, no banner, cursor-mode friction, Back owned by TV Bro. |
| Trampoline APK → TV Bro | Gives a tile, but inherits every TV Bro limitation. |
| **WebView wrapper APK** | **Chosen.** Gives a tile and banner, fullscreen, real D-pad keys, and Back routed to the page. |
| Trusted Web Activity | Pointless here: needs Chrome, which Google TV doesn't ship. |
| TV App Repo (2018) | Unmaintained; needs Gradle. |
| Full native Android TV app | Not justified until the wrapper proves the value. |

### Gaming platforms: what is genuinely possible (free)

| | Artwork | Library / playtime | Switch TV input | Wake console | Launch a specific game |
|---|---|---|---|---|---|
| PS5 | ✅ own covers | Unofficial only (`psn-api` / PSNAWP need an NPSSO token that is equivalent to a password, ToS risk) | ✅ ADB intent | `playactor` (needs pairing); CEC `cmd hdmi_control deviceselect` UNKNOWN on this TCL | ❌ no API exists |
| Switch 2 | ✅ | ❌ (nxapi parental-controls records only, unofficial) | ✅ ADB intent | ❌ | ❌ |
| Steam / PC | ✅ | ✅ official Steam Web API (free key) | ✅ | Wake-on-LAN if the laptop supports it (INFERRED) | ✅ `steam://rungameid/<id>` **on the PC** |
| Xbox / Game Pass PC | ✅ | OpenXBL (third party, 150 req/h) | ✅ | as PC | `shell:AppsFolder` launch on the PC (INFERRED) |
| Apple TV | n/a | now-playing only (pyatv) | ✅ | ✅ pyatv | app-level only (pyatv) |

- Govee: a cloud API (free key, 10k calls/day) and a LAN UDP API (per
  device, newer models only). Scenes over LAN: CONFLICTED.
- Google Home: no free local API to trigger routines (INFERRED).
- Free game hero art, if wanted later: IGDB `artworks` (best 16:9 source),
  SteamGridDB heroes/logos, RAWG backgrounds. All need a free API key and
  server-side handling.

## 4. Capability matrix

| Capability | Existing | Built / proposed | Free | Hardware fit | Difficulty | Privacy | Fun | Priority | Status |
|---|---|---|---|---|---|---|---|---|---|
| 10-foot browse UI | — | **Built** `/big-screen` | ✅ | WebView 144 ✅ | M | Public data only | ★★★ | P0 | VERIFIED (desktop sim) / UNKNOWN (on TV) |
| Projectivy tile + banner | — | **Built** wrapper APK, installed | ✅ | ARMv7, API 24+ ✅ | M | No bridge | ★★ | P0 | VERIFIED installed + listed as a leanback launcher; launch not yet run |
| Trailers on TV | Site modal | **Built** player | ✅ | YouTube embed in WebView | S | — | ★★★ | P0 | VERIFIED (desktop); TV playback UNKNOWN |
| Movie Roulette | — | **Built** | ✅ | ✅ | S | — | ★★★ | P1 | VERIFIED (desktop) |
| Trailer Night | — | **Built** | ✅ | one video at a time | S | — | ★★ | P1 | VERIFIED wiring; playback untested |
| Ambient mode | — | **Built** | ✅ | transform-only | S | Public art only | ★★ | P1 | VERIFIED (desktop) |
| Doomsday countdown | Marvel page | **Built** in hero | ✅ | ✅ | S | — | ★★ | P1 | VERIFIED |
| Playtime / achievements / recently played | Raw strings in `_gamesData.js` notes | **Built**: parsed stats + Recently Played row | ✅ | ✅ | S | James's own export, already public in the repo | ★★ | P1 | VERIFIED (static export, not live) |
| Poster row on the Projectivy home screen | — | Proposed: TvProvider channel in the wrapper | ✅ | Projectivy reads channels | M | Public TMDB art only | ★★★ | **P1 next** | INFERRED |
| Focus-driven Projectivy wallpaper | — | Proposed: wallpaper plugin | ✅ / Premium? | needs Gradle | M | — | ★★ | P3 | CONFLICTED |
| HDMI input switch ("Play on PS5") | ADB verified by James | Proposed: allowlisted native action in the wrapper, on-device only | ✅ | needs this TCL's exact intent string | S | **Never exposed publicly** | ★★★ | P2 | INFERRED |
| PS5 wake | — | playactor on the laptop | ✅ | pairing needed | M | Token stays on the laptop | ★★ | P3 | INFERRED |
| Steam launch | — | Laptop helper `steam://` | ✅ | ✅ | M | LAN-only | ★★ | P3 | INFERRED |
| Govee "Cinema Mode" | — | Laptop helper → Govee LAN/cloud | ✅ | model-dependent | M | Key on the laptop | ★★ | P3 | CONFLICTED (scenes) |
| Game hero art (16:9) | Portrait covers | IGDB / SteamGridDB, server-side | ✅ (keys) | ✅ | M | Key server-side | ★★ | P2 | VERIFIED APIs exist |
| PSN / Switch library sync | Hand-kept list | Unofficial APIs | ✅ but ToS risk | — | M | **Password-equivalent tokens** | ★ | Don't | VERIFIED risk |

## 5. Roadmap (prioritized)

1. **Ship what exists:**
   - James reviews the work.
   - Commit on a branch, PR (master is protected), deploy.
   - Rebuild the APK without `START_URL` so the tile opens production.
   - Test on the TCL with the real remote. That test is the gate for
     everything below.
2. **Projectivy poster row (P1):**
   - Add a `TvContract` preview channel to the wrapper: about 12 cards
     (featured, trending, PS5 picks) refreshed on app launch.
   - Each card deep-links to `/big-screen?focus=<key>`.
   - Ship one row first and measure whether Projectivy shows it.
3. **Big Screen polish from on-TV findings:**
   - Real key timings and memory (inspect over ADB with `chrome://inspect`).
   - Trailer playback quality.
   - Whether 10 rows is too many for 2 GB.
4. **"Play on PS5" (P2):**
   - One allowlisted native action in the wrapper (switch to HDMI 3) using
     the TCL passthrough intent James already verified.
   - It runs on the TV itself, so nothing goes over the network and
     there's no public endpoint.
   - Needs that exact intent string, from `dumpsys tv_input` or James's
     notes.
5. **Game hero art (P2):** IGDB or SteamGridDB, fetched and cached
   server-side, keyed by title, with the key kept out of the client.
6. **Local command center (P3, optional):**
   - A laptop-side helper with a fixed allowlist of named actions (input
     switch, PS5 wake, Steam launch, Govee scene).
   - Shared-secret header, LAN-bound, Private firewall profile only.
   - Serves its own control page. Never reachable from the public site.

### Lane 01 take on the cross-project mashups (2026-12-04)

Big Screen presentation only. Data plumbing belongs to Lane 02 and
synthesis to the third session.

| Mashup | Big Screen fit | Status |
|---|---|---|
| Doomsday catch-up guide (Social) | First row + hero button | **Built** from TMDB credits |
| Gaming stats + backlog roulette | Backlog chip | **Built** from the library's recorded Steam export |
| Music + Movies: soundtrack discovery | Detail-view "Soundtrack" button that opens the Spotify TV app (already installed). Needs a soundtrack→Spotify mapping source; TMDB has none | Next. Needs a data source decision |
| Character Chaos Theater (bot comments) | A TV "theater" row reading bot threads | Blocked: Atlas DB down; also Bot lane's content |
| Marvel rumor tracker (Muse + Social) | A Marvel Intel row already shows the wire; rumor-vs-confirmed badges need the editorial queue's verification states | Later. Editorial queue is private by design; only a public, verified subset could ever reach a TV |
| Local AI recommendations | "Because you rated…" row via a laptop-side model | Later. Needs the DB (ratings) and a LAN-only service, never a public endpoint |
| Daily challenge (Social + Creative Lab) | Trivia overlay reusing MCU timeline + cast data | Candidate: fully buildable from existing TMDB data |

## 6. Private developer dashboard: recommendation

**Don't build one yet.** What it would show already exists:

- the test suite (`node --test …`);
- the Netlify and Render dashboards (deploy and uptime);
- `docs/project-status.md` (milestones and decisions);
- the editorial queue's own authenticated `GET` (queue state);
- the news routes' inline error responses (feed health).

The one real gap is "is each feed fresh and non-empty right now". If that
becomes a recurring question, add an internal-key-gated `GET /health/feeds`
(same `requireInternalKey` pattern as `/research-cache`) that returns
counts and newest `firstSeenAt` per news tab. Keep it out of the public UI
and the TV app entirely.

(Peer-session note: no "Colby's feedback" source exists in the repo, so
any dashboard requirements attributed to it are an interpretation until
James supplies them.)

## 7. How to open it on the TCL

**Today (dev build, laptop must be on):**

1. On the laptop, start the backend with `DOTENV_PATH` and Parcel
   (`npm start`).
2. Tunnel the TV's localhost to the laptop. Nothing is opened on the LAN
   or firewall:
   `adb connect 192.168.1.149:5555`, then
   `adb reverse tcp:1234 tcp:1234` and `adb reverse tcp:3000 tcp:3000`.
   **VERIFIED: these rules are dropped on every adb disconnect/reconnect**
   (and on a TV reboot), so re-run both after either. They held fine
   through 15+ minutes of idle.
3. Open **Cinemetrics** from Projectivy's apps list (it has its own
   banner). Pin it to a favorites row the way you would any app.
   Or launch it directly:
   `adb shell am start -n com.cinemetrics.bigscreen/.MainActivity`
4. Without the app, through TV Bro instead:
   `adb shell am start -a android.intent.action.VIEW -d http://localhost:1234/big-screen -n com.phlox.tvwebbrowser/.activity.main.MainActivity --ez com.phlox.tvwebbrowser.EXTRA_OPEN_IN_SAME_TAB true`
   Then turn on **Direct navigation** in TV Bro's cursor menu so the
   D-pad reaches the page.

**After a deploy:** `https://capstonesavvycoders.netlify.app/big-screen`
works from any browser. Rebuild the APK without `START_URL` and it opens
production with no laptop involved.

**Point an installed APK somewhere else without rebuilding:**
`adb shell am start -n com.cinemetrics.bigscreen/.MainActivity -e url <https-url>`
The app remembers the URL. Add `--ez reset true` to forget it.

## 8. Rebuilding the tile APK

One-time setup, about 125 MB, no admin, no Android Studio:

1. Unzip `build-tools_r35.0.1_windows.zip` into `~/android-sdk/build-tools/`.
2. Unzip `platform-35_r02.zip` into `~/android-sdk/platforms/`. Both come
   from `https://dl.google.com/android/repository/` (Android SDK license
   terms apply).
3. Have a JDK 17+ installed (21 is).

Then:

```bash
cd android-tv
bash build.sh                                                # production URL
START_URL=http://localhost:1234/big-screen bash build.sh     # dev over adb reverse
VERSION_CODE=2 VERSION_NAME=0.2.0 bash build.sh              # bump for updates
adb install -r build/cinemetrics-tv.apk
```

Banner/icon art is HTML: edit `android-tv/art/banner.html`, then run
`node android-tv/art/render.mjs` (needs `playwright-core`; see the file
header).

Signing uses `~/.android/cinemetrics-debug.keystore`, outside the repo and
gitignored. **Keep that file**: Android refuses an update signed with a
different key, and you'd have to uninstall first.

### Regression checks

`bigscreen/qa/check.mjs` drives the app in headless Chrome at 960×540@2x
(the TCL), 1920×1080 and 3840×2160 and exits non-zero on any failure:
`unmount` (timers stop when leaving with an overlay open), `detail` (Back and
every button visible on every detail type, nothing overlapping the credit),
`images` (size policy, poster aspect, measured upscale), `text` (font floor
and measured contrast) and `feeds` (cold or hung backend). It needs the app
on `BASE` (default `http://localhost:1234`) with the API running, and
`playwright-core` via `PLAYWRIGHT_CORE`. It never writes anything.

## 9. Known limitations

- **Not yet run on the TV.** During this session the TV was mid-playback
  in the TCL media player, so nothing was launched. Install, the
  leanback-launcher listing and the `adb reverse` tunnel are verified.
  Rendering, remote keys, memory and trailer playback on the TCL are
  **untested**.
- The dev build depends on the laptop: servers running plus `adb reverse`.
  Production needs a deploy, which hasn't been approved yet.
- TV Bro path: cursor mode and Back ownership are TV Bro limitations a page
  can't fix. The wrapper app is the intended path.
- No game descriptions, playtime or trophies. The library is a hand-kept
  list, and the only sync APIs are unofficial and need
  password-equivalent tokens.
- Game backdrops are blurred box art. Real 16:9 game art needs IGDB or
  SteamGridDB (roadmap 5).
- Debug-signed APK, not on any store. Fine for sideloading to your own TV.
- **Projectivy wasn't the active home at test time** (2026-12-04 01:23).
  HOME resolved to stock Google TV (`launcherx`), Projectivy wasn't
  running, and no accessibility override was enabled. The tile lives in
  Projectivy, but you have to open Projectivy to see it until its override
  is re-enabled.
- **Production can't ship this yet:** a clean checkout of `master` fails
  to build (see `docs/project-status.md`, `.gitignore` `images/`), and the
  production database is down (Atlas hostname NXDOMAIN, so `/comments` 503s
  and so does "Fan Comments").
