// File: views/theaters.js
// Purpose: In Theaters: what's playing, showtimes by ZIP, and what's coming up.
// Notes:   Nothing is looked up by location until the visitor types a ZIP.
import html from "html-literal";
import { movieCard, skeletonCards } from "./_cards";
import { comingUpSection } from "./_comingUp";
import { esc, pageHead, pickArt } from "./_ui";

const SORTS = [
  { key: "popular", label: "Most popular" },
  { key: "rated", label: "Highest rated" },
  { key: "newest", label: "Newest" }
];

export function sortFilms(films, sort) {
  const list = [...(films || [])];
  if (sort === "rated") return list.sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
  if (sort === "newest") return list.sort((a, b) => String(b.release_date || "").localeCompare(String(a.release_date || "")));
  return list;
}

function tickets(movie) {
  const list = movie.tickets || [];
  if (!list.length) return "";
  return `
    <details class="tickets">
      <summary>Get tickets</summary>
      <div class="tickets__list">
        ${list.map(t => `<a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">${esc(t.name)}</a>`).join("")}
      </div>
    </details>`;
}

function statusLine(state) {
  if (state.loading) return "Setting your ZIP…";
  if (state.error) return `<span class="auth-msg--error">${esc(state.error)}</span>`;
  if (state.location) {
    const { city, state: st, zip } = state.location;
    return `Ticket links are set for ${esc([city, st].filter(Boolean).join(", "))} ${esc(zip)}.`;
  }
  return state.results.length ? "Add your ZIP to get ticket links near you." : "";
}

function resultsMarkup(state) {
  if (state.loading) return `<div class="tiles">${skeletonCards(12)}</div>`;
  if (!state.results.length) return `<p class="empty">The film list didn't load. Refresh in a minute to try again.</p>`;
  const sort = state.sort || "popular";
  return `
    <h2 class="sr-only">Now playing</h2>
    <div class="chips" role="group" aria-label="Sort films">
      ${SORTS.map(s => `<button type="button" class="chip${s.key === sort ? " is-on" : ""}" aria-pressed="${s.key === sort}" data-theater-sort="${s.key}">${s.label}</button>`).join("")}
    </div>
    <div class="tiles">${sortFilms(state.results, sort).map(m => movieCard(m, { extra: tickets(m) })).join("")}</div>
    ${state.nearbyFailed ? `<p class="empty">The list of theaters near you isn't answering right now. The ticket links above still work.</p>` : nearby(state.theaters)}`;
}

// From OpenStreetMap, which is often too busy to answer. No list, no section.
function nearby(theaters) {
  const list = (theaters || []).slice(0, 6);
  if (!list.length) return "";
  return `
    <h2 class="sec-title nearby__title">Theaters near you</h2>
    <ul class="nearby">
      ${list
        .map(
          t => `
        <li><a href="${esc(t.maps)}" target="_blank" rel="noopener noreferrer">
          <b class="num">${t.distance}</b> mi
          <span><span class="tile__title">${esc(t.name)}</span>${t.address ? `<span class="tile__meta">${esc(t.address)}</span>` : ""}</span>
        </a></li>`
        )
        .join("")}
    </ul>`;
}

export function renderTheaterResults(state) {
  const region = document.querySelector("#theaterResults");
  const status = document.querySelector("#theaterStatus");
  if (status) status.innerHTML = statusLine(state);
  if (region) region.innerHTML = resultsMarkup(state);
}

export default state => html`
  <main class="page" id="main" tabindex="-1">
    ${pageHead({
      title: "In Theaters",
      note: "What's playing in US theaters. With your ZIP, Fandango opens on the movie, and AMC, Regal and Cinemark open on theaters near you.",
      art: pickArt((state.results || []).slice(0, 8)),
      tools: `
        <form class="inline-form" id="theaterZipForm" novalidate>
          <label class="sr-only" for="theaterZip">ZIP code</label>
          <input id="theaterZip" type="text" inputmode="numeric" pattern="[0-9]{5}" maxlength="5"
            placeholder="ZIP code" value="${esc(state.zip || "")}" autocomplete="postal-code" />
          <button class="btn btn--main" type="submit">Get ticket links</button>
        </form>
        <p class="page-status" id="theaterStatus" aria-live="polite">${statusLine(state)}</p>`
    })}
    <section class="band" id="theaterResults">${resultsMarkup(state)}</section>
    ${comingUpSection(state.releases || {})}
  </main>
`;
