// File: views/marvel.js
// Purpose: Render the Marvel Cinematic Universe pages grouped by phase.
// Notes: Groups fetched MCU movies by phase using the shared phase map (also
//        used by the server to know which films to fetch) and renders rows.
import html from "html-literal";
import placeholderPoster from "url:../Assets/images/placeholder-poster.jpg";
import { phaseIDs } from "../shared/mcuPhases.js";
import { escapeAttr } from "./_cards";
import {
  DOOMSDAY_VIDEOS,
  ROAD_TO_DOOMSDAY,
  SECRET_WARS,
  dayLabel,
  filmState,
  officialCastEntry,
  viewerRegion
} from "./_marvelData";

// Cinematic lead + tagline per phase — drives the per-phase hero blocks.
const phaseMeta = {
  "Phase 1": {
    leadId: 24428,
    kicker: "Phase 1 · The Original Saga",
    tagline:
      "It all starts here — Iron Man, Cap, Thor, and Hulk assemble for the first time to repel Loki's invasion of New York."
  },
  "Phase 2": {
    leadId: 99861,
    kicker: "Phase 2 · Dark World & Winter Soldier",
    tagline:
      "The universe expands — Guardians of the Galaxy arrive, Winter Soldier cracks SHIELD, and Ultron rises."
  },
  "Phase 3": {
    leadId: 299534,
    kicker: "Phase 3 · The Infinity Saga Finale",
    tagline:
      "Civil War splinters the Avengers, Infinity War snaps half of them away, and Endgame brings them home."
  },
  "Phase 4": {
    leadId: 634649,
    kicker: "Phase 4 · The Multiverse Awakens",
    tagline:
      "Wanda unravels, Strange fractures reality, and three Spider-Men share a screen for the first time."
  },
  "Phase 5": {
    leadId: 533535,
    kicker: "Phase 5 · Variants & Vows",
    tagline:
      "Deadpool crashes the MCU, Thunderbolts* assembles, and the Multiverse war heats up ahead of Doomsday."
  },
  // `theme: "doom"` pulls the Doomsday hero's Latverian grade onto this banner.
  "Phase 6": {
    leadId: 1003596,
    kicker: "Phase 6 · Doom Rises",
    tagline:
      // Facts only (Chrome Main review R1): no official Secret Wars synopsis exists.
      "The Fantastic Four: First Steps, Spider-Man: Brand New Day and Avengers: Doomsday lead to Avengers: Secret Wars. Official Secret Wars synopsis not yet released. Dec 17, 2027 (US).",
    theme: "doom"
  }
};

// One tile per film. Used inside each phase banner, and on its own for Phase 6
// (which has no banner of its own).
// Films with no official trailer yet. Their tiles open More Info instead of a
// trailer, and they stay out of the phase banner's slideshow (whose button is
// "Watch Trailer").
const NO_OFFICIAL_TRAILER = new Set([1003598]); // Avengers: Secret Wars

function phaseTiles(phaseMovies) {
  if (!phaseMovies.length) return `<p>No movies found for this phase.</p>`;

  return phaseMovies
    .map(movie => {
      if (!movie) {
        return `
          <div class="marvel-phase-thumb missing">
            <span class="marvel-phase-thumb-caption">Missing Movie Data</span>
          </div>
        `;
      }
      const year = (movie.release_date || "").slice(0, 4);
      // Full escape, not just `"`: the value sits in a single-quoted attribute,
      // so a title with an apostrophe would otherwise terminate it early.
      const movieJson = escapeAttr(
        JSON.stringify({
          id: movie.id,
          title: movie.title,
          poster_path: movie.poster_path || null,
          release_date: movie.release_date || null,
          vote_average: movie.vote_average || null
        })
      );
      const artPath = movie.backdrop_path || movie.poster_path;
      const hasTrailer = !NO_OFFICIAL_TRAILER.has(movie.id);
      return `
        <div class="marvel-phase-thumb" data-movie-id="${movie.id}">
          <button
            class="marvel-phase-thumb-btn${hasTrailer ? " trailer-btn" : ""}"
            type="button"
            data-id="${movie.id}"
            data-info-id="${movie.id}"
            aria-label="${hasTrailer ? `Play ${escapeAttr(movie.title)} trailer` : `More info: ${escapeAttr(movie.title)}`}"
          >
            <img src="${TMDB_IMG}/w500${artPath}" alt="${escapeAttr(movie.title)}" loading="lazy" />
            <div class="marvel-phase-thumb-badges">
              ${year ? `<span class="card-badge card-badge--year">${year}</span>` : ""}
            </div>
            <span class="marvel-phase-thumb-caption">${escapeAttr(movie.title)}</span>
            ${hasTrailer ? `<span class="marvel-phase-thumb-play"><i class="fa-solid fa-play"></i></span>` : ""}
          </button>
          <button
            class="card-bookmark marvel-phase-thumb-bookmark"
            type="button"
            aria-label="Add to My List"
            data-movie='${movieJson}'
          >
            <i class="fa-regular fa-bookmark"></i>
          </button>
        </div>
      `;
    })
    .join("");
}

