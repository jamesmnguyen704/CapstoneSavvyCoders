// File: views/tv.js
// Purpose: TV & Streaming page: what's popular on each service, then the TV wire.
// Notes:   Data and the service filter live in index.js (attachTvHandlers).
import html from "html-literal";
import { showCard, skeletonCards } from "./_cards";
import { PICK_FIRST, servicePicker } from "./_services";
import { esc, pageHead, pickArt, sectionHead } from "./_ui";
import { wire } from "./_wire";
import { myServices } from "../services/myServices";
import { aboutTvShows } from "../services/newsFilter";

const card = show =>
  showCard(show, {
    meta: show.measured ? `<span class="num">#${show.rank}</span> this week` : (show.first_air_date || "").slice(0, 4),
    metaTitle: show.measured ? "Measured viewing minutes this week (Nielsen)" : ""
  });

function providerChips(state) {
  return [{ id: "all", name: "All services" }, { id: "mine", name: "My services" }, ...(state.providers || [])]
    .map(p => {
      const on = String(p.id) === String(state.provider);
      return `<button type="button" class="chip tv-chip${on ? " is-on" : ""}" aria-pressed="${on}" data-tv-provider="${esc(p.id)}">${esc(p.name)}</button>`;
    })
    .join("");
}

function row(title, shows, note = "") {
  if (!shows || !shows.length) return "";
  return `${sectionHead({ title: esc(title), note: esc(note) })}<div class="tiles">${shows.map(card).join("")}</div>`;
}

function showsMarkup(state) {
  const mine = state.provider === "mine";
  return (mine ? servicePicker("tv") : "") + (mine && !myServices().length ? PICK_FIRST : listMarkup(state));
}

function listMarkup(state) {
  if (state.loading) return `<div class="tiles">${skeletonCards()}</div>`;
  if (state.failed) return `<p class="empty">The show list didn't load. Refresh in a minute to try again.</p>`;
  if (state.provider === "mine") {
    return row("Popular on your services", state.results) || `<p class="empty">No shows found on those services.</p>`;
  }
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
      note: "What people are watching on Netflix, HBO Max, Prime Video, Disney+, Apple TV+, Hulu, Peacock and Paramount+.",
      art: pickArt(state.popular),
      tools: `<div class="chips" id="tvProviders" role="group" aria-label="Streaming service">${providerChips(state)}</div>`
    })}
    <section class="band" id="tvShows">${showsMarkup(state)}</section>
    <div class="band">
      ${wire((state.news || []).filter(aboutTvShows), { id: "tvNews", title: "TV news", loading: state.newsLoading })}
    </div>
  </main>
`;
