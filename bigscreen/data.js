// File: bigscreen/data.js
// Purpose: Builds the Big Screen's rows out of data Cinemetrics already has.
// Notes: No new endpoints and no new inventory. Movies/TV/Marvel/news come
//        from the existing services/api.js wrappers (same backend routes the
//        website uses); games come from views/_gamesData.js, the one library
//        the Games page already renders. Every row loads independently
//        (allSettled-style) so one failing upstream only empties its own row.
import {
  fetchHomeData,
  fetchTopRated,
  fetchTvShows,
  fetchMarvelMovies,
  fetchDoomsday,
  fetchUpcomingCurated,
  fetchNewsTab,
  fetchMovieDetails,
  fetchMovieVideos,
  fetchPersonDetails,
  gameCoverUrl,
  assetUrl
} from "../services/api";
import { GAMES, RIGS, PLATFORMS } from "../views/_gamesData";

export const TMDB = "https://image.tmdb.org/t/p";
const img = (size, path) => (path ? `${TMDB}/${size}${path}` : null);

// Which TMDB size to request for full-screen backdrops. TMDB offers w300, w780,
// w1280 and original (no w1920), so the choice is about memory as much as
// sharpness: 'original' is typically 1920x1080 but can be 3840x2160, ~33 MB
// decoded, and the TV has ~600 MB free. Policy: w1280 up to a 1920px-wide
// panel (the TCL's 1080p WebView, 1080p desktops), original only above that
// (4K monitors). `?bd=w780|w1280|original` overrides it so on-TV memory trials
// need no rebuild.
export function backdropSize() {
  const forced = new URLSearchParams(location.search).get("bd");
  if (forced === "w780" || forced === "w1280" || forced === "original") return forced;
  const px = innerWidth * (window.devicePixelRatio || 1);
  return px <= 780 ? "w780" : px <= 1920 ? "w1280" : "original";
}
const backdropImg = path => img(backdropSize(), path);
const year = d => (d ? String(d).slice(0, 4) : "");

// ---- normalizers: everything on screen is one of these shapes -------------

export function movieItem(m, extra = {}) {
  return {
    key: `movie:${m.id}`,
    type: "movie",
    id: m.id,
    title: m.title || m.name || "Untitled",
    overview: m.overview || "",
    poster: img("w342", m.poster_path),
    backdrop: backdropImg(m.backdrop_path),
    year: year(m.release_date),
    releaseDate: m.release_date || null,
    rating: m.vote_count > 20 || m.vote_average > 0 ? m.vote_average : null,
    ...extra
  };
}

function tvItem(s) {
  return {
    key: `tv:${s.id}`,
    type: "tv",
    id: s.id,
    title: s.name || s.title || "Untitled",
    overview: s.overview || "",
    poster: img("w342", s.poster_path),
    backdrop: backdropImg(s.backdrop_path),
    year: year(s.first_air_date),
    rating: s.vote_average || null
  };
}

function rigFor(game) {
  return RIGS.find(r => r.platforms.some(p => game.platforms.includes(p))) || null;
}

// Steam notes in the library are a terse export: "29.5 hrs · May 11, 2025 ·
// 19/37" (playtime · last played · achievements), sometimes with
// "— also Switch 2" on the end. Parse that into labelled stats; anything
// that doesn't match the shape is ignored rather than shown raw.
const STEAM_STATS = /^([\d.]+)\s*(min|hrs?)\s*·\s*([A-Z][a-z]{2} \d{1,2}, \d{4})\s*·\s*(\d+)\/(\d+)/;
function steamStats(note) {
  const m = STEAM_STATS.exec(note || "");
  if (!m) return null;
  const minutes = m[2] === "min" ? Number(m[1]) : Math.round(Number(m[1]) * 60);
  const last = new Date(m[3]);
  return {
    playtime: m[2] === "min" ? `${m[1]} min` : `${m[1]} hrs`,
    minutes,
    lastPlayed: isNaN(last) ? null : last.toISOString().slice(0, 10),
    achievements: [Number(m[4]), Number(m[5])]
  };
}

