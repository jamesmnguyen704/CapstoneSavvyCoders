// File: services/watchlist.js
// Purpose: My List: movies and shows saved on this device. No account needed.
// Notes:
//   - Stores a compact projection (id, type, title, poster_path, year), enough
//     to render a card without re-fetching TMDB.
//   - Movies and shows are numbered separately on TMDB (movie 1396 and show 1396
//     are different titles), so a title is its type and its number together.
//     Titles saved before shows could be have no type: they're all movies.

const KEY = "cm_watchlist_v1";

export const typeOf = item => (item?.type === "show" ? "show" : "movie");
const same = (item, id, type) => String(item.id) === String(id) && typeOf(item) === type;

function read() {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(items) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
    // Let other parts of the app (and other tabs) know it changed.
    window.dispatchEvent(new CustomEvent("watchlist:change", { detail: items }));
  } catch {
    /* storage full / disabled — silently ignore */
  }
}

export function listWatchlist() {
  return read();
}

export function inWatchlist(id, type = "movie") {
  return id != null && read().some(m => same(m, id, type));
}

export function addToWatchlist(item) {
  if (!item || item.id == null || inWatchlist(item.id, typeOf(item))) return false;
  write([
    {
      id: item.id,
      type: typeOf(item),
      title: item.title || item.name || "Untitled",
      poster_path: item.poster_path || null,
      year: extractYear(item.release_date || item.first_air_date || item.customDate),
      vote_average: typeof item.vote_average === "number" ? item.vote_average : null,
      addedAt: Date.now()
    },
    ...read()
  ]);
  return true;
}

export function removeFromWatchlist(id, type = "movie") {
  if (!inWatchlist(id, type)) return false;
  write(read().filter(m => !same(m, id, type)));
  return true;
}

export function toggleWatchlist(item) {
  if (!item || item.id == null) return null;
  if (removeFromWatchlist(item.id, typeOf(item))) return "removed";
  addToWatchlist(item);
  return "added";
}

function extractYear(dateStr) {
  const m = String(dateStr || "").match(/^(\d{4})/);
  return m ? Number(m[1]) : null;
}
