// File: views/movies.js
// Purpose: Home's "Browse all movies": genre, year, score and sort, and a grid
//          that updates in place.
// Notes:   `renderMoviesResults` is exported for in-place grid updates when
//          filters change, so the controls keep focus.
import html from "html-literal";
import { escapeAttr, movieCard, skeletonCards } from "./_cards";
import { PICK_FIRST, servicePicker, serviceSwitch } from "./_services";
import { sectionHead } from "./_ui";
import { myServices } from "../services/myServices";

const SORT_OPTIONS = [
  { value: "trending",                  label: "Trending now" },
  { value: "popularity.desc",           label: "Most popular" },
  { value: "vote_average.desc",         label: "Highest rated" },
  { value: "primary_release_date.desc", label: "Newest" },
  { value: "primary_release_date.asc",  label: "Oldest" },
  { value: "revenue.desc",              label: "Biggest box office" }
];

// Why the grid is empty, in the visitor's terms.
function nothingFound(state) {
  if (state.mine && !myServices().length) return PICK_FIRST;
  if (state.failed) return `<p class="empty">The movies didn't load. Refresh in a minute to try again.</p>`;
  if (state.mineBroken) return `<p class="empty">The service filter isn't answering right now. Turn it off to see every movie.</p>`;
  return `<p class="empty">No movies match those filters. Lower the score or clear a genre.</p>`;
}

const hasMore = st => (st.page || 1) < (st.total_pages || 1);

export function renderMoviesResults(state) {
  const { results = [], loading = false, total_results = 0 } = state;
  const el = document.querySelector("#moviesResults");
  if (!el) return;
  const more = document.querySelector("#moviesMore");
  if (more) {
    more.hidden = loading || !hasMore(state);
    more.textContent = "Show more movies";
  }
  if (loading) {
    el.innerHTML = skeletonCards();
    return;
  }
  const count = document.querySelector("#moviesCount");
  if (count) count.textContent = `${(results.length && total_results ? total_results : results.length).toLocaleString()} movies`;
  el.innerHTML = results.length
    ? results.map(m => movieCard(m)).join("")
    : nothingFound(state);
}

// The filter bar + results grid, reused as Home's "Browse All" section
// (Movies no longer has its own standalone page/hero — folded into Home).
export function browseAllSection(st) {
  const results = Array.isArray(st.results) ? st.results : [];
  const genres = Array.isArray(st.genres) ? st.genres : [];
  const selected = Array.isArray(st.selectedGenres) ? st.selectedGenres : [];
  const sort = st.sort || "popularity.desc";
  const year = st.year || "";
  const minRating = st.minRating != null ? st.minRating : 0;

  const genreChips = genres
    .map(
      g => `
        <button
          class="chip discover-chip ${selected.includes(g.id) ? "is-on" : ""}"
          aria-pressed="${selected.includes(g.id)}"
          type="button"
          data-genre-id="${g.id}"
        >${escapeAttr(g.name)}</button>
      `
    )
    .join("");

  const yearOptions = (() => {
    const now = new Date().getFullYear();
    const opts = ['<option value="">Any year</option>'];
    for (let y = now + 1; y >= 1970; y--) {
      opts.push(
        `<option value="${y}" ${String(y) === String(year) ? "selected" : ""}>${y}</option>`
      );
    }
    return opts.join("");
  })();

  return html`
    ${sectionHead({
      title: "Browse all movies",
      note: "Filter by genre, year and score to find your next watch.",
      aside: `<span class="sec-count" id="moviesCount" aria-live="polite"></span>`
    })}

    <div class="filters" id="moviesFilters">
      <div class="chips" role="group" aria-label="Genres">${genreChips}</div>
      <div class="filters__row">
        <label class="field">
          <span>Year</span>
          <select id="moviesYear">${yearOptions}</select>
        </label>
        <label class="field">
          <span>Lowest score <b class="num" id="moviesRatingValue">${minRating || "0"}</b></span>
          <input type="range" id="moviesRating" min="0" max="9" step="0.5" value="${minRating}" />
        </label>
        <label class="field">
          <span>Sort by</span>
          <select id="moviesSort">
            ${SORT_OPTIONS.map(
              o => `<option value="${o.value}" ${o.value === sort ? "selected" : ""}>${o.label}</option>`
            ).join("")}
          </select>
        </label>
        <button class="btn btn--small" type="button" id="moviesReset">Reset filters</button>
      </div>
      ${serviceSwitch("movies", st.mine)}
      <div id="moviesServices">${st.mine ? servicePicker("movies") : ""}</div>
    </div>

    <div class="tiles" id="moviesResults">
      ${results.length ? results.map(m => movieCard(m)).join("") : st.loading ? skeletonCards() : nothingFound(st)}
    </div>
    <div class="more"><button type="button" class="btn" id="moviesMore"${hasMore(st) ? "" : " hidden"}>Show more movies</button></div>
  `;
}