// Only the short "also on X" notes are viewer-facing. The rest of the
// library's notes are data-provenance remarks ("separate recalled mention…")
// that belong on the Games page audit trail, not on a TV.
function alsoOn(notes) {
  for (const n of Object.values(notes || {})) {
    const m = /(?:^|—\s*)also (?:on )?(.+)$/i.exec(n);
    if (m) return `Also on ${m[1].trim()}.`;
  }
  return "";
}

function gameItem(game, rig) {
  const r = rig || rigFor(game);
  return {
    key: `game:${game.title}`,
    type: "game",
    id: game.title,
    title: game.title,
    // The library has no descriptions — never invent one. The hero fills
    // this slot with real matching headlines from the gaming wire instead.
    overview: alsoOn(game.notes),
    stats: steamStats(game.notes?.steam),
    poster: gameCoverUrl(game.cover),
    backdrop: gameCoverUrl(game.cover),
    coverWide: Boolean(game.coverWide),
    platforms: game.platforms.map(p => PLATFORMS[p] || p),
    rig: r ? { id: r.id, name: r.name, accent: r.accent, logo: assetUrl(`console-logos/${r.logo}`) } : null,
    // Same two flags the Games page shows — "From memory" means the title
    // was recalled rather than confirmed against a real store library.
    recalled: Boolean(game.recalled),
    featured: Boolean(game.featured)
  };
}

