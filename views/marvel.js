// File: views/marvel.js
// Purpose: Render the Marvel Cinematic Universe pages grouped by phase.
// Notes: Groups fetched MCU movies by phase using the shared phase map (also
//        used by the server to know which films to fetch) and renders rows.
import html from "html-literal";
import { phaseIDs } from "../shared/mcuPhases.js";
import { escapeAttr, movieCard } from "./_cards";
import {
  DOOMSDAY_VIDEOS,
  SECRET_WARS,
  dayLabel,
  filmState,
  officialCastEntry,
  viewerRegion
} from "./_marvelData";
import { roadTracker } from "./_road";
import { pageHead, sectionHead } from "./_ui";
import { wire } from "./_wire";
import { readRoad } from "../services/road";

const TMDB_IMG = "https://image.tmdb.org/t/p";
const DOOMSDAY_ID = 1003596;

// `leadId` is the film whose still fronts the phase.
const phaseMeta = {
  "Phase 1": {
    leadId: 24428,
    name: "The original saga",
    note: "Iron Man, Cap, Thor and Hulk come together for the first time to stop Loki's invasion of New York."
  },
  "Phase 2": {
    leadId: 99861,
    name: "Dark World and Winter Soldier",
    note: "The Guardians of the Galaxy arrive, the Winter Soldier breaks SHIELD open, and Ultron rises."
  },
  "Phase 3": {
    leadId: 299534,
    name: "The Infinity Saga finale",
    note: "Civil War splits the Avengers, Infinity War snaps half of them away, and Endgame brings them home."
  },
  "Phase 4": {
    leadId: 634649,
    name: "The multiverse opens",
    note: "Wanda unravels, Strange fractures reality, and three Spider-Men share a screen for the first time."
  },
  "Phase 5": {
    leadId: 533535,
    name: "Variants and vows",
    note: "Deadpool crashes the MCU, the Thunderbolts* assemble, and the multiverse war heats up before Doomsday."
  },
  "Phase 6": {
    leadId: DOOMSDAY_ID,
    name: "Doom rises",
    // Facts only: no official Secret Wars synopsis exists.
    note: "The Fantastic Four: First Steps, Spider-Man: Brand New Day and Avengers: Doomsday lead to Avengers: Secret Wars on December 17, 2027 (US)."
  }
};

// Films with no official trailer yet, so their tile has no play button.
const NO_OFFICIAL_TRAILER = new Set([1003598]); // Avengers: Secret Wars

function phaseSection(phase, movies) {
  const meta = phaseMeta[phase] || { name: "", note: "" };
  const lead = movies.find(m => m.id === meta.leadId && m.backdrop_path) || movies.find(m => m.backdrop_path);
  return `
    <section class="phase">
      <div class="phase__head">
        ${
          lead
            ? `<picture>
                 <source media="(max-width: 900px)" srcset="${TMDB_IMG}/w780${escapeAttr(lead.backdrop_path)}" />
                 <img class="phase__art" src="${TMDB_IMG}/w1280${escapeAttr(lead.backdrop_path)}" alt="" loading="lazy" />
               </picture>`
            : ""
        }
        <div class="phase__in">
          <h3 class="sec-title">${phase}${meta.name ? `: ${meta.name}` : ""}</h3>
          <p class="sec-note">${meta.note}</p>
        </div>
      </div>
      <div class="tiles">${movies.map(m => movieCard(m, { trailer: !NO_OFFICIAL_TRAILER.has(m.id) })).join("")}</div>
    </section>`;
}

function groupMoviesByPhase(movies) {
  const byID = Object.fromEntries(movies.map(m => [m.id, m]));
  const result = {};
  for (const [phase, ids] of Object.entries(phaseIDs)) {
    result[phase] = ids.map(id => byID[id]).filter(Boolean);
  }
  return result;
}

