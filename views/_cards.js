// File: views/_cards.js
// Purpose: Shared card helpers used by Movies / Home / other grids.
import html from "html-literal";
import { ratingBadge } from "./_ui.js";

const TMDB_IMG = "https://image.tmdb.org/t/p";

// Escapes for both attribute and text contexts — TMDB titles and overviews are
// community-edited, so they reach us as untrusted HTML and land in innerHTML.
// `&` must go first or it would double-escape the entities added after it.
export function escapeAttr(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function encodeMovie(movie) {
  return escapeAttr(
    JSON.stringify({
      id: movie.id,
      title: movie.title,
      poster_path: movie.poster_path || null,
      release_date: movie.release_date || null,
      vote_average:
        typeof movie.vote_average === "number" ? movie.vote_average : null
    })
  );
}

// "Where to watch" badge — a small provider logo next to the rating, JustWatch
// style. `movie.availability` is undefined until the backend's batched
// lookup covers that movie, so this renders nothing in the meantime rather
// than a placeholder. Streaming shows the provider's logo; theaters (no
// per-provider logo) shows a small film-reel icon instead.
export function availabilityIcon(movie) {
  const a = movie.availability;
  if (!a || !a.type) return "";
  if (a.type === "theaters") {
    return `<i class="fa-solid fa-film card-avail-icon" title="${escapeAttr(a.label || "Playing in theaters")}" aria-hidden="true"></i>`;
  }
  if (a.logo) {
    return `<img class="card-avail-logo" src="${escapeAttr(a.logo)}" alt="${escapeAttr(a.provider || a.label || "")}" loading="lazy" />`;
  }
  return "";
}

// Universal card layout: rating/info/trailer/comment-count overlay the
// poster (same corners on every page — Theaters pioneered this look), and
// only the title + bookmark sit below it. commentCount is populated by the
// router for some pages and not others yet; the badge just hides at 0.
// `dateLabel` is for Upcoming/Releases — a formatted date string shown under
// the title instead of over the poster, so it doesn't collide with the
// trailer button now sitting bottom-left of the poster.
export function movieCard(movie, { meta, trailer = true, extra = "" } = {}) {
  const poster = movie.poster_path ? escapeAttr(movie.poster_path) : null;
  const commentCount = typeof movie.commentCount === "number" ? movie.commentCount : 0;
  const title = escapeAttr(movie.title);
  const under = meta === undefined ? (movie.release_date || "").slice(0, 4) : meta;

  // The poster itself opens the details. It's a real button under the smaller
  // ones, so the whole tile works by mouse, touch and keyboard.
  return html`
    <article class="tile movie-card" data-movie-id="${movie.id}">
      <div class="tile__art">
        ${
          poster
            ? `<img src="${TMDB_IMG}/w342${poster}"
                 srcset="${TMDB_IMG}/w185${poster} 185w, ${TMDB_IMG}/w342${poster} 342w"
                 sizes="(max-width: 640px) 45vw, 200px" alt="" loading="lazy" />`
            : `<span class="tile__blank" aria-hidden="true">${title}</span>`
        }
        <a class="tile__open info-btn" href="/movie/${movie.id}" data-id="${movie.id}" aria-label="${title}"></a>
        <span class="tile__top">${ratingBadge(movie.vote_average)}${availabilityIcon(movie)}</span>
        ${
          trailer
            ? `<button class="icon-btn tile__play trailer-btn" type="button" data-id="${movie.id}" data-title="${title}" aria-label="Watch the ${title} trailer">
                 <i class="fa-solid fa-play" aria-hidden="true"></i>
               </button>`
            : ""
        }
        <button class="icon-btn tile__save card-bookmark" type="button" aria-label="Add ${title} to My List" data-movie='${encodeMovie(movie)}'>
          <i class="fa-regular fa-bookmark" aria-hidden="true"></i>
        </button>
      </div>
      <h3 class="tile__title">${title}</h3>
      ${under ? `<p class="tile__meta">${escapeAttr(under)}</p>` : ""}
      ${
        commentCount > 0
          ? `<button class="tile__talk comment-btn" data-movieid="${movie.id}">${commentCount} comment${commentCount === 1 ? "" : "s"}</button>`
          : ""
      }
      ${extra}
    </article>
  `;
}


export function skeletonCards(count = 12) {
  return Array.from({ length: count })
    .map(
      () => `
      <div class="tile" aria-hidden="true">
        <div class="tile__art skeleton"></div>
        <div class="skeleton tile__wait"></div>
      </div>
    `
    )
    .join("");
}