// Each phase banner cycles through that phase's films — same crossfade as the
// Doomsday hero. The title and both buttons re-point to whichever film is
// showing, so the banner always acts on what you are looking at.
function renderPhaseHero(phase, phaseMovies) {
  const meta = phaseMeta[phase];
  if (!meta) return "";

  const withArt = phaseMovies.filter(m => m && m.backdrop_path && !NO_OFFICIAL_TRAILER.has(m.id));
  if (!withArt.length) return "";

  // Lead first, then the rest of the phase in release order.
  const lead = withArt.find(m => m.id === meta.leadId);
  const slides = lead ? [lead, ...withArt.filter(m => m.id !== lead.id)] : withArt;
  const first = slides[0];

  return `
    <section class="marvel-hero-cinematic marvel-phase-hero${meta.theme === "doom" ? " marvel-phase-hero--doom" : ""}">
      <div class="doom-hero-slides" data-slideshow aria-hidden="true">
        ${slides
          .map(
            (m, i) => `
          <img
            class="doom-hero-slide${i === 0 ? " is-active" : ""}"
            src="${TMDB_IMG}/w1280${m.backdrop_path}"
            srcset="${TMDB_IMG}/w780${m.backdrop_path} 780w, ${TMDB_IMG}/w1280${m.backdrop_path} 1280w, ${TMDB_IMG}/original${m.backdrop_path} 1920w"
            sizes="100vw"
            alt=""
            loading="lazy"
            data-title="${escapeAttr(m.title)}"
            data-movie-id="${m.id}"
          />`
          )
          .join("")}
      </div>
      <div class="marvel-hero-scrim"></div>
      <div class="marvel-hero-body">
        <span class="marvel-hero-kicker">${meta.kicker}</span>
        <h2 class="marvel-hero-title" data-slide-title>${escapeAttr(first.title)}</h2>
        <p class="marvel-hero-tagline">${meta.tagline}</p>
        <div class="marvel-hero-actions">
          <button class="trailer-btn hero-btn" data-slide-target data-id="${first.id}">▶ Watch Trailer</button>
          <button class="info-btn hero-info-btn" type="button" data-slide-target data-id="${first.id}">
            <i class="fa-solid fa-circle-info"></i> More Info
          </button>
        </div>
      </div>
      <aside class="marvel-phase-strip" aria-label="${escapeAttr(phase)} films">
        <div class="marvel-phase-rail">${phaseTiles(phaseMovies)}</div>
      </aside>
    </section>
  `;
}

function groupMoviesByPhase(movies) {
  const byID = Object.fromEntries(movies.map(m => [m.id, m]));
  const result = {};
  for (const [phase, ids] of Object.entries(phaseIDs)) {
    result[phase] = ids.map(id => byID[id]).filter(Boolean);
  }
  return result;
}

const TMDB_IMG = "https://image.tmdb.org/t/p";
// Doomsday headlines the hero, so it is excluded from the "also coming" strip.
const DOOMSDAY_ID = 1003596;

// Must escape angle brackets, not just quotes: these values are TMDB titles and
// overviews (community-editable) and land in innerHTML via html-literal, which
// does no escaping of its own.
// "Victor von Doom  / Doctor Doom" → "Doctor Doom". TMDB doubles the spaces
// and lists the civilian name first; the hero name is what fans scan for.
function heroName(character) {
  const parts = String(character || "")
    .split("/")
    .map(s => s.trim())
    .filter(Boolean);
  return parts[parts.length - 1] || "";
}

