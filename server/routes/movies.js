// my movies.js routes to tmdb, for trending, now playing, popular and videos for the front end
import express from "express";
import axios from "axios";
import { cacheJson, getCached, setCached } from "../utils/cache.js";
import { requireNumericId } from "../middleware/requireNumericId.js";

// import curated data
import { curated2026, curated2027 } from "../controllers/curated/upcoming.js";


const router = express.Router();
const TMDB_ACCESS_TOKEN = process.env.TMDB_ACCESS_TOKEN;

// Cache every GET under /movies. The curated routes fan out to dozens of TMDB
// calls, so they get a long TTL; the live TMDB lists get a short one.
const MINUTE = 60 * 1000;
router.use(
  cacheJson(req => {
    if (req.path === "/marvel" || req.path === "/doomsday") return 60 * MINUTE;
    if (req.path === "/upcoming-curated") return 30 * MINUTE;
    if (req.path === "/search") return 5 * MINUTE;
    // Keyed by full URL, so each ZIP caches separately.
    if (req.path === "/in-theaters") return 30 * MINUTE;
    // Theaters don't move, and Overpass is a shared free service.
    if (req.path === "/theaters-near") return 24 * 60 * MINUTE;
    return 10 * MINUTE;
  })
);


// ⭐ my marvel movies yayyyyy — MUST BE AT TOP ⭐
import getMCUMovies from "../controllers/curated/marvel.js";
router.get("/marvel", getMCUMovies);

// Avengers: Doomsday — the Marvel page's headline event. Detail, the full
// billed cast (not the 10-cap /:id/details uses), and the newest official
// trailer, in one payload so the hub renders from a single request.
const DOOMSDAY_ID = 1003596;
router.get("/doomsday", async (req, res) => {
  const key = process.env.TMDB_API_KEY;
  try {
    const [detail, credits, videos, images] = await Promise.all([
      axios.get(`https://api.themoviedb.org/3/movie/${DOOMSDAY_ID}`, {
        params: { api_key: key, language: "en-US", append_to_response: "release_dates" },
        timeout: 8000
      }),
      axios.get(`https://api.themoviedb.org/3/movie/${DOOMSDAY_ID}/credits`, {
        params: { api_key: key, language: "en-US" },
        timeout: 8000
      }),
      axios.get(`https://api.themoviedb.org/3/movie/${DOOMSDAY_ID}/videos`, {
        params: { api_key: key, language: "en-US" },
        timeout: 8000
      }),
      axios.get(`https://api.themoviedb.org/3/movie/${DOOMSDAY_ID}/images`, {
        timeout: 8000,
        params: { api_key: key }
      })
    ]);

    const d = detail.data;

    // `release_date` at the top level is TMDB's "primary" date, which is often
    // the earliest release anywhere in the world (a festival premiere, a day-1
    // market) rather than the US theatrical date a countdown should target.
    // For Doomsday specifically this was Dec 16 vs. the real US date of Dec 18.
    const usReleases =
      (d.release_dates?.results || []).find(r => r.iso_3166_1 === "US")?.release_dates || [];
    const releaseDate =
      usReleases.find(r => r.type === 3)?.release_date?.slice(0, 10) || // Theatrical (wide)
      usReleases.find(r => r.type === 2)?.release_date?.slice(0, 10) || // Theatrical (limited)
      d.release_date;

    const cast = (credits.data.cast || [])
      .filter(c => c.profile_path)
      .slice(0, 40)
      .map(c => ({
        id: c.id,
        name: c.name,
        character: c.character || "",
        profile_path: c.profile_path
      }));

    // Prefer a real Trailer/Teaser over the featurettes and reaction videos
    // TMDB also files under /videos, newest first.
    const yt = (videos.data.results || [])
      .filter(v => v.site === "YouTube" && v.key)
      .sort((a, b) => Date.parse(b.published_at || 0) - Date.parse(a.published_at || 0));
    const trailer =
      yt.find(v => v.type === "Trailer" && v.official) ||
      yt.find(v => v.type === "Teaser" && v.official) ||
      yt.find(v => v.type === "Trailer" || v.type === "Teaser") ||
      yt[0] ||
      null;

    // Text-free stills only (iso_639_1 null) — localized ones carry burnt-in
    // title treatments that clash with the hero's own headline. Best-voted
    // first so the slideshow leads with the strongest frames.
    const backdrops = (images.data.backdrops || [])
      .filter(b => !b.iso_639_1 && b.file_path)
      .sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0))
      .slice(0, 8)
      .map(b => b.file_path);

    res.json({
      id: d.id,
      title: d.title,
      overview: d.overview,
      tagline: d.tagline,
      backdrop_path: d.backdrop_path,
      backdrops,
      poster_path: d.poster_path,
      release_date: releaseDate,
      runtime: d.runtime,
      status: d.status,
      vote_average: d.vote_average,
      castCount: (credits.data.cast || []).length,
      cast,
      trailer: trailer && { key: trailer.key, name: trailer.name, type: trailer.type }
    });
  } catch (err) {
    console.error("DOOMSDAY ERROR:", err.message);
    res.status(500).json({ message: "Failed to load Doomsday", cast: [] });
  }
});

