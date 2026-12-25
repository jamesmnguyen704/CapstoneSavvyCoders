// File: services/api.js
// Purpose: Thin client wrappers around backend endpoints used by the frontend.
// Notes: Centralizes API base URL and error handling so views can call simple helpers.
import { gather } from "../netlify/lib/week.js";
import axios from "axios";

// Determine API base URL from build-time env `VITE_BACKEND_URL` (set on Netlify)
// Parcel inlines `process.env.*` during build, so use that to avoid parser issues.
// Fallback to localhost for local development.
const API_BASE = process.env.VITE_BACKEND_URL || "http://localhost:3000";

// Game cover art lives in Assets/game-covers. Dynamic, dozens-of-files-by-
// runtime-name, so Parcel can't fingerprint them the way it does the handful of
// imported Assets/images/* files. `npm run build` copies that folder and
// Assets/console-logos into dist/, so the live site serves its own pictures and
// they show even when the API is down or behind. In development they come from
// the narrowly-scoped express.static routes in server/app.js.
const ASSET_BASE = process.env.NODE_ENV === "production" ? "" : API_BASE;

export function gameCoverUrl(file) {
  return file ? `${ASSET_BASE}/Assets/game-covers/${file}` : null;
}

// Any other static asset served out of the repo root (console logos, etc).
export function assetUrl(path) {
  return path ? `${ASSET_BASE}/Assets/${path}` : null;
}

export async function fetchHomeData() {
  // allSettled, not all: these are three independent TMDB calls. With
  // Promise.all, one of them failing (e.g. now_playing 500s while trending
  // and popular both succeed) rejected the whole thing and the catch below
  // wiped all three to [] — the home page went fully blank over one bad
  // call instead of just losing the row that actually failed.
  const [trending, nowPlaying, popular] = await Promise.allSettled([
    axios.get(`${API_BASE}/movies/trending`),
    axios.get(`${API_BASE}/movies/now_playing`),
    axios.get(`${API_BASE}/movies/popular`)
  ]);

  const results = r => (r.status === "fulfilled" ? r.value.data.results : []);
  [trending, nowPlaying, popular].forEach((r, i) => {
    if (r.status === "rejected") {
      console.error(
        `HOME DATA ERR (${["trending", "now_playing", "popular"][i]}):`,
        r.reason
      );
    }
  });

  return {
    trending: results(trending),
    nowPlaying: results(nowPlaying),
    popular: results(popular)
  };
}

// popular
export async function fetchPopular() {
  try {
    const response = await axios.get(`${API_BASE}/movies/popular`);
    return response.data.results;
  } catch (err) {
    console.error("POPULAR MOVIES ERROR:", err);
    return [];
  }
}

// upcoming
export async function fetchUpcoming() {
  try {
    const response = await axios.get(`${API_BASE}/movies/now_playing`);
    return response.data.results;
  } catch (err) {
    console.error("UPCOMING MOVIES ERROR:", err);
    return [];
  }
}

// trending this week
export async function fetchTrending() {
  try {
    const response = await axios.get(`${API_BASE}/movies/trending`);
    return response.data.results || [];
  } catch (err) {
    console.error("TRENDING ERROR:", err);
    return [];
  }
}

// now playing
export async function fetchNowPlaying() {
  try {
    const response = await axios.get(`${API_BASE}/movies/now_playing`);
    return response.data.results;
  } catch (err) {
    console.error("NOW PLAYING ERROR:", err);
    return [];
  }
}

// box office attempt. still not working
export async function fetchBoxOffice() {
  try {
    const res = await axios.get(`${API_BASE}/boxoffice`);
    return res.data.results;
  } catch (err) {
    console.error("BOX OFFICE ERROR:", err);
    return [];
  }
}

// trailer videos
export async function fetchMovieVideos(movieId) {
  try {
    const response = await axios.get(`${API_BASE}/movies/${movieId}/videos`);
    return response.data.results;
  } catch (err) {
    console.error("VIDEO API ERROR:", err);
    return [];
  }
}

// Top-rated movies on TMDB (complements Trending / Now Playing / Popular).
export async function fetchTopRated() {
  try {
    const response = await axios.get(`${API_BASE}/movies/top_rated`);
    return response.data.results || [];
  } catch (err) {
    console.error("TOP RATED ERROR:", err);
    return [];
  }
}

// What's playing in theaters near a US ZIP, with pre-filled ticket links.
export async function fetchInTheaters(zip) {
  try {
    const response = await axios.get(`${API_BASE}/movies/in-theaters`, { params: { zip } });
    return response.data;
  } catch (err) {
    const message = err.response?.data?.message || "Could not load showtimes";
    console.error("IN THEATERS ERROR:", err);
    return { location: null, results: [], error: message };
  }
}