function runtimeLabel(mins) {
  if (!mins) return null;
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

function releaseLabel(date) {
  if (!date) return null;
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

// The countdown renders its digits server-side-equivalent (at render time) so
// it is correct without JS; index.js then ticks it live.
function countdownBlock(releaseDate, label = "Doomsday arrives in") {
  if (!releaseDate) return "";
  const target = new Date(`${releaseDate}T00:00:00`);
  const diff = target - new Date();
  const released = diff <= 0;
  const d = Math.max(0, Math.floor(diff / 86400000));
  const h = Math.max(0, Math.floor((diff % 86400000) / 3600000));
  const m = Math.max(0, Math.floor((diff % 3600000) / 60000));
  const s = Math.max(0, Math.floor((diff % 60000) / 1000));
  const pad = n => String(n).padStart(2, "0");

  if (released) {
    return `<div class="doom-countdown doom-countdown--out"><span class="doom-countdown-live">Now released</span></div>`;
  }

  return `
    <div class="doom-countdown" data-countdown="${releaseDate}" role="timer" aria-live="off">
      <span class="doom-countdown-label">${escapeAttr(label)}</span>
      <div class="doom-countdown-units">
        <span class="doom-unit"><b data-cd="days">${d}</b><span>days</span></span>
        <span class="doom-sep">:</span>
        <span class="doom-unit"><b data-cd="hours">${pad(h)}</b><span>hrs</span></span>
        <span class="doom-sep">:</span>
        <span class="doom-unit"><b data-cd="mins">${pad(m)}</b><span>min</span></span>
        <span class="doom-sep">:</span>
        <span class="doom-unit"><b data-cd="secs">${pad(s)}</b><span>sec</span></span>
      </div>
    </div>
  `;
}

// Rendered inside the hero banner rather than as its own section — the banner
// names the film, so the roster belongs with it.
function assembleWall(dd) {
  // Only people Marvel has officially announced; TMDB lists extras it hasn't.
  // The role shown is the official caption, never TMDB's guess.
  const cast = (Array.isArray(dd.cast) ? dd.cast : [])
    .map(c => ({ ...c, official: officialCastEntry(c.name) }))
    .filter(c => c.official);
  if (!cast.length) return "";

  return `
    <aside class="doom-hero-cast" aria-label="Avengers: Doomsday cast">
      <div class="doom-cast-rail">
        ${cast
          .map(c => {
            const role = c.official.character || "";
            return `
            <button class="doom-cast-card" type="button" data-person-id="${c.id}" aria-label="${escapeAttr(c.name)}${role ? ` as ${escapeAttr(role)}` : ""}">
              <span class="doom-cast-art">
                <img src="${TMDB_IMG}/w185${c.profile_path}" alt="${escapeAttr(c.name)}" loading="lazy" />
              </span>
              ${role ? `<span class="doom-cast-role">${escapeAttr(role)}</span>` : ""}
              <span class="doom-cast-name">${escapeAttr(c.name)}</span>
            </button>
          `;
          })
          .join("")}
      </div>
    </aside>
  `;
}

function newsBlock(articles) {
  const list = Array.isArray(articles) ? articles.filter(a => a && a.title && a.url) : [];
  if (!list.length) return "";

  return `
    <section class="doom-news">
      <header class="doom-section-head">
        <span class="doom-kicker">The wire</span>
        <h2>Marvel headlines</h2>
      </header>
      <div class="doom-news-list">
        ${list
          .slice(0, 8)
          .map(a => {
            const when = a.publishedAt
              ? new Date(a.publishedAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric"
                })
              : "";
            return `
            <a class="doom-news-item" href="${escapeAttr(a.url)}" target="_blank" rel="noopener noreferrer">
              ${
                a.image
                  ? `<span class="doom-news-art"><img src="${escapeAttr(a.image)}" alt="" loading="lazy" /></span>`
                  : `<span class="doom-news-art doom-news-art--empty" aria-hidden="true"><i class="fa-solid fa-newspaper"></i></span>`
              }
              <span class="doom-news-body">
                <span class="doom-news-title">${escapeAttr(a.title)}</span>
                <span class="doom-news-meta">${escapeAttr(a.source || "")}${when ? ` · ${when}` : ""}</span>
              </span>
            </a>
          `;
          })
          .join("")}
      </div>
    </section>
  `;
}

// ── Road to Secret Wars ──────────────────────────────────────────────────────
// Facts come from views/_marvelData.js (sourced, status-labelled). Comic
// history is kept in its own visibly-labelled column so it never reads as
// confirmed film plot.
// Same rule as the hero clock: whole days left until local midnight of the
// release date ("12 days" at 9 p.m. with 12d 3h to go).
function countdownBadge(d) {
  return d >= 1 ? `${d} day${d === 1 ? "" : "s"}` : "Under a day";
}

function roadStop(key, title, now, region, note) {
  const { state, clockDays, release } = filmState(key, now, region);
  const when = release ? `${dayLabel(release.date)}${release.region !== "US" || release.isFallback ? ` (${release.regionName})` : ""}` : "TBA";
  const badge =
    state === "UPCOMING" ? countdownBadge(clockDays) : state === "RELEASED" ? "Released" : "TBA";
  return `
    <li class="mv-road-stop mv-road-stop--${state.toLowerCase()}">
      <span class="mv-road-badge">${escapeAttr(badge)}</span>
      <span class="mv-road-title">${escapeAttr(title)}</span>
      <span class="mv-road-when">${escapeAttr(when)}</span>
      ${note ? `<span class="mv-road-note">${escapeAttr(note)}</span>` : ""}
    </li>`;
}

function roadToSecretWars(region) {
  const now = new Date();
  const sw = SECRET_WARS;
  return `
    <section class="mv-road" aria-labelledby="mvRoadTitle">
      <p class="mv-road-kicker">The Multiverse Saga finale</p>
      <h2 class="mv-road-heading" id="mvRoadTitle">Road to Secret Wars</h2>

      <ol class="mv-road-line">
        ${roadStop("bnd", "Spider-Man: Brand New Day", now, region, "Last MCU film before Doomsday")}
        ${roadStop("doomsday", "Avengers: Doomsday", now, region, "Doom arrives")}
        ${roadStop("secretWars", "Avengers: Secret Wars", now, region, "The finale")}
      </ol>

      <div class="mv-road-grid">
        <article class="mv-road-card">
          <h3>Avengers: Secret Wars <span class="mv-tag mv-tag--ok">Confirmed</span></h3>
          <dl class="mv-facts">
            <dt>Directors</dt><dd>${escapeAttr(sw.directors)}</dd>
            <dt>Writers</dt><dd>${sw.writers ? escapeAttr(sw.writers) : "TBA"}</dd>
            <dt>Cast</dt><dd>${sw.confirmedCast.map(escapeAttr).join(", ")}. More to be announced.</dd>
            <dt>Plot</dt><dd>${sw.synopsis ? escapeAttr(sw.synopsis) : "No official synopsis yet."}</dd>
          </dl>
          <ul class="mv-list">${sw.confirmed.map(c => `<li>${escapeAttr(c)}</li>`).join("")}</ul>
          <a class="mv-source" href="${sw.source}" target="_blank" rel="noopener noreferrer">Source: Marvel.com</a>
        </article>

        <article class="mv-road-card mv-road-card--canon">
          <h3>From the comics <span class="mv-tag mv-tag--canon">Comic canon, not confirmed for the film</span></h3>
          <ul class="mv-list">
            ${sw.comicCanon.map(([k, v]) => `<li><strong>${escapeAttr(k)}:</strong> ${escapeAttr(v)}</li>`).join("")}
          </ul>
        </article>

        <article class="mv-road-card">
          <h3>Catch up before Doomsday <span class="mv-tag mv-tag--ok">Official Disney+ list</span></h3>
          <ol class="mv-watch">${ROAD_TO_DOOMSDAY.titles.map(t => `<li>${escapeAttr(t)}</li>`).join("")}</ol>
          <a class="mv-source" href="${ROAD_TO_DOOMSDAY.source}" target="_blank" rel="noopener noreferrer">Source: Disney+</a>
        </article>
      </div>

      <h3 class="mv-road-sub">Official Doomsday trailers &amp; teasers</h3>
      <div class="mv-videos">
        ${DOOMSDAY_VIDEOS.map(
          v => `
          <a class="mv-video" href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener noreferrer" aria-label="Watch ${escapeAttr(v.title)} on YouTube">
            <span class="mv-video-thumb"><img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" loading="lazy" /><span class="mv-video-play" aria-hidden="true">▶</span></span>
            <span class="mv-video-kind">${escapeAttr(v.kind)} · ${escapeAttr(dayLabel(v.date))}</span>
            <span class="mv-video-title">${escapeAttr(v.title)}</span>
          </a>`
        ).join("")}
      </div>
      <p class="mv-road-foot">Videos play on Marvel Entertainment's YouTube channel. Spoiler-free: official marketing only.</p>
    </section>
  `;
}

export default state => {
  const movies = Array.isArray(state.marvel) ? state.marvel : [];
  const phases = groupMoviesByPhase(movies);

  // Doomsday comes from its own endpoint (full cast + real trailer key). Fall
  // back to the row inside the phase dataset if that call hasn't landed yet.
  const dd = state.doomsday || movies.find(m => m && m.id === 1003596) || null;

  // Region-aware date (research §4.1): a UK viewer counts to Dec 16; anyone
  // without a confirmed regional date sees the US date, labelled as such.
  const region = viewerRegion();
  const ddState = filmState("doomsday", new Date(), region);
  const ddRel = ddState.release;
  const ddDate = ddRel ? ddRel.date : dd && dd.release_date;
  const ddDateLabel = ddRel ? `${dayLabel(ddRel.date)} (${ddRel.regionName})` : releaseLabel(ddDate);
  // PG-13 is confirmed; the runtime is not final (TMDB 152 min vs a reported
  // 165), so it isn't shown.
  // TMDB's production status ("Post Production") reads stale inside the
  // countdown window, so it's shown only once the film is out.
  const meta = dd
    ? [ddState.state === "UPCOMING" ? `In theaters ${ddDateLabel}` : ddDateLabel, "PG-13", ddState.state === "UPCOMING" ? null : dd.status].filter(Boolean)
    : [];

  return html`
    <section class="marvel-hero-cinematic doom-hero">
      ${dd
        ? `
          <img
            class="marvel-hero-bg doom-hero-bg"
            src="${
              dd.backdrop_path
                ? `${TMDB_IMG}/original${dd.backdrop_path}`
                : placeholderPoster
            }"
            alt="${escapeAttr(dd.title)} backdrop"
            onerror="this.onerror=null; this.src='${placeholderPoster}'"
          />
          ${
            Array.isArray(dd.backdrops) && dd.backdrops.length > 1
              ? `<div class="doom-hero-slides" data-slideshow aria-hidden="true">
                   ${dd.backdrops
                     .map(
                       (p, i) =>
                         `<img class="doom-hero-slide${i === 0 ? " is-active" : ""}" src="${TMDB_IMG}/w1280${p}" srcset="${TMDB_IMG}/w780${p} 780w, ${TMDB_IMG}/w1280${p} 1280w, ${TMDB_IMG}/original${p} 1920w" sizes="100vw" alt="" loading="${i < 2 ? "eager" : "lazy"}" />`
                     )
                     .join("")}
                 </div>`
              : ""
          }
          <div class="marvel-hero-scrim doom-hero-scrim"></div>
          <div class="marvel-hero-body doom-hero-body">
            <span class="marvel-hero-kicker doom-hero-kicker">Phase 6 · The Multiverse Saga Finale</span>
            <h1 class="marvel-hero-title doom-hero-title">${escapeAttr(dd.title)}</h1>
            ${
              meta.length
                ? `<p class="doom-hero-meta">${meta.map(m => `<span>${escapeAttr(m)}</span>`).join("")}</p>`
                : ""
            }
            ${countdownBlock(ddDate, ddRel && ddRel.isFallback ? "Doomsday arrives in (US date)" : "Doomsday arrives in")}
            ${dd.overview ? `<p class="marvel-hero-tagline doom-hero-overview">${escapeAttr(dd.overview)}</p>
              <p class="doom-hero-credit">Synopsis via TMDB · <a href="https://movies.disney.com/avengers-doomsday" target="_blank" rel="noopener noreferrer">Official logline</a></p>` : ""}
            <div class="marvel-hero-actions">
              <button class="trailer-btn hero-btn" data-id="${dd.id}">▶ Watch Trailer</button>
              <button class="info-btn hero-info-btn" type="button" data-id="${dd.id}">
                <i class="fa-solid fa-circle-info"></i> More Info
              </button>
            </div>
          </div>
        `
        : `
          <div class="marvel-hero-body">
            <span class="marvel-hero-kicker">Marvel Cinematic Universe</span>
            <h1 class="marvel-hero-title">Complete MCU Timeline</h1>
            <p class="marvel-hero-overview">From Iron Man → Secret Wars.</p>
          </div>
        `}
      ${dd ? assembleWall(dd) : ""}
    </section>

    ${roadToSecretWars(region)}

    ${newsBlock(state.news)}

    <section class="marvel-container">
      <h1 class="marvel-title" style="margin-left: 1rem;">
        MCU Timeline (Newest Phase First)
      </h1>
      ${Object.entries(phases)
        // Newest first: the hero opens on Phase 6, so the timeline counts back
        // from there to Phase 1 rather than climbing toward what you just read.
        .reverse()
        .map(
          ([phase, phaseMovies]) =>
            html`
              ${
                // Every phase gets a cycling banner with its films pinned
                // inside. A phase with no lead art falls back to a plain
                // heading and grid rather than rendering nothing.
                renderPhaseHero(phase, phaseMovies) ||
                  html`
                    <h2 class="marvel-phase-title" style="margin-left: 1rem;">${phase}</h2>
                    <div class="marvel-phase-grid">${phaseTiles(phaseMovies)}</div>
                  `
              }
            `
        )
        .join("")}
    </section>
  `;
};