// GENRES: TMDB's canonical movie genre list. Used by the Discover page.
router.get("/genres", async (req, res) => {
  try {
    const response = await axios.get(
      "https://api.themoviedb.org/3/genre/movie/list",
      {
        params: { api_key: process.env.TMDB_API_KEY, language: "en-US" },
        timeout: 6000
      }
    );
    res.json({ genres: response.data.genres || [] });
  } catch (err) {
    console.error("GENRES ERROR:", err.message);
    res.status(500).json({ genres: [] });
  }
});

// DISCOVER: filterable movie browser. Accepts:
//   genres   = comma-separated TMDB genre ids (AND-joined)
//   year     = primary release year (optional)
//   minRating= vote_average lower bound (optional)
//   sort     = TMDB sort string (popularity.desc by default)
//   page     = 1-based page number
router.get("/discover", async (req, res) => {
  try {
    const page = Math.max(1, Math.min(500, Number(req.query.page) || 1));
    const sort = String(req.query.sort || "popularity.desc");
    const genres = String(req.query.genres || "").trim();
    const year = Number(req.query.year) || null;
    const minRating = Number(req.query.minRating) || null;

    const params = {
      api_key: process.env.TMDB_API_KEY,
      language: "en-US",
      include_adult: false,
      sort_by: sort,
      page
    };
    // The usual 25-vote floor keeps obscure/no-rating junk out of normal
    // browsing, but it also silently empties out "Biggest box office" for
    // the current/upcoming year — new releases haven't accumulated 25 votes
    // yet even when they already have real box-office revenue. Box-office
    // sort already orders by something meaningful (revenue), so it doesn't
    // need the vote floor as a quality gate the way popularity/rating do.
    // "Highest rated" needs a much higher floor: at 25 votes the top of the list
    // is home-made films their own friends scored 10 out of 10.
    if (sort === "vote_average.desc") params["vote_count.gte"] = 500;
    else if (sort !== "revenue.desc") params["vote_count.gte"] = 25;
    if (genres) params.with_genres = genres;
    if (year) params.primary_release_year = year;
    if (minRating) params["vote_average.gte"] = minRating;

    const response = await axios.get(
      "https://api.themoviedb.org/3/discover/movie",
      { params, timeout: 8000 }
    );
    res.json({
      page: response.data.page,
      total_pages: Math.min(response.data.total_pages || 0, 500),
      total_results: response.data.total_results,
      results: (response.data.results || []).filter(m => m.poster_path)
    });
  } catch (err) {
    console.error("DISCOVER ERROR:", err.response?.data || err.message);
    res.status(500).json({ results: [], page: 1, total_pages: 0 });
  }
});

// SEARCH: proxy TMDB's movie search. Keeps our API key server-side.
router.get("/search", async (req, res) => {
  const query = String(req.query.q || "").trim();
  if (query.length < 2) {
    return res.json({ results: [] });
  }
  try {
    const response = await axios.get(
      "https://api.themoviedb.org/3/search/movie",
      {
        params: {
          api_key: process.env.TMDB_API_KEY,
          query,
          language: "en-US",
          include_adult: false
        },
        timeout: 6000
      }
    );
    const results = (response.data.results || [])
      .filter(m => m.poster_path)
      .slice(0, 12);
    res.json({ results });
  } catch (err) {
    console.error("SEARCH ERROR:", err.response?.data || err.message);
    res.status(502).json({ message: "Search failed", results: [] });
  }
});


