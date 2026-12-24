// File: views/tv.js
// Purpose: TV & Streaming page: what's popular on each service, then the TV wire.
// Notes:   Data and the service filter live in index.js (attachTvHandlers).
import html from "html-literal";
import { availabilityIcon } from "./_cards";
import { esc, pageHead, pickArt, ratingBadge, sectionHead } from "./_ui";
import { wire } from "./_wire";
import { aboutTvShows } from "../services/newsFilter";

const TMDB_IMG = "https://image.tmdb.org/t/p";

function showCard(show) {
  const poster = show.poster_path ? esc(show.poster_path) : null;
  const year = (show.first_air_date || "").slice(0, 4);
  const meta = show.measured ? `<span class="num">#${show.rank}</span> this week` : year;

  return `
    <article class="tile">
      <div class="tile__art">
        ${
          poster
            ? `<img src="${TMDB_IMG}/w342${poster}" srcset="${TMDB_IMG}/w185${poster} 185w, ${TMDB_IMG}/w342${poster} 342w"
                 sizes="(max-width: 640px) 45vw, 200px" alt="" loading="lazy" />`
            : `<span class="tile__blank" aria-hidden="true">${esc(show.name)}</span>`
        }
        <a class="tile__open" href="/show/${show.id}" data-show-id="${show.id}" aria-label="${esc(show.name)}"></a>
        <span class="tile__top">${ratingBadge(show.vote_average)}${availabilityIcon(show)}</span>
      </div>
      <h3 class="tile__title">${esc(show.name)}</h3>
      ${meta ? `<p class="tile__meta"${show.measured ? ` title="Measured viewing minutes this week (Nielsen)"` : ""}>${meta}</p>` : ""}
    </article>
  `;
}

function providerChips(state) {
  return [{ id: "all", name: "All services" }, ...(state.providers || [])]
    .map(p => {
      const on = String(p.id) === String(state.provider);
      return `<button type="button" class="chip tv-chip${on ? " is-on" : ""}" aria-pressed="${on}" data-tv-provider="${esc(p.id)}">${esc(p.name)}</button>`;
    })
    .join("");
}

function row(title, shows, note = "") {
  if (!shows || !shows.length) return "";
  return `${sectionHead({ title: esc(title), note: esc(note) })}<div class="tiles">${shows.map(showCard).join("")}</div>`;
}

function showsMarkup(state) {
  if (state.loading) {
    return `<div class="tiles">${Array.from({ length: 12 }, () => `<div class="tile"><div class="tile__art skeleton"></div><div class="skeleton tile__wait"></div></div>`).join("")}</div>`;
  }
  if (state.failed) return `<p class="empty">The show list didn't load. Refresh in a minute to try again.</p>`;
  if (state.provider !== "all") {
    const svc = (state.providers || []).find(p => String(p.id) === String(state.provider));
    if (!state.results.length) return `<p class="empty">No shows found for that service. Pick another one above.</p>`;
    // Be honest about which numbers are real. Nielsen only publishes a real
    // chart for a few services; the rest of the ranking is an estimate.
    const note = state.measuredCount
      ? `The first ${state.measuredCount} are ranked by US viewing minutes (Nielsen). The rest are what's popular on TMDB.`
      : "What's popular on TMDB. Nielsen has no numbers for this service this week.";
    return row(`Most watched on ${svc ? svc.name : "this service"}`, state.results, note);
  }
  return row("Popular right now", state.popular, "On US streaming services");
}

export function renderTvShows(state) {
  const el = document.querySelector("#tvShows");
  if (el) el.innerHTML = showsMarkup(state);
}

export default state => html`
  <main class="page" id="main" tabindex="-1">
    ${pageHead({
      title: "TV &amp; Streaming",
      note: "What people are watching on Netflix, HBO Max, Prime Video, Disney+, Apple TV+, Hulu and Peacock.",
      art: pickArt(state.popular),
      tools: `<div class="chips" id="tvProviders" role="group" aria-label="Streaming service">${providerChips(state)}</div>`
    })}
    <section class="band" id="tvShows">${showsMarkup(state)}</section>
    <div class="band">
      ${wire((state.news || []).filter(aboutTvShows), { id: "tvNews", title: "TV news", loading: state.newsLoading })}
    </div>
  </main>
`;