function newsItem(a, category) {
  return {
    key: `news:${a.url || a.id}`,
    type: "news",
    id: a.url || a.id,
    title: a.title || "",
    overview: a.excerpt || "",
    poster: a.image || null,
    backdrop: a.image || null,
    url: a.url,
    source: a.source || a.publisher || hostOf(a.url),
    publishedAt: a.publishedAt || a.pubDate || a.date || null,
    category
  };
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// Featured games first (the Games page's own "featured" flag), confirmed
// before recalled, covers before blank tiles — so a row opens on real art.
function sortGames(list) {
  const score = g => (g.featured ? 0 : 4) + (g.recalled ? 2 : 0) + (g.cover ? 0 : 1);
  return [...list].sort((a, b) => score(a) - score(b));
}

function gamesFor(rigId) {
  const rig = RIGS.find(r => r.id === rigId);
  const list = GAMES.filter(g => g.platforms.some(p => rig.platforms.includes(p)));
  return sortGames(list).map(g => gameItem(g, rig));
}

// Steam titles with real playtime in the library export, most recently
// played first. Dated by the export, not live — the row title says so.
function recentlyPlayedRow() {
  const pc = RIGS.find(r => r.id === "pc");
  const items = GAMES.map(g => gameItem(g, pc))
    .filter(i => i.stats && i.stats.lastPlayed)
    .sort((a, b) => b.stats.lastPlayed.localeCompare(a.stats.lastPlayed));
  return {
    id: "recent",
    title: "Recently Played · Steam Library Record",
    kind: "poster",
    accent: "#66c0f4",
    logo: assetUrl("console-logos/logo-steam.png"),
    items,
    loading: false
  };
}

// ---- row plan ---------------------------------------------------------------

// Order follows the brief: featured → PS5 → Switch → PC → trending → Marvel.
// Game rows are static data, so they paint instantly; the rest fill in.
export function initialRows() {
  const rig = id => RIGS.find(r => r.id === id);
  const platformRow = (id, title) => ({
    id,
    title,
    kind: "poster",
    accent: rig(id).accent,
    logo: assetUrl(`console-logos/${rig(id).logo}`),
    items: gamesFor(id),
    loading: false
  });
  return [
    { id: "catchup", title: "Doomsday Catch-Up", kind: "poster", accent: "#e62429", items: [], loading: true },
    platformRow("ps5", "PlayStation 5"),
    platformRow("switch", "Nintendo Switch 2"),
    platformRow("pc", "PC · Steam · Xbox"),
    recentlyPlayedRow(),
    { id: "trending", title: "Trending Movies This Week", kind: "poster", items: [], loading: true },
    { id: "tv", title: "Popular on TV", kind: "poster", items: [], loading: true },
    { id: "marvel", title: "Marvel Cinematic Universe", kind: "poster", accent: "#e62429", items: [], loading: true },
    { id: "marvelNews", title: "Marvel Intel", kind: "wide", accent: "#e62429", items: [], loading: true },
    { id: "doomsdayNews", title: "Doomsday Wire · Road to Secret Wars", kind: "wide", accent: "#e62429", items: [], loading: true },
    { id: "upcoming", title: "Coming Soon", kind: "poster", items: [], loading: true },
    { id: "topRated", title: "All-Time Top Rated", kind: "poster", items: [], loading: true },
    { id: "gamingNews", title: "Gaming Wire", kind: "wide", accent: "#44d62c", items: [], loading: true }
  ];
}

// Each loader resolves to an item array (or [] on failure) — never throws.
// One fetch each, shared by the hero, the Marvel row and the catch-up guide.
let doomsdayP = null;
let mcuP = null;
// Shared between rows, but a failed or empty answer must not stick: the row
// retry logic would otherwise re-await the same dead promise forever. A hung
// request is cut loose after FEED_TIMEOUT_MS for the same reason.
export const FEED_TIMEOUT_MS = 15000;
export const withTimeout = (promise, ms, fallback) =>
  Promise.race([promise, new Promise(resolve => setTimeout(() => resolve(fallback), ms))]);
const doomsday = () =>
  (doomsdayP ||= withTimeout(fetchDoomsday(), FEED_TIMEOUT_MS, null)
    .catch(() => null)
    .then(dd => {
      if (!dd?.id) doomsdayP = null;
      return dd;
    }));
const mcuMovies = () =>
  (mcuP ||= withTimeout(fetchMarvelMovies(), FEED_TIMEOUT_MS, [])
    .catch(() => [])
    .then(list => {
      if (!list?.length) mcuP = null;
      return list || [];
    }));

// Doomsday Catch-Up: which released MCU films feature the most of the
// Doomsday cast. Built only from TMDB credits — each billed Doomsday actor's
// filmography intersected with the MCU list — so every "who's back" line is
// a real credit, not a guess. Person filmographies come back capped at their
// 30 most popular credits, so an obscure appearance can be missed (never
// invented); the row says it's credit-based.
async function loadCatchUp() {
  const [dd, mcu] = await Promise.all([doomsday(), mcuMovies()]);
  if (!dd?.cast?.length || !mcu.length) return [];
  const today = new Date().toISOString().slice(0, 10);
  const released = new Map(mcu.filter(m => m.release_date && m.release_date < today && m.id !== dd.id).map(m => [m.id, m]));
  const cast = dd.cast.slice(0, 18);

  const heroesByFilm = new Map();
  const queue = [...cast];
  const worker = async () => {
    while (queue.length) {
      const c = queue.shift();
      const person = await fetchPersonDetails(c.id).catch(() => null);
      for (const credit of person?.cast || []) {
        if (!released.has(credit.id)) continue;
        if (!heroesByFilm.has(credit.id)) heroesByFilm.set(credit.id, []);
        const role = String(credit.character || "").split("/")[0].trim();
        heroesByFilm.get(credit.id).push({ name: c.name, role: role || String(c.character || "").split("/")[0].trim() });
      }
    }
  };
  // Four at a time — gentle on the backend and on a 2 GB TV's network stack.
  await Promise.all([worker(), worker(), worker(), worker()]);

  return [...heroesByFilm.entries()]
    .filter(([, heroes]) => heroes.length >= 2)
    .sort((a, b) => b[1].length - a[1].length || String(b[0]).localeCompare(String(a[0])))
    .slice(0, 12)
    .map(([id, heroes], i) => {
      const m = released.get(id);
      return movieItem(m, {
        key: `catchup:${id}`,
        franchise: "Doomsday Catch-Up",
        runtime: m.runtime || null,
        catchup: { rank: i + 1, heroes }
      });
    });
}

export const rowLoaders = {
  catchup: loadCatchUp,
  trending: async () => (await fetchHomeData()).trending.map(m => movieItem(m)),
  tv: async () => (await fetchTvShows()).popular.map(tvItem),
  topRated: async () => (await fetchTopRated()).map(m => movieItem(m)),
  marvel: async () => {
    const movies = await mcuMovies();
    // Newest first: on a TV the interesting end of the timeline is what's
    // next, not Iron Man (2008).
    return [...movies]
      .filter(m => m.poster_path)
      .sort((a, b) => String(b.release_date).localeCompare(String(a.release_date)))
      .map(m => movieItem(m, { franchise: "Marvel" }));
  },
  upcoming: async () => {
    const curated = await fetchUpcomingCurated();
    const today = new Date().toISOString().slice(0, 10);
    const seen = new Set();
    return [...(curated["2026"] || []), ...(curated["2027"] || [])]
      .filter(m => m.release_date >= today && !seen.has(m.id) && seen.add(m.id))
      .sort((a, b) => String(a.release_date).localeCompare(String(b.release_date)))
      .map(m => movieItem(m, { upcoming: true }));
  },
  marvelNews: async () => wire("marvel"),
  doomsdayNews: async () => wire("doomsday"),
  gamingNews: async () => wire("gaming")
};

const wireCache = {};
async function wire(tab) {
  if (!wireCache[tab]) {
    wireCache[tab] = withTimeout(fetchNewsTab(tab), FEED_TIMEOUT_MS, [])
      .then(list => list.filter(a => a.image && a.title).slice(0, 16).map(a => newsItem(a, tab)))
      .catch(() => [])
      .then(items => {
        if (!items.length) delete wireCache[tab]; // do not cache a failure
        return items;
      });
  }
  return wireCache[tab];
}

// Real headlines that mention a game — used instead of a made-up synopsis.
export async function headlinesFor(title) {
  const words = String(title)
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9: ]/g, "")
    .split(":")[0]
    .trim();
  if (words.length < 4) return [];
  const list = await wire("gaming");
  return list.filter(a => a.title.toLowerCase().includes(words)).slice(0, 3);
}