// In theaters near a US ZIP.
//
// There is no free showtimes API — Fandango has no public endpoint, Gracenote
// returns "Developer Inactive" without a paid account, and SerpApi is paid. So
// rather than fake it, we resolve the ZIP to a place name and hand the client
// everything it needs to deep-link straight into each chain's own site/app with
// the movie and location pre-filled. On mobile those are universal links, so
// they open the installed app directly.
router.get("/in-theaters", async (req, res) => {
  const zip = String(req.query.zip || "").trim();
  if (!/^\d{5}$/.test(zip)) {
    return res.status(400).json({ message: "Enter a 5-digit US ZIP code", results: [] });
  }

  try {
    const [place, nowPlaying] = await Promise.all([
      // Zippopotam is keyless and fast (~100ms). A bad ZIP 404s, which we
      // translate into a friendly message rather than a hard failure.
      axios
        .get(`https://api.zippopotam.us/us/${zip}`, { timeout: 8000 })
        .then(r => r.data)
        .catch(() => null),
      axios.get(
        `https://api.themoviedb.org/3/movie/now_playing?api_key=${process.env.TMDB_API_KEY}&language=en-US&region=US`
      )
    ]);

    if (!place) {
      return res.status(404).json({ message: `No US location found for ${zip}`, results: [] });
    }

    const spot = place.places?.[0] || {};
    const location = {
      zip,
      city: spot["place name"] || "",
      state: spot["state abbreviation"] || spot.state || "",
      lat: Number(spot.latitude) || null,
      lng: Number(spot.longitude) || null
    };

    const results = (nowPlaying.data.results || [])
      .filter(m => m.poster_path)
      .map(m => ({
        id: m.id,
        title: m.title,
        poster_path: m.poster_path,
        backdrop_path: m.backdrop_path,
        release_date: m.release_date,
        vote_average: m.vote_average,
        overview: m.overview,
        tickets: ticketLinks(m.title, location)
      }));

    res.json({ location, radius: MILES_RADIUS, results });
  } catch (err) {
    console.error("IN-THEATERS ERROR:", err.message);
    res.status(500).json({ message: "Could not load what's playing near you", results: [] });
  }
});

// Nearest cinemas, split out from /in-theaters because Overpass can take ~20s
// under load and shouldn't hold up the movie grid. Cached for a day — theaters
// don't move.
router.get("/theaters-near", async (req, res) => {
  const zip = String(req.query.zip || "").trim();
  if (!/^\d{5}$/.test(zip)) {
    return res.status(400).json({ message: "Enter a 5-digit US ZIP code", theaters: [] });
  }

  try {
    const place = await axios
      .get(`https://api.zippopotam.us/us/${zip}`, { timeout: 8000 })
      .then(r => r.data)
      .catch(() => null);

    if (!place) {
      return res.status(404).json({ message: `No US location found for ${zip}`, theaters: [] });
    }

    const spot = place.places?.[0] || {};
    const { theaters, failed } = await nearbyTheaters({
      lat: Number(spot.latitude),
      lng: Number(spot.longitude)
    });

    // A genuine Overpass outage returns 503 instead of 200 so the response
    // cache (2xx-only) never stores it — a transient failure must not look
    // like "no theaters here" for the next 24 hours of visitors to this ZIP.
    if (failed) {
      return res
        .status(503)
        .json({ message: "Could not check for nearby theaters", radius: MILES_RADIUS, theaters: [] });
    }

    res.json({ radius: MILES_RADIUS, theaters });
  } catch (err) {
    console.error("THEATERS-NEAR ERROR:", err.message);
    res.status(500).json({ message: "Could not load nearby theaters", theaters: [] });
  }
});

// Nearby cinemas from OpenStreetMap via Overpass — free, keyless, and the only
// no-cost source of real theater locations I could find. Overpass is a shared
// community service, so this sits behind the 30-minute route cache and fails
// soft: if it errors or times out, the page still renders the movie grid.
const MILES_RADIUS = 25;
const METERS = Math.round(MILES_RADIUS * 1609.34);

