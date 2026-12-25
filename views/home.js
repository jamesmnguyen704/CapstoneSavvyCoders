// File: views/home.js
// Purpose: Home: featured films, what they saved to watch, the Marvel countdown, what's in theaters, the
//          games shelf, dates to look forward to, the full movie browser, news.
// Notes:   State comes from the router. The picker and its timer are in
//          index.js (attachHomeHero).

import html from "html-literal";
import { browseAllSection } from "./movies";
import { escapeAttr, movieCard } from "./_cards";
import { comingUpSection } from "./_comingUp";
import { savedCard } from "./myList";
import { LIBRARY_SIZE, gameCard, shelfGames } from "./games";
import { dayLabel, filmState, viewerRegion } from "./_marvelData";
import { roadStrip, roadSummary } from "./_road";
import { pageHead, sectionHead } from "./_ui";
import { wire } from "./_wire";
import { aboutTheScreen } from "../services/newsFilter";
import { entriesFor } from "../services/diary";
import { readRoad } from "../services/road";
import { listWatchlist, typeOf } from "../services/watchlist";

const TMDB_IMG = "https://image.tmdb.org/t/p";

// "Playing in theaters" or "Streaming on Netflix". The backend tags each
// trending title from TMDB's now-playing list and watch providers.
function whereToWatch(movie) {
  const a = movie.availability;
  if (!a || !a.type) return "";
  const logo = a.logo ? `<img src="${escapeAttr(a.logo)}" alt="" />` : "";
  return `<p class="hero__where">${a.type === "theaters" ? "" : logo}${escapeAttr(a.label)}</p>`;
}

function heroSlide(movie, i) {
  const art = escapeAttr(movie.backdrop_path);
  return `
    <article class="hero__slide" data-hero-slide${i === 0 ? "" : " hidden"}>
      <img class="hero__art" src="${TMDB_IMG}/w1280${art}"
        srcset="${TMDB_IMG}/w780${art} 780w, ${TMDB_IMG}/w1280${art} 1280w" sizes="100vw"
        alt="" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} />
      <div class="hero__in">
        <h1 class="page-title">${escapeAttr(movie.title)}</h1>
        ${whereToWatch(movie)}
        <p class="page-note">${escapeAttr(movie.overview || "")}</p>
        <div class="btn-row">
          <button class="btn btn--main trailer-btn" type="button" data-id="${movie.id}"><i class="fa-solid fa-play" aria-hidden="true"></i> Watch trailer</button>
          <button class="btn info-btn" type="button" data-id="${movie.id}">Details</button>
        </div>
      </div>
    </article>`;
}

function hero(movies) {
  if (!movies.length) {
    return pageHead({ title: "Cinemetrics", note: "Movies, TV and games in one place. The featured films couldn't load. Refresh to try again." });
  }
  return `
    <section class="hero" id="homeHero" aria-label="Trending movies">
      ${movies.map(heroSlide).join("")}
      <div class="hero__picks" role="group" aria-label="Choose a featured movie">
        ${movies
          .map(
            (m, i) => `
          <button type="button" class="hero__pick${i === 0 ? " is-on" : ""}" data-hero-pick="${i}" aria-pressed="${i === 0}" aria-label="${escapeAttr(m.title)}">
            <img src="${TMDB_IMG}/w300${escapeAttr(m.backdrop_path)}" alt="" />
            <span>${escapeAttr(m.title)}</span>
          </button>`
          )
          .join("")}
      </div>
    </section>`;
}

// Counts down to the next Avengers film in the viewer's region (US date,
// labelled, where we have no confirmed regional date). Dates: _marvelData.js.
function marvelCountdown(now = new Date()) {
  const region = viewerRegion();
  const doomsday = filmState("doomsday", now, region);
  const onRoad = doomsday.state !== "UPCOMING";
  const next = onRoad ? filmState("secretWars", now, region) : doomsday;
  const title = onRoad ? "Avengers: Secret Wars" : "Avengers: Doomsday";
  const rel = next.release;
  const regionNote = rel && (rel.region !== "US" || rel.isFallback) ? ` (${rel.regionName} date)` : "";
  const when = rel ? `${dayLabel(rel.date)}${regionNote}` : "Date to be announced";
  const upcoming = next.state === "UPCOMING";
  const days = next.clockDays; // same rule as the Marvel page's clock
  const road = readRoad();
  const sub = onRoad ? roadSummary(road, now) : "Catch up on the MCU before it lands.";
  return `
    <section class="band">
      <a class="count-panel" href="/marvel" data-navigo${onRoad ? " data-to-road" : ""}>
        <span class="count-panel__num"><b class="num">${upcoming ? (days >= 1 ? days : "&lt;1") : "Out"}</b> ${upcoming ? (days > 1 ? "days" : "day") : "now"}</span>
        <span class="count-panel__text">
          <span class="sec-title">${title}</span>
          <span class="count-panel__when">${when}. ${escapeAttr(sub)}</span>
          ${onRoad ? roadStrip(road, now) : ""}
        </span>
        <span class="btn">${onRoad ? "Track your rewatch" : "Open the Marvel page"}</span>
      </a>
    </section>`;
}

// One sideways row. Movies and games use the same row and the same tile.
function shelf(title, href, linkText, cards) {
  if (!cards.length) return "";
  return `
    <section class="band">
      ${sectionHead({ title, aside: `<a class="link" href="${href}" data-navigo>${linkText}</a>` })}
      <div class="shelf">${cards.join("")}</div>
    </section>`;
}

// Saved titles they haven't logged as watched, newest first.
const upNext = () => listWatchlist().filter(i => !entriesFor(i.id, typeOf(i)).length).slice(0, 12);

export const homeDates = st => comingUpSection(st.releases || {}, { limit: 6, more: "/theaters" });

export const homeNews = news =>
  wire((news.articles || []).filter(aboutTheScreen), {
    id: "movieNews",
    title: "Movie news",
    topics: true,
    loading: Boolean(news.loading),
    failed: Boolean(news.failed)
  });

export default st => {
  const featured = (st.trending || []).filter(m => m.backdrop_path).slice(0, 5);
  const inTheaters = (st.nowPlaying || []).filter(m => m.poster_path).slice(0, 14);

  return html`
    <main class="page" id="main" tabindex="-1">
      ${hero(featured)}
      ${shelf("Up next", "/my-list", "See My List", upNext().map(i => savedCard(i)))}
      <p class="band intro">What's worth watching, where it's streaming and what's coming next, for movies, TV and games. No account needed.</p>
      ${marvelCountdown()}
      ${shelf("In theaters now", "/theaters", "Find tickets near you", inTheaters.map(m => movieCard(m)))}
      ${shelf("On the games shelf", "/games", `See all ${LIBRARY_SIZE} games`, shelfGames().map(g => gameCard(g, { compact: true })))}
      <div id="homeDates">${homeDates(st)}</div>
      <section class="band" id="browse-all">${browseAllSection(st.movies || {})}</section>
      <div class="band" id="movie-news">${homeNews(st.news || {})}</div>
    </main>
  `;
};