// TV shows — popular / top rated / on the air, plus the provider list.
export async function fetchTvShows() {
  try {
    const response = await axios.get(`${API_BASE}/tv`);
    return response.data;
  } catch (err) {
    console.error("TV ERROR:", err);
    return { popular: [], topRated: [], onTheAir: [], providers: [], failed: true };
  }
}

// One show: seasons, cast, networks, where to stream it.
export async function fetchTvDetails(id) {
  try {
    const response = await axios.get(`${API_BASE}/tv/${id}/details`);
    return response.data;
  } catch (err) {
    console.error("TV DETAILS ERROR:", err);
    return null;
  }
}

// Shows available on one streaming service (TMDB provider id).
export async function fetchTvByProvider(provider) {
  try {
    const response = await axios.get(`${API_BASE}/tv/providers`, { params: { provider } });
    return response.data;
  } catch (err) {
    console.error("TV PROVIDER ERROR:", err);
    return { results: [], total_results: 0, failed: true };
  }
}

// Nearest cinemas — separate call because the OpenStreetMap lookup behind it
// can take ~20s cold, and the movie grid shouldn't wait on it.
export async function fetchTheatersNear(zip) {
  try {
    const response = await axios.get(`${API_BASE}/movies/theaters-near`, { params: { zip } });
    return response.data;
  } catch (err) {
    console.error("THEATERS NEAR ERROR:", err);
    return { theaters: [], radius: 25, failed: true };
  }
}

// Full movie detail — runtime, genres, cast, similar, where to watch.
export async function fetchMovieDetails(id) {
  try {
    const response = await axios.get(`${API_BASE}/movies/${id}/details`);
    return response.data;
  } catch (err) {
    console.error("MOVIE DETAIL ERROR:", err);
    return null;
  }
}

// Genres — TMDB's movie genre list (used by the Discover page).
export async function fetchGenres() {
  try {
    const response = await axios.get(`${API_BASE}/movies/genres`);
    return Array.isArray(response.data?.genres) ? response.data.genres : [];
  } catch (err) {
    console.error("GENRES ERROR:", err);
    return [];
  }
}

// Discover: filterable browse. Accepts { genres, year, minRating, sort, page,
// services }, where services are TMDB provider numbers.
export async function discoverMovies(filters = {}) {
  const params = {};
  if (filters.genres && filters.genres.length) params.genres = filters.genres.join(",");
  if (filters.year) params.year = filters.year;
  if (filters.minRating) params.minRating = filters.minRating;
  if (filters.sort) params.sort = filters.sort;
  if (filters.page) params.page = filters.page;
  if (filters.services?.length) params.services = filters.services.join("|");
  try {
    const response = await axios.get(`${API_BASE}/movies/discover`, { params });
    return response.data || { results: [], page: 1, total_pages: 0 };
  } catch (err) {
    console.error("DISCOVER ERROR:", err);
    return { results: [], page: 1, total_pages: 0, failed: true };
  }
}

// Person detail + filmography (cast credits sorted by popularity).
export async function fetchPersonDetails(id) {
  try {
    const response = await axios.get(`${API_BASE}/person/${id}/details`);
    return response.data;
  } catch (err) {
    console.error("PERSON ERROR:", err);
    return null;
  }
}

// Search, proxied through our backend. `tv` adds shows, marked type: "show".
export async function searchTitles(query, { tv = true } = {}) {
  const q = String(query || "").trim();
  if (q.length < 2) return [];
  try {
    const response = await axios.get(`${API_BASE}/movies/search`, {
      params: tv ? { q, tv: 1 } : { q }
    });
    return Array.isArray(response.data?.results) ? response.data.results : [];
  } catch (err) {
    console.error("SEARCH ERROR:", err);
    return null; // couldn't look, which isn't the same as no matches
  }
}

// Movie news — proxied through our backend (Guardian Film section).
export async function fetchMovieNews() {
  try {
    const response = await axios.get(`${API_BASE}/news`);
    return Array.isArray(response.data?.results) ? response.data.results : [];
  } catch (err) {
    console.error("MOVIE NEWS ERROR:", err);
    return [];
  }
}

// TV news — proxied through our backend (TV-focused RSS + Guardian TV).
export async function fetchTvNews() {
  return fetchNewsTab("tv");
}

// Streaming and gaming wires — same aggregator, different source lists.
export async function fetchStreamingNews() {
  return fetchNewsTab("streaming");
}

export async function fetchGamingNews() {
  return fetchNewsTab("gaming");
}

