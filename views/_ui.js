// File: views/_ui.js
// Purpose: The pieces every page is built from, so pages can't drift apart:
//          one page header, one section heading, one poster tile.
// Notes:   Styled in cinema.css. Colour rule: white is for reading, red is for
//          pressing, gold is for numbers.

const TMDB = "https://image.tmdb.org/t/p";

export function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const wallPictures = urls => urls.slice(0, 9).map(u => `<img src="${esc(u)}" alt="" />`).join("");
export const posterUrl = path => `${TMDB}/w342${path}`;

// Every page opens the same way: a still from what's on the page (when there is
// one), the title, one line about the page, then the page's own controls.
// `art` is a TMDB backdrop path. `wall` is a row of posters or covers instead:
// a list of picture addresses, or true to let index.js fill it with this week's
// trending posters once they arrive.
export function pageHead({ title, note = "", art: artPath = null, wall = null, tools = "" }) {
  const art = artPath && esc(artPath);
  const still = art
    ? `<img class="page-head__art" src="${TMDB}/w1280${art}"
         srcset="${TMDB}/w780${art} 780w, ${TMDB}/w1280${art} 1280w" sizes="100vw"
         alt="" fetchpriority="high" />`
    : wall
      ? `<div class="page-head__wall" aria-hidden="true"${wall === true ? " data-wall" : ""}>${wall === true ? "" : wallPictures(wall)}</div>`
      : "";
  return `
    <header class="page-head${still ? " page-head--art" : ""}">
      ${still}
      <div class="page-head__in">
        <h1 class="page-title">${title}</h1>
        ${note ? `<p class="page-note">${note}</p>` : ""}
        ${tools}
      </div>
    </header>`;
}

// Set by index.js when the server says the database is off.
export const accountsOff = () => document.documentElement.dataset.accounts === "off";

export const ACCOUNTS_OFF = `
      <div class="panel panel--center">
        <h2 class="sec-title">Accounts are off right now</h2>
        <p>You can't log in or sign up at the moment. My List, the Marvel tracker and everything else work without an account.</p>
        <a class="btn btn--main" href="/my-list" data-navigo>Go to My List</a>
      </div>`;

export function sectionHead({ title, id = "", note = "", aside = "" }) {
  return `
    <div class="sec-head">
      <div>
        <h2 class="sec-title"${id ? ` id="${id}"` : ""}>${title}</h2>
        ${note ? `<p class="sec-note">${note}</p>` : ""}
      </div>
      ${aside}
    </div>`;
}

export function ratingBadge(value) {
  return typeof value === "number" && value > 0
    ? `<span class="tile__rate" aria-label="Rated ${value.toFixed(1)} out of 10">${value.toFixed(1)}</span>`
    : "";
}

// Best still for a page header: well-rated first, so an obscure title that is
// briefly popular doesn't front the page.
export function pickArt(items) {
  const withArt = (items || []).filter(i => i && i.backdrop_path);
  const best = [...withArt].sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0))[0];
  return best ? best.backdrop_path : null;
}

export function relativeTime(iso) {
  const t = new Date(iso).getTime();
  if (!iso || Number.isNaN(t)) return "";
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