function milesBetween(lat1, lon1, lat2, lon2) {
  const R = 3958.8;
  const rad = d => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Returns { theaters, failed }. `failed` distinguishes "Overpass was down"
// from "genuinely no cinemas within range" — both used to collapse to the
// same empty array, which meant a transient outage got cached for 24 hours
// as if it were a real answer. A rural ZIP with no nearby theaters stays
// cacheable; an outage should not be.
async function nearbyTheaters({ lat, lng }) {
  if (lat == null || lng == null) return { theaters: [], failed: false };

  const query =
    `[out:json][timeout:25];` +
    `(node["amenity"="cinema"](around:${METERS},${lat},${lng});` +
    `way["amenity"="cinema"](around:${METERS},${lat},${lng}););` +
    `out center tags;`;

  // Public Overpass instances rate-limit hard and can take ~20s under load, so
  // allow a generous timeout and fall through to a mirror on failure.
  // (overpass.osm.ch is excluded on purpose — it only holds Swiss data and
  // answers US queries with an empty set, which looks like success.)
  const ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter"
  ];

  let r = null;
  for (const endpoint of ENDPOINTS) {
    try {
      const attempt = await axios.post(
        endpoint,
        new URLSearchParams({ data: query }).toString(),
        {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            // Overpass asks for an identifying UA and 406s without a valid one.
            "User-Agent": "Cinemetrics/1.0 (portfolio project)"
          },
          timeout: 30000
        }
      );
      // An empty array is truthy — check length, or a mirror with no data for
      // this region silently ends the loop.
      if (attempt.data?.elements?.length) {
        r = attempt;
        break;
      }
    } catch (err) {
      console.warn(`OVERPASS ${new URL(endpoint).host} failed:`, err.message);
    }
  }
  // Both mirrors failed or timed out — a real outage, not "no cinemas here".
  if (!r) return { theaters: [], failed: true };

  try {
    const theaters = (r.data.elements || [])
      .map(e => {
        const eLat = e.lat ?? e.center?.lat;
        const eLng = e.lon ?? e.center?.lon;
        const t = e.tags || {};
        if (!t.name || eLat == null) return null;
        const address = [t["addr:housenumber"], t["addr:street"], t["addr:city"]]
          .filter(Boolean)
          .join(" ");
        return {
          name: t.name,
          brand: t.brand || null,
          address,
          distance: Number(milesBetween(lat, lng, eLat, eLng).toFixed(1)),
          website: t.website || t["contact:website"] || null,
          maps: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `${t.name} ${address}`.trim()
          )}`
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 15);
    return { theaters, failed: false };
  } catch (err) {
    console.warn("OVERPASS parse failed:", err.message);
    return { theaters: [], failed: true };
  }
}

// Pre-filled ticket URLs per chain. Verified to resolve; AMC/Regal reject
// scripted user-agents but behave normally in a browser.
function ticketLinks(title, { zip, city, state }) {
  const q = encodeURIComponent(title);
  const near = encodeURIComponent(`${city}, ${state} ${zip}`.trim());
  return [
    { name: "Fandango", url: `https://www.fandango.com/search?q=${q}&location=${zip}` },
    { name: "AMC", url: `https://www.amctheatres.com/showtimes?location=${zip}` },
    { name: "Regal", url: `https://www.regmovies.com/theatres?zipCode=${zip}` },
    { name: "Cinemark", url: `https://www.cinemark.com/theatres?zip=${zip}` },
    { name: "Google", url: `https://www.google.com/search?q=${q}+showtimes+near+${near}` }
  ];
}

