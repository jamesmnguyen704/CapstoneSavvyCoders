// File: views/home.js
// Purpose: Home page — hero slider + the "Browse All" filter/grid section
//          (Trending/Popular/Top Rated are now just sort options there,
//          instead of three separate duplicate rows below the hero).
//          "Now Playing in U.S. Theaters" lives on its own /theaters page,
//          where it pairs with the ZIP lookup and nearby-cinema list.
// Notes: Uses state populated by the router (fetchHomeData + fetchTopRated).

import html from "html-literal";
import placeholderPoster from "url:../Assets/images/placeholder-poster.jpg";
import { browseAllSection } from "./movies";
import { movieNewsSection } from "./news";
import { escapeAttr, movieCard } from "./_cards";
import { LIBRARY_SIZE, gameCard, shelfGames } from "./games";
import { dayLabel, filmState, viewerRegion } from "./_marvelData";
import { roadStrip, roadSummary } from "./_road";
import { readRoad } from "../services/road";

// "Playing in theaters" vs "Now streaming on Netflix" — the backend tags each
// trending title by checking TMDB's now_playing list and watch providers.
function availabilityBadge(movie) {
  const a = movie.availability;
  if (!a || !a.type) return "";
  const logo = a.logo
    ? `<img class="hero-avail-logo" src="${a.logo}" alt="" aria-hidden="true" />`
    : "";
  return `
    <span class="hero-avail" data-type="${escapeAttr(a.type)}">
      ${a.type === "theaters" ? `<i class="fa-solid fa-film" aria-hidden="true"></i>` : logo}
      ${escapeAttr(a.label)}
    </span>
  `;
}

// Marvel spotlight: counts down to Avengers: Doomsday in the viewer's region
// (US date, labelled, where we have no confirmed regional date). Once Doomsday
// is out it hands over to Avengers: Secret Wars. Dates: views/_marvelData.js.
function marvelSpotlight(now = new Date()) {
  const region = viewerRegion();
  const dd = filmState("doomsday", now, region);
  const sw = filmState("secretWars", now, region);
  const next = dd.state === "UPCOMING" ? { key: "doomsday", s: dd } : { key: "secretWars", s: sw };
  const title = next.key === "doomsday" ? "Avengers: Doomsday" : "Avengers: Secret Wars";
  const rel = next.s.release;
  const when = rel ? dayLabel(rel.date) : "TBA";
  // "(UK date)" for a regional date, "(US date)" when falling back to the US.
  const regionNote = rel && (rel.region !== "US" || rel.isFallback) ? ` (${rel.regionName} date)` : "";
  const upcoming = next.s.state === "UPCOMING";
  const days = next.s.clockDays; // same rule as the /marvel hero clock
  const onRoad = next.key === "secretWars";
  const road = readRoad();
  const sub = onRoad
    ? roadSummary(road, now)
    : `In theaters ${when}${regionNote}. Catch up on the MCU before it lands.`;
  return `
    <a class="mv-spotlight" href="/marvel" data-navigo${onRoad ? " data-to-road" : ""} aria-label="${onRoad ? `Open the Road to Secret Wars. ${escapeAttr(sub)}` : "Open the Marvel hub"}">
      <span class="mv-spotlight__count" aria-hidden="true">
        <span class="mv-spotlight__num">${upcoming ? (days >= 1 ? days : "&lt;1") : "OUT"}</span>
        <span class="mv-spotlight__unit">${upcoming ? (days === 1 || days < 1 ? "DAY" : "DAYS") : "NOW"}</span>
      </span>
      <span class="mv-spotlight__text">
        <span class="mv-spotlight__kicker">Marvel Studios · Cinemetrics Marvel Hub</span>
        <span class="mv-spotlight__title">${title}${onRoad ? `<small>${when}${regionNote}</small>` : ""}</span>
        ${onRoad ? roadStrip(road, now) : ""}
        <span class="mv-spotlight__sub">${escapeAttr(sub)}</span>
      </span>
      <span class="mv-spotlight__cta">Road to Secret Wars →</span>
    </a>
  `;
}

// One sideways row. Movies and games use the same row and the same card shape,
// so neither looks like the extra.
function shelf(id, title, href, linkText, cards) {
  if (!cards.length) return "";
  return `
    <section class="shelf" aria-labelledby="${id}">
      <div class="shelf-head">
        <h2 id="${id}">${title}</h2>
        <a href="${href}" data-navigo>${linkText}</a>
      </div>
      <div class="shelf-row">${cards.join("")}</div>
    </section>`;
}

export default st => {
  const heroMovies = st.trending ? st.trending.slice(0, 5) : [];
  const inTheaters = (st.nowPlaying || []).filter(m => m.poster_path).slice(0, 14);

  return html`
    <section class="hero-slider-container">
      ${heroMovies.length > 0
        ? heroMovies
            .map(
              (movie, i) => `
          <div class="hero-slide">
            <img
              class="hero-backdrop"
              src="https://image.tmdb.org/t/p/w1280${movie.backdrop_path}"
              srcset="https://image.tmdb.org/t/p/w780${movie.backdrop_path} 780w, https://image.tmdb.org/t/p/w1280${movie.backdrop_path} 1280w, https://image.tmdb.org/t/p/original${movie.backdrop_path} 1920w"
              sizes="100vw"
              alt="${escapeAttr(movie.title)} Backdrop"
              ${i === 0 ? "" : 'loading="lazy"'}
              onerror="this.onerror=null; this.src='${placeholderPoster}'"
            />
            <div class="hero-content">
              <span class="hero-kicker">Featured · Trending Now</span>
              <h1>${escapeAttr(movie.title)}</h1>
              ${availabilityBadge(movie)}
              <p>${escapeAttr(movie.overview || "")}</p>
              <div class="hero-actions">
                <button class="trailer-btn hero-btn" data-id="${movie.id}">▶ Watch Trailer</button>
                <button class="info-btn hero-info-btn" type="button" data-id="${movie.id}">
                  <i class="fa-solid fa-circle-info"></i> More Info
                </button>
              </div>
            </div>
          </div>
        `
            )
            .join("")
        : `
          <div class="hero-content">
            <h1>Welcome to Cinemetrics</h1>
            <p>Dive into trending films, box office chaos, and upcoming releases.</p>
          </div>
        `}
    </section>

    ${marvelSpotlight()}

    ${shelf("shelfMovies", "Movies in theaters", "/theaters", "Showtimes near you", inTheaters.map(m => movieCard(m)))}
    ${shelf("shelfGames", "Games on the shelf", "/games", `See all ${LIBRARY_SIZE}`, shelfGames().map(g => gameCard(g, { compact: true })))}

    <section id="browse-all">
      ${browseAllSection(st.movies || {})}
    </section>

    <section id="movie-news">
      ${movieNewsSection(st.news || {})}
    </section>
  `;
};
