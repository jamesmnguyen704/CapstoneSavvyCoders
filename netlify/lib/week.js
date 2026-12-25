// File: netlify/lib/week.js
// Purpose: The week's facts (what opens, what's on top of each service), with a
//          saved copy so the page loads while the server is asleep.
// Notes:   Kept apart from the functions so it can be tested without Netlify.
//          The page works out "this week" from the dates itself, so an older
//          copy is still right about which day it is.

const HOUR = 3600e3;
const FRESH = 3 * HOUR;
const DAY = 24 * HOUR;

// The services Nielsen counts (server/services/nielsenTop10.js).
const SERVICES = [
  [8, "Netflix"],
  [1899, "HBO Max"],
  [9, "Prime Video"],
  [337, "Disney+"],
  [350, "Apple TV+"],
  [15, "Hulu"],
  [386, "Peacock"]
];

const day = ms => new Date(ms).toISOString().slice(0, 10);
const clip = s => (s && s.length > 220 ? `${s.slice(0, 219).replace(/\s+\S*$/, "")}…` : s || "");

const film = (m, confirmed = true) => ({
  id: m.id,
  title: m.title,
  date: m.release_date || m.date || "",
  confirmed,
  overview: clip(m.overview),
  poster_path: m.poster_path || null,
  backdrop_path: m.backdrop_path || null,
  vote_average: m.vote_average || null,
  popularity: m.popularity || 0
});

// Throws when the release list can't be had: without it there's nothing to save.
// Everything else is left out when it doesn't answer.
export async function gather(fetchJson, before, now = Date.now()) {
  const list = await fetchJson("/movies/upcoming-curated");
  const part = path => fetchJson(path).catch(() => null);
  const [trending, ...tops] = await Promise.all([part("/movies/trending"), ...SERVICES.map(([id]) => part(`/tv/providers?provider=${id}`))]);

  const releases = new Map();
  // The server drops a film the day after it opens. It's still this week's news.
  for (const old of before?.releases || []) {
    if (old.date >= day(now - 7 * DAY) && old.date < day(now)) releases.set(old.id, old);
  }
  for (const m of Object.values(list).flatMap(films => (Array.isArray(films) ? films : []))) {
    // `customDate` is a date typed by hand because TMDB has none yet.
    const f = film(m, !m.customDate);
    if (f.id && f.title && f.date >= day(now - DAY) && !releases.has(f.id)) releases.set(f.id, f);
  }
  return {
    savedAt: now,
    releases: [...releases.values()].sort((a, b) => a.date.localeCompare(b.date) || b.popularity - a.popularity),
    trending: (trending?.results || []).filter(m => m.poster_path).slice(0, 12).map(m => film(m)),
    // Only shows Nielsen has counted. The rest of a service's list is TMDB's
    // guess at what's popular, which isn't something to state as a fact.
    tops: tops.flatMap((answer, i) => {
      const counted = (answer?.results || []).filter(s => s.measured && s.minutes && s.poster_path);
      if (!counted.length) return [];
      const s = counted.reduce((a, b) => (b.minutes > a.minutes ? b : a));
      return [{ service: SERVICES[i][1], id: s.id, name: s.name, minutes: s.minutes, poster_path: s.poster_path, vote_average: s.vote_average || null, first_air_date: s.first_air_date || "" }];
    })
  };
}

// `store` is { get, set }. The answer is a function of `later`, which keeps work
// going after the visitor has been answered. null means there's nothing yet.
export function createWeek({ store, fetchJson, now = Date.now }) {
  const renew = async before => {
    const week = await gather(fetchJson, before, now());
    await store.set(week);
    return week;
  };
  const week = async later => {
    const saved = await store.get().catch(() => null);
    if (!saved) return renew(null).catch(() => null);
    if (now() - saved.savedAt > FRESH) later(renew(saved).catch(() => {}));
    return saved;
  };
  week.renew = async () => renew(await store.get().catch(() => null));
  return week;
}