// ---- backlog roulette ---------------------------------------------------------

// Every library game with real cover art, each with an honest reason it
// could come up tonight. Low recorded playtime weighs heavier (that's what a
// backlog is); nothing here claims a game is installed or unplayed.
export function backlogPool() {
  const pool = [];
  for (const g of GAMES) {
    if (!g.cover) continue;
    const item = gameItem(g);
    let weight = 1;
    let reason = `From your ${item.rig?.name || ""} library${item.recalled ? " (recalled from memory)" : ""}.`;
    if (item.stats) {
      const [got, total] = item.stats.achievements;
      if (item.stats.minutes < 120) {
        weight = 3;
        reason = `Only ${item.stats.playtime} on record — unfinished business.`;
      } else {
        reason = `${item.stats.playtime} on record, ${got} of ${total} achievements — more to chase.`;
      }
    } else if (item.featured) {
      weight = 2;
      reason = `One of your featured ${item.rig?.name || ""} games.`;
    }
    for (let i = 0; i < weight; i++) pool.push({ ...item, rouletteReason: reason });
  }
  return pool;
}

// ---- featured --------------------------------------------------------------

export async function loadFeatured() {
  const dd = await doomsday();
  if (dd && dd.id) {
    return {
      ...movieItem(dd),
      backdrop: backdropImg(dd.backdrop_path),
      backdrops: (dd.backdrops || []).slice(0, 6).map(p => backdropImg(p)),
      tagline: dd.tagline || "",
      runtime: dd.runtime || null,
      trailerKey: dd.trailer?.key || null,
      kicker: "Featured Premiere",
      countdownTo: dd.release_date || null
    };
  }
  const trending = (await fetchHomeData()).trending;
  return trending[0] ? { ...movieItem(trending[0]), kicker: "Trending #1" } : null;
}

// ---- detail + trailers -------------------------------------------------------

export async function loadMovieDetail(id) {
  return fetchMovieDetails(id);
}

// Best YouTube trailer key for a movie — official Trailer over Teaser over
// anything else. Null when TMDB has none.
export async function trailerKeyFor(id) {
  const vids = (await fetchMovieVideos(id)).filter(v => v.site === "YouTube" && v.key);
  const rank = v => (v.type === "Trailer" ? 0 : v.type === "Teaser" ? 1 : 2) + (v.official ? 0 : 0.5);
  vids.sort((a, b) => rank(a) - rank(b));
  return vids[0]?.key || null;
}