// trending, now playing, popular, videos
router.get("/trending", async (req, res) => {
  const key = process.env.TMDB_API_KEY;
  try {
    const [response, nowPlaying] = await Promise.all([
      axios.get(
        `https://api.themoviedb.org/3/trending/movie/week?api_key=${key}&language=en-US`
      ),
      axios
        .get(
          `https://api.themoviedb.org/3/movie/now_playing?api_key=${key}&language=en-US&region=US`
        )
        .catch(() => null)
    ]);

    const results = response.data.results || [];
    const inTheaters = new Set((nowPlaying?.data?.results || []).map(m => m.id));

    // Only the first five drive the hero, so only those pay for a providers
    // lookup. Everything is behind the 10-minute route cache.
    const hero = results.slice(0, 5);
    await Promise.all(
      hero.map(async movie => {
        if (inTheaters.has(movie.id)) {
          movie.availability = { type: "theaters", label: "Playing in theaters" };
          return;
        }
        try {
          const wp = await axios.get(
            `https://api.themoviedb.org/3/movie/${movie.id}/watch/providers?api_key=${key}`,
            { timeout: 8000 }
          );
          const flatrate = wp.data?.results?.US?.flatrate || [];
          if (flatrate.length) {
            // Prefer the shortest name — TMDB lists "Netflix" alongside
            // resold variants like "Netflix Standard with Ads".
            const best = [...flatrate].sort(
              (a, b) => a.provider_name.length - b.provider_name.length
            )[0];
            movie.availability = {
              type: "streaming",
              provider: best.provider_name,
              label: `Now streaming on ${best.provider_name}`,
              logo: best.logo_path
                ? `https://image.tmdb.org/t/p/w45${best.logo_path}`
                : null
            };
          }
        } catch {
          /* availability is a nice-to-have; the hero renders fine without it */
        }
      })
    );

    res.json({ results });
  } catch (error) {
    res.status(500).json({ message: "Failed to load trending movies" });
  }
});

router.get("/now_playing", async (req, res) => {
  try {
    const response = await axios.get(
      `https://api.themoviedb.org/3/movie/now_playing?api_key=${process.env.TMDB_API_KEY}&language=en-US&region=US`
    );
    res.json({ results: response.data.results });
  } catch (error) {
    res.status(500).json({ message: "Failed to load now playing" });
  }
});

// Batched "where to watch" lookup for a page's worth of cards at once,
// instead of the old approach (server/routes/movies.js's /trending handler)
// which only paid for a providers call on the first 5 hero items. Each
// movie ID's result is cached individually for 24h — watch-provider
// availability barely changes day to day, so repeat views of the same grid
// cost nothing after the first visitor warms the cache.
const AVAILABILITY_TTL_MS = 24 * 60 * 60 * 1000;

router.post("/meta/availability", async (req, res) => {
  try {
    const { movieIds } = req.body;
    const ids = Array.isArray(movieIds)
      ? [...new Set(movieIds.map(Number).filter(id => !Number.isNaN(id)))]
      : [];
    if (!ids.length) return res.json({});

    const key = process.env.TMDB_API_KEY;
    const result = {};
    const uncached = [];
    for (const id of ids) {
      const hit = getCached(`availability:${id}`);
      if (hit !== undefined) {
        if (hit) result[id] = hit;
      } else {
        uncached.push(id);
      }
    }

    if (uncached.length) {
      // One now_playing call covers every uncached id's "in theaters" check,
      // rather than a separate TMDB round trip per movie.
      const nowPlaying = await axios
        .get(
          `https://api.themoviedb.org/3/movie/now_playing?api_key=${key}&language=en-US&region=US`
        )
        .catch(() => null);
      const inTheaters = new Set((nowPlaying?.data?.results || []).map(m => m.id));

      await Promise.all(
        uncached.map(async id => {
          let availability = null;
          if (inTheaters.has(id)) {
            availability = { type: "theaters", label: "Playing in theaters" };
          } else {
            try {
              const wp = await axios.get(
                `https://api.themoviedb.org/3/movie/${id}/watch/providers?api_key=${key}`,
                { timeout: 8000 }
              );
              const flatrate = wp.data?.results?.US?.flatrate || [];
              if (flatrate.length) {
                const best = [...flatrate].sort(
                  (a, b) => a.provider_name.length - b.provider_name.length
                )[0];
                availability = {
                  type: "streaming",
                  provider: best.provider_name,
                  label: `Now streaming on ${best.provider_name}`,
                  logo: best.logo_path
                    ? `https://image.tmdb.org/t/p/w45${best.logo_path}`
                    : null
                };
              }
            } catch {
              /* availability is a nice-to-have; the card renders fine without it */
            }
          }
          setCached(`availability:${id}`, availability, AVAILABILITY_TTL_MS);
          if (availability) result[id] = availability;
        })
      );
    }

    res.json(result);
  } catch (err) {
    console.error("MOVIE AVAILABILITY ERROR:", err.message);
    res.status(500).json({ error: "Could not load availability" });
  }
});

router.get("/popular", async (req, res) => {
  try {
    const response = await axios.get(
      `https://api.themoviedb.org/3/movie/popular?api_key=${process.env.TMDB_API_KEY}&language=en-US&region=US`
    );
    res.json({ results: response.data.results });
  } catch (error) {
    res.status(500).json({ message: "Failed to load popular" });
  }
});