// Shared fetcher for every non-movie news tab. `movies` lives at /news.
// Rethrows on failure rather than swallowing to `[]` — a genuine outage and
// "nothing matched" were otherwise indistinguishable to the caller, which is
// what left the news page stuck on "Loading the wire…" forever during a
// real outage instead of showing an error.
export async function fetchNewsTab(tab) {
  const path = tab === "movies" ? "/news" : `/news/${tab}`;
  try {
    const response = await axios.get(`${API_BASE}${path}`);
    return Array.isArray(response.data?.results) ? response.data.results : [];
  } catch (err) {
    console.error(`${String(tab).toUpperCase()} NEWS ERROR:`, err);
    throw err;
  }
}

// Comments API helpers. Route returns an array of comment docs directly.
export async function fetchComments(movieId) {
  try {
    const response = await axios.get(`${API_BASE}/comments/${movieId}`);
    return Array.isArray(response.data) ? response.data : [];
  } catch (err) {
    console.error("FETCH COMMENTS ERROR:", err);
    return null; // the caller says "offline" rather than "no comments yet"
  }
}

// Bulk comment counts for a page's worth of cards at once, rather than one
// request per card. Returns a plain { [movieId]: count } map; a failed
// fetch returns {} so callers can treat a missing id as "no comments" and
// keep rendering instead of breaking the page.
export async function fetchCommentCounts(movieIds) {
  const ids = Array.isArray(movieIds) ? [...new Set(movieIds)].filter(id => id != null) : [];
  if (!ids.length) return {};
  try {
    const response = await axios.post(`${API_BASE}/comments/meta/counts`, { movieIds: ids });
    return response.data && typeof response.data === "object" ? response.data : {};
  } catch (err) {
    console.error("FETCH COMMENT COUNTS ERROR:", err);
    return {};
  }
}

// Cinemetrics' own rating/watched/watchlist state — separate from TMDB's
// score. authHeaders() is defined further down (comment posting/voting use
// it too); the declaration is hoisted so the call order here is fine.
export async function fetchUserMedia(movieId) {
  try {
    const response = await axios.get(`${API_BASE}/user-media/${movieId}`, {
      headers: authHeaders()
    });
    return response.data;
  } catch (err) {
    // Logged-out visitors hit this constantly (every modal open) — a 401
    // here just means "no personal state to show," not a real error.
    if (err.response?.status !== 401) console.error("FETCH USER MEDIA ERROR:", err);
    return { rating: null, watched: false, watchlisted: false };
  }
}

export async function saveUserMedia(movieId, updates) {
  try {
    const response = await axios.post(`${API_BASE}/user-media/${movieId}`, updates, {
      headers: authHeaders()
    });
    return response.data;
  } catch (err) {
    console.error("SAVE USER MEDIA ERROR:", err);
    return null;
  }
}

// Aggregate "Cinemetrics users rated this" — shown alongside, not blended
// with, TMDB's own score. No auth needed; this is a public number.
export async function fetchCommunityRating(movieId) {
  try {
    const response = await axios.get(`${API_BASE}/user-media/meta/rating/${movieId}`);
    return response.data;
  } catch (err) {
    console.error("FETCH COMMUNITY RATING ERROR:", err);
    return { average: null, count: 0 };
  }
}

// Bulk "where to watch" lookup, same batching idea as fetchCommentCounts.
// Returns { [movieId]: { type, label, provider?, logo? } } — an id with no
// known availability is simply absent from the response, not an error.
export async function fetchAvailability(movieIds) {
  const ids = Array.isArray(movieIds) ? [...new Set(movieIds)].filter(id => id != null) : [];
  if (!ids.length) return {};
  try {
    const response = await axios.post(`${API_BASE}/movies/meta/availability`, { movieIds: ids });
    return response.data && typeof response.data === "object" ? response.data : {};
  } catch (err) {
    console.error("FETCH AVAILABILITY ERROR:", err);
    return {};
  }
}

// Same idea, TV's own namespace — show IDs aren't movie IDs, so this hits a
// separate endpoint/cache rather than reusing fetchAvailability. Flatrate
// (subscription) only, never rent/buy pricing.
export async function fetchTvAvailability(showIds) {
  const ids = Array.isArray(showIds) ? [...new Set(showIds)].filter(id => id != null) : [];
  if (!ids.length) return {};
  try {
    const response = await axios.post(`${API_BASE}/tv/meta/availability`, { showIds: ids });
    return response.data && typeof response.data === "object" ? response.data : {};
  } catch (err) {
    console.error("FETCH TV AVAILABILITY ERROR:", err);
    return {};
  }
}