// Correct digits at paint; index.js then ticks it live.
function countdownBlock(releaseDate, label) {
  const diff = new Date(`${releaseDate}T00:00:00`) - new Date();
  if (!releaseDate || diff <= 0) return "";
  const pad = n => String(Math.floor(n)).padStart(2, "0");
  const unit = (key, value, name) => `<span><b class="num" data-cd="${key}">${value}</b> ${name}</span>`;
  return `
    <div class="clock" data-countdown="${releaseDate}" role="timer" aria-live="off" aria-label="${escapeAttr(label)}">
      ${unit("days", Math.floor(diff / 864e5), "days")}
      ${unit("hours", pad((diff % 864e5) / 36e5), "hrs")}
      ${unit("mins", pad((diff % 36e5) / 6e4), "min")}
      ${unit("secs", pad((diff % 6e4) / 1e3), "sec")}
    </div>`;
}

// Only people Marvel has officially announced; TMDB lists extras it hasn't.
// The role shown is the official caption, never TMDB's guess.
function castRow(dd) {
  const cast = (Array.isArray(dd.cast) ? dd.cast : [])
    .map(c => ({ ...c, official: officialCastEntry(c.name) }))
    .filter(c => c.official);
  if (!cast.length) return "";
  return `
    <section class="band">
      ${sectionHead({ title: "The Doomsday cast", note: "Everyone Marvel has officially announced. Tap a name for their other films." })}
      <div class="shelf shelf--cast">
        ${cast
          .map(c => {
            const role = c.official.character || "";
            return `
            <button class="cast" type="button" data-person-id="${c.id}">
              ${
                c.profile_path
                  ? `<img src="${TMDB_IMG}/w185${escapeAttr(c.profile_path)}" alt="" loading="lazy" />`
                  : `<span class="cast__blank" aria-hidden="true"></span>`
              }
              <span class="tile__title">${escapeAttr(c.name)}</span>
              ${role ? `<span class="tile__meta">${escapeAttr(role)}</span>` : ""}
            </button>`;
          })
          .join("")}
      </div>
    </section>`;
}

// ── Road to Secret Wars ──────────────────────────────────────────────────────
// Facts come from views/_marvelData.js (sourced, status-labelled). Comic
// history is kept in its own visibly-labelled column so it never reads as
// confirmed film plot.
function roadToSecretWars(region) {
  const sw = SECRET_WARS;
  return `
    <section class="band" aria-labelledby="mvRoadTitle">
      ${sectionHead({ title: "Road to Secret Wars", id: "mvRoadTitle", note: "Tick off what you've watched before the finale." })}
      ${roadTracker(readRoad(), { region })}
      <p class="sr-only" id="roadLive" aria-live="polite"></p>

      <div class="pair">
        <article class="panel">
          <h3 class="panel__title">Secret Wars: what Marvel has confirmed</h3>
          <dl class="facts">
            <div><dt>Directors</dt><dd>${escapeAttr(sw.directors)}</dd></div>
            <div><dt>Writers</dt><dd>${sw.writers ? escapeAttr(sw.writers) : "Not announced"}</dd></div>
            <div><dt>Cast</dt><dd>${sw.confirmedCast.map(escapeAttr).join(", ")}. More to be announced.</dd></div>
            <div><dt>Plot</dt><dd>${sw.synopsis ? escapeAttr(sw.synopsis) : "No official synopsis yet."}</dd></div>
          </dl>
          <ul class="bullets">${sw.confirmed.map(c => `<li>${escapeAttr(c)}</li>`).join("")}</ul>
          <a class="link" href="${sw.source}" target="_blank" rel="noopener noreferrer">Source: Marvel.com</a>
        </article>

        <article class="panel panel--open">
          <h3 class="panel__title">Secret Wars in the comics</h3>
          <p class="sec-note">None of this is confirmed for the film.</p>
          <dl class="facts facts--stack">
            ${sw.comicCanon.map(([k, v]) => `<div><dt>${escapeAttr(k)}</dt><dd>${escapeAttr(v)}</dd></div>`).join("")}
          </dl>
        </article>
      </div>
    </section>

    <section class="band">
      ${sectionHead({ title: "Doomsday trailers", note: "Official marketing only, from Marvel Entertainment on YouTube." })}
      <div class="shelf shelf--wide">
        ${DOOMSDAY_VIDEOS.map(
          v => `
          <a class="video" href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener noreferrer">
            <span class="video__pic"><img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" loading="lazy" /><span class="icon-btn" aria-hidden="true"><i class="fa-solid fa-play"></i></span></span>
            <span class="tile__title">${escapeAttr(v.title)}</span>
            <span class="tile__meta">${escapeAttr(v.kind)}, ${escapeAttr(dayLabel(v.date))}</span>
          </a>`
        ).join("")}
      </div>
    </section>
  `;
}