// Top rated — lifetime highest rated on TMDB. Complements trending/popular.
// TMDB's own /movie/top_rated has no vote-count floor, so a brand-new film
// with a few hundred enthusiastic votes at 9.0 ranks above The Shawshank
// Redemption (31,000+ votes, 8.7) on a row literally labeled "Top Rated of
// All Time." Discover with a real floor gives control TMDB's canned
// endpoint doesn't: sort by rating, but only among films enough people have
// actually weighed in on to make that rating mean something.
router.get("/top_rated", async (req, res) => {
  try {
    const response = await axios.get(
      "https://api.themoviedb.org/3/discover/movie",
      {
        params: {
          api_key: process.env.TMDB_API_KEY,
          language: "en-US",
          region: "US",
          sort_by: "vote_average.desc",
          "vote_count.gte": 3000
        },
        timeout: 8000
      }
    );
    res.json({ results: response.data.results });
  } catch {
    res.status(500).json({ message: "Failed to load top rated" });
  }
});

// Movie detail — title, runtime, genres, tagline, cast, similar, and
// "where to watch" (JustWatch data via TMDB) in a single payload.
router.get("/:id/details", requireNumericId(), async (req, res) => {
  const movieId = req.params.id;
  const key = process.env.TMDB_API_KEY;
  try {
    // `append_to_response` folds keywords / reviews / release_dates into the
    // same request, so the extra panels cost no additional round trips.
    const [detail, credits, similar, providers] = await Promise.all([
      axios.get(
        `https://api.themoviedb.org/3/movie/${movieId}?api_key=${key}&language=en-US` +
          `&append_to_response=keywords,reviews,release_dates`
      ),
      axios.get(
        `https://api.themoviedb.org/3/movie/${movieId}/credits?api_key=${key}&language=en-US`
      ),
      axios.get(
        `https://api.themoviedb.org/3/movie/${movieId}/similar?api_key=${key}&language=en-US`
      ),
      axios.get(
        `https://api.themoviedb.org/3/movie/${movieId}/watch/providers?api_key=${key}`
      )
    ]);

    const d = detail.data;
    // TMDB returns cast pre-sorted by billing order, so the first 10 are the
    // top-billed 10 of (often) 90+ credited actors.
    const cast = (credits.data.cast || []).slice(0, 10).map(c => ({
      id: c.id,
      name: c.name,
      character: c.character,
      profile_path: c.profile_path
    }));
    const crewList = credits.data.crew || [];
    const director = crewList.find(c => c.job === "Director");
    const writers = crewList
      .filter(c => ["Screenplay", "Writer", "Story"].includes(c.job))
      .map(c => ({ id: c.id, name: c.name }))
      // The same person can be credited for both Screenplay and Story.
      .filter((w, i, arr) => arr.findIndex(x => x.id === w.id) === i)
      .slice(0, 4);

    // Headshot crew block for the modal: directors, then writers, then
    // producers. One card per person — someone credited as both Producer and
    // Screenplay shows once, with their jobs joined.
    const CREW_JOBS = [
      "Director",
      "Screenplay",
      "Writer",
      "Story",
      "Producer",
      "Executive Producer"
    ];
    const crewByPerson = new Map();
    for (const c of crewList) {
      if (!CREW_JOBS.includes(c.job)) continue;
      const existing = crewByPerson.get(c.id);
      if (existing) {
        if (!existing.jobs.includes(c.job)) existing.jobs.push(c.job);
      } else {
        crewByPerson.set(c.id, {
          id: c.id,
          name: c.name,
          profile_path: c.profile_path,
          jobs: [c.job]
        });
      }
    }
    const rank = p => Math.min(...p.jobs.map(j => CREW_JOBS.indexOf(j)));
    const ranked = [...crewByPerson.values()].sort((a, b) => rank(a) - rank(b));

    // Big studio films credit a dozen executive producers, which would bury
    // the director and writers. Keep every director/writer, cap producers.
    let producersKept = 0;
    const crew = ranked
      .filter(p => {
        const isProducerOnly = p.jobs.every(j => j === "Producer" || j === "Executive Producer");
        if (!isProducerOnly) return true;
        producersKept += 1;
        return producersKept <= 3;
      })
      .slice(0, 10)
      .map(p => ({ ...p, job: p.jobs.join(", ") }));

    // US MPAA certification (PG-13 etc.) lives in the release_dates payload.
    const usRelease = (d.release_dates?.results || []).find(r => r.iso_3166_1 === "US");
    const certification =
      (usRelease?.release_dates || []).map(r => r.certification).find(Boolean) || null;

    const keywords = (d.keywords?.keywords || []).slice(0, 8).map(k => k.name);

    // Written reviews, newest first, with the reviewer's own 0-10 score.
    const reviews = (d.reviews?.results || [])
      .map(r => ({
        id: r.id,
        author: r.author_details?.username || r.author,
        rating: typeof r.author_details?.rating === "number" ? r.author_details.rating : null,
        avatar: r.author_details?.avatar_path || null,
        created_at: r.created_at,
        url: r.url,
        content: r.content
      }))
      .sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0))
      .slice(0, 6);

    const us = providers.data?.results?.US || {};
    const watchProviders = {
      link: us.link || null,
      stream: (us.flatrate || []).map(p => ({
        name: p.provider_name,
        logo: p.logo_path ? `https://image.tmdb.org/t/p/w92${p.logo_path}` : null
      })),
      rent: (us.rent || []).map(p => ({
        name: p.provider_name,
        logo: p.logo_path ? `https://image.tmdb.org/t/p/w92${p.logo_path}` : null
      })),
      buy: (us.buy || []).map(p => ({
        name: p.provider_name,
        logo: p.logo_path ? `https://image.tmdb.org/t/p/w92${p.logo_path}` : null
      }))
    };

    res.json({
      id: d.id,
      title: d.title,
      tagline: d.tagline || "",
      overview: d.overview || "",
      poster_path: d.poster_path,
      backdrop_path: d.backdrop_path,
      release_date: d.release_date,
      runtime: d.runtime,
      vote_average: d.vote_average,
      vote_count: d.vote_count,
      genres: (d.genres || []).map(g => g.name),
      homepage: d.homepage,
      imdb_id: d.imdb_id,
      certification,
      keywords,
      director: director ? { id: director.id, name: director.name } : null,
      writers,
      crew,
      cast,
      reviews,
      review_count: d.reviews?.total_results || 0,
      similar: (similar.data.results || [])
        .filter(m => m.poster_path)
        .slice(0, 12),
      watchProviders
    });
  } catch (err) {
    console.error("DETAIL ERROR:", err.response?.data || err.message);
    res.status(404).json({ message: "Could not load movie details" });
  }
});