// Where each saved title streams, keyed "movie:1" and "show:1". null means it
// couldn't look, which isn't the same as "nowhere".
export async function fetchWhereToWatch(items) {
  const ids = type => items.filter(i => (i.type === "show" ? "show" : "movie") === type).map(i => i.id);
  const ask = async (type, path, field) => {
    if (!ids(type).length) return [];
    const { data } = await axios.post(`${API_BASE}${path}`, { [field]: ids(type) });
    return Object.entries(data || {}).map(([id, found]) => [`${type}:${id}`, found]);
  };
  try {
    const found = await Promise.all([
      ask("movie", "/movies/meta/availability", "movieIds"),
      ask("show", "/tv/meta/availability", "showIds")
    ]);
    return Object.fromEntries(found.flat());
  } catch (err) {
    console.error("WHERE TO WATCH ERROR:", err);
    return null;
  }
}

// This Week's facts. The saved copy answers even while the server is asleep. If
// Netlify has none, or on a computer without Netlify, ask the server directly.
export async function fetchThisWeek() {
  try {
    const saved = await fetch("/api/this-week", { signal: AbortSignal.timeout(8000) });
    if (saved.ok) return await saved.json();
  } catch {
    /* ask the server */
  }
  try {
    return await gather(async path => (await axios.get(API_BASE + path)).data, null);
  } catch (err) {
    console.error("THIS WEEK ERR:", err.message);
    return null;
  }
}

// False only when the server says accounts are off. Plain fetch, so a sleeping
// server doesn't put up the "waking up" notice for this alone.
export async function accountsAreOn() {
  try {
    return (await (await fetch(`${API_BASE}/status`)).json()).accounts !== false;
  } catch {
    return true;
  }
}

// Posting/deleting now require login — the server trusts the token for who
// you are, not anything the client sends, so the Authorization header is
// what actually lets these through.
function authHeaders() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function postComment(commentData) {
  try {
    const response = await axios.post(`${API_BASE}/comments`, commentData, {
      headers: authHeaders()
    });
    return response.data;
  } catch (err) {
    console.error("POST COMMENT ERROR:", err);
    throw err;
  }
}

export async function deleteComment(id) {
  try {
    await axios.delete(`${API_BASE}/comments/${id}`, { headers: authHeaders() });
    return true;
  } catch (err) {
    console.error("DELETE COMMENT ERROR:", err);
    throw err;
  }
}

export async function voteComment(id, type) {
  try {
    const response = await axios.post(`${API_BASE}/comments/${id}/vote`, { type }, { headers: authHeaders() });
    return response.data;
  } catch (err) {
    console.error("VOTE COMMENT ERROR:", err);
    throw err;
  }
}

// curated upcoming movies
export async function fetchUpcomingCurated() {
  try {
    const response = await axios.get(`${API_BASE}/movies/upcoming-curated`);
    return response.data; // { "2026": [...], "2027": [...], popular: [...] }
  } catch (err) {
    console.error("CURATED UPCOMING ERROR:", err);
    return { "2026": [], "2027": [], popular: [] };
  }
}

// Avengers: Doomsday — detail, full billed cast and the newest official
// trailer, for the Marvel page's hero hub.
export async function fetchDoomsday() {
  try {
    const response = await axios.get(`${API_BASE}/movies/doomsday`);
    return response.data || null;
  } catch (err) {
    console.error("DOOMSDAY API ERROR:", err);
    return null;
  }
}

// Admin-only account directory — the backend rejects anyone but the site
// owner, so a non-owner request here comes back empty rather than erroring.
export async function fetchAllUsers() {
  try {
    const response = await axios.get(`${API_BASE}/users`, { headers: authHeaders() });
    return Array.isArray(response.data) ? response.data : [];
  } catch (err) {
    return [];
  }
}

// Busiest comment threads site-wide, ranked by distinct voices then volume.
// audience: "human" (real users, the default — this is what "Hot Takes"
// should mean) or "character" (the Marvel bot accounts' own threads, meant
// to be surfaced as its own clearly-labeled "Character Chaos"-style feature,
// never blended into the same list as real activity).
export async function fetchTopThreads(audience = "human") {
  try {
    const response = await axios.get(`${API_BASE}/comments/meta/top`, { params: { audience } });
    return Array.isArray(response.data) ? response.data : [];
  } catch (err) {
    console.error("TOP THREADS ERROR:", err);
    return null; // the caller tells "offline" from "no threads yet"
  }
}

export async function fetchMarvelMovies() {
  try {
    const response = await axios.get(`${API_BASE}/movies/marvel`);
    return response.data.movies;
  } catch (err) {
    console.error("MARVEL API ERROR:", err);
    // A 503 here means the fetch was too incomplete to cache (see
    // server/controllers/curated/marvel.js), not that it returned nothing —
    // the response body still carries whatever did come back. Falling
    // straight to [] would show an empty timeline to this visitor even
    // though most of it actually loaded.
    return err.response?.data?.movies || [];
  }
}
