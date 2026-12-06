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
import { escapeAttr } from "./_cards";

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

// Marvel spotlight: a live day count to Avengers: Doomsday (2026-12-18).
// Once the film is out, it switches to "Now playing".
const DOOMSDAY_DATE = "2026-12-18";
function marvelSpotlight() {
  const days = Math.ceil((new Date(`${DOOMSDAY_DATE}T00:00:00`) - new Date()) / 86400000);
  const released = days <= 0;
  return `
    <a class="mv-spotlight" href="/marvel" data-navigo aria-label="Open the Marvel hub">
      <span class="mv-spotlight__count" aria-hidden="true">
        <span class="mv-spotlight__num">${released ? "NOW" : days}</span>
        <span class="mv-spotlight__unit">${released ? "PLAYING" : days === 1 ? "DAY" : "DAYS"}</span>
      </span>
      <span class="mv-spotlight__text">
        <span class="mv-spotlight__kicker">Marvel Studios · Cinemetrics Marvel Hub</span>
        <span class="mv-spotlight__title">Avengers: Doomsday</span>
        <span class="mv-spotlight__sub">${released ? "In theaters now. Reviews, news and the MCU timeline." : "In theaters December 18. Catch up on the MCU before it lands."}</span>
      </span>
      <span class="mv-spotlight__cta">Enter the Marvel Hub →</span>
    </a>
  `;
}

export default st => {
  const heroMovies = st.trending ? st.trending.slice(0, 5) : [];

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

    <section id="browse-all">
      ${browseAllSection(st.movies || {})}
    </section>

    <section id="movie-news">
      ${movieNewsSection(st.news || {})}
    </section>
  `;
};