// for trailers
router.get("/:id/videos", requireNumericId(), async (req, res) => {
  const movieId = req.params.id;
  try {
    const response = await axios.get(
      `https://api.themoviedb.org/3/movie/${movieId}?api_key=${process.env.TMDB_API_KEY}&append_to_response=videos&language=en-US`
    );
    const videos = response.data.videos?.results || [];
    res.json({ results: videos });
  } catch {
    res.status(500).json({ message: "Failed to load videos", results: [] });
  }
});

// my favorite upcoming movies — auto-hides entries whose release has passed
// and also surfaces a "Popular" row from TMDB /discover for movies releasing
// after today so the page stays fresh without manual curation.
router.get("/upcoming-curated", async (req, res) => {
  console.log("Curated route HIT!");

  try {
    const headers = {
      Authorization: `Bearer ${TMDB_ACCESS_TOKEN}`
    };

    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

    // customDate was always preferred over TMDB's own release_date, even when
    // TMDB had a confirmed one — so a hand-typed guess from whenever this list
    // was last edited could silently outrank a date TMDB later corrected.
    // Frozen III showed "Nov 25, 2026" here while TMDB already had 2027-11-24;
    // The Batman Part II showed 2027-10-01 against TMDB's 2028-02-17. Flipped
    // the priority: live TMDB data (US theatrical, then any release_date) wins
    // whenever it exists; the curated date is now only a fallback for films
    // TMDB hasn't scheduled yet.
    const fetchMovie = async (m) => {
      try {
        const response = await axios.get(
          `https://api.themoviedb.org/3/movie/${m.id}`,
          { headers, params: { append_to_response: "release_dates" } }
        );
        const d = response.data;
        const usReleases =
          (d.release_dates?.results || []).find(r => r.iso_3166_1 === "US")
            ?.release_dates || [];
        const usDate =
          usReleases.find(r => r.type === 3)?.release_date?.slice(0, 10) ||
          usReleases.find(r => r.type === 2)?.release_date?.slice(0, 10) ||
          null;
        return {
          ...d,
          release_date: usDate || m.date || d.release_date,
          customDate: usDate ? null : m.date
        };
      } catch (err) {
        if (err.response && err.response.status === 404) {
          console.warn(`Movie ID ${m.id} not found on TMDB, skipping.`);
          return null;
        }
        console.error("CURATED ERROR:", err.response?.data || err.message);
        return null;
      }
    };

    // Drop anything whose curated date or TMDB release_date has already passed,
    // then sort ascending so the next upcoming appears first.
    const filterAndSort = list =>
      list
        .filter(m => {
          const d = m.customDate || m.release_date || "";
          return d && d >= today;
        })
        .sort((a, b) => {
          const da = a.customDate || a.release_date || "";
          const db = b.customDate || b.release_date || "";
          return da.localeCompare(db);
        });

    // Which array a film was hand-placed in no longer decides its section —
    // now that release_date above is resolved from live TMDB data, a film can
    // drift years (The Batman: Part II moved from a typed "2027-10-01" to
    // TMDB's actual 2028-02-18). Bucketing by original array membership would
    // show it under a "2027 Releases" heading next to a 2028 date. Merge both
    // lists and re-bucket by the year the resolved date actually falls in;
    // anything outside 2026/2027 drops from this curated section (the page's
    // own subtitle already scopes it to "2026 and 2027") rather than being
    // mislabeled.
    const [resolved2026, resolved2027] = await Promise.all([
      Promise.all(curated2026.map(fetchMovie)).then(arr => arr.filter(Boolean)),
      Promise.all(curated2027.map(fetchMovie)).then(arr => arr.filter(Boolean))
    ]);
    const byYear = { 2026: [], 2027: [] };
    for (const m of [...resolved2026, ...resolved2027]) {
      const year = Number(String(m.release_date || "").slice(0, 4));
      if (byYear[year]) byYear[year].push(m);
    }
    const [movies2026, movies2027] = [
      filterAndSort(byYear[2026]),
      filterAndSort(byYear[2027])
    ];

    // Also pull TMDB's most-anticipated upcoming so the page stays fresh with
    // movies we didn't manually curate.
    // vote_count.gte=20 made this query return 0 results, always — an
    // unreleased film can't have accumulated 20 votes yet, so the filter
    // wasn't narrowing the list, it was eliminating it. Nothing here has
    // released, so there's no established-audience signal to filter noise
    // out of; dropped the floor and lean on popularity.desc plus a
    // poster_path check instead.
    let popular = [];
    try {
      const nextYearMax = new Date();
      nextYearMax.setFullYear(nextYearMax.getFullYear() + 2);
      const discoverResp = await axios.get(
        "https://api.themoviedb.org/3/discover/movie",
        {
          params: {
            api_key: process.env.TMDB_API_KEY,
            "primary_release_date.gte": today,
            "primary_release_date.lte": nextYearMax.toISOString().slice(0, 10),
            sort_by: "popularity.desc",
            include_adult: false,
            language: "en-US",
            region: "US"
          },
          timeout: 8000
        }
      );
      popular = (discoverResp.data?.results || [])
        .filter(m => m.poster_path)
        .slice(0, 20);
    } catch (err) {
      console.warn("Upcoming-popular fallback failed:", err.message);
    }

    res.json({
      "2026": movies2026,
      "2027": movies2027,
      popular
    });

    console.log("SUCCESS! Sending curated JSON.");
  } catch (err) {
    console.error("CURATED ERROR:", err.response?.data || err.message);
    res.status(500).json({ error: err.message });
  }
});

// fallback for getting single movie
router.get("/:id", requireNumericId(), async (req, res) => {
  try {
    const response = await axios.get(
      `https://api.themoviedb.org/3/movie/${req.params.id}?api_key=${process.env.TMDB_API_KEY}&language=en-US`
    );
    res.json(response.data);
  } catch {
    res.status(404).json({ message: "Movie not found" });
  }
});

export default router;