function doomsdayHero(dd, region) {
  if (!dd) {
    return pageHead({ title: "Marvel", note: "Every MCU film from Iron Man to Secret Wars, in order." });
  }
  // Region-aware date: a UK viewer counts to their own day; anyone without a
  // confirmed regional date sees the US date, labelled as such.
  const { state, release } = filmState("doomsday", new Date(), region);
  const upcoming = state === "UPCOMING";
  const date = release ? release.date : dd.release_date;
  const when = `${dayLabel(date)}${release && release.region !== "US" ? ` (${release.regionName})` : release && release.isFallback ? " (US date)" : ""}`;
  const stills = Array.isArray(dd.backdrops) && dd.backdrops.length > 1 ? dd.backdrops : [dd.backdrop_path].filter(Boolean);
  return `
    <section class="hero hero--solo">
      <div class="hero__reel" data-slideshow aria-hidden="true">
        ${stills
          .map(
            (still, i) =>
              `<img class="hero__art doom-hero-slide${i === 0 ? " is-active" : ""}" src="${TMDB_IMG}/w1280${escapeAttr(still)}"
                 srcset="${TMDB_IMG}/w780${escapeAttr(still)} 780w, ${TMDB_IMG}/w1280${escapeAttr(still)} 1280w" sizes="100vw" alt=""
                 ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} />`
          )
          .join("")}
      </div>
      <div class="hero__in">
        <h1 class="page-title">${escapeAttr(dd.title)}</h1>
        <p class="hero__where">${upcoming ? `In theaters ${when}` : `Released ${when}`}. Rated PG-13.</p>
        ${upcoming ? countdownBlock(date, "Time until Doomsday") : ""}
        ${dd.overview ? `<p class="page-note">${escapeAttr(dd.overview)}</p>` : ""}
        <div class="btn-row">
          <button class="btn btn--main trailer-btn" type="button" data-id="${dd.id}"><i class="fa-solid fa-play" aria-hidden="true"></i> Watch trailer</button>
          <button class="btn info-btn" type="button" data-id="${dd.id}">Details</button>
        </div>
      </div>
    </section>`;
}

export default state => {
  const movies = Array.isArray(state.marvel) ? state.marvel : [];
  const phases = groupMoviesByPhase(movies);
  const region = viewerRegion();
  // Doomsday has its own endpoint (full cast, more stills). Fall back to the
  // row in the phase data if that call hasn't landed.
  const dd = state.doomsday || movies.find(m => m && m.id === DOOMSDAY_ID) || null;

  return html`
    <main class="page" id="main" tabindex="-1">
      ${doomsdayHero(dd, region)}
      ${roadToSecretWars(region)}
      ${dd ? castRow(dd) : ""}
      <div class="band">${wire(state.news, { id: "marvelNews", title: "Marvel news" })}</div>
      <section class="band">
        ${sectionHead({ title: "The MCU, phase by phase", note: "Newest first." })}
        ${
          movies.length
            ? Object.entries(phases)
                .reverse()
                .filter(([, films]) => films.length)
                .map(([phase, films]) => phaseSection(phase, films))
                .join("")
            : `<p class="empty">The film list couldn't load. Refresh to try again.</p>`
        }
      </section>
    </main>
  `;
};
