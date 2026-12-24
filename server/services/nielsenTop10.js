// File: server/services/nielsenTop10.js
// Purpose: Real per-provider "most watched" data for the TV page.
// Notes: TMDB has no viewership numbers — its `popularity` score is an
//        all-time composite that surfaces decades-old shows as "popular".
//        Nielsen's public Streaming Top 10 page (nielsen.com/data-center/
//        top-ten) is the one free, unblocked, industry-standard source that
//        measures real weekly viewing minutes AND attributes each title to
//        its streaming service(s) — exactly the "who's actually watching
//        what, where" data TMDB can't provide. The page renders its tables
//        as plain server-side HTML (no JS, no bot wall — unlike FlixPatrol,
//        which 403s automated requests), so a plain fetch + regex parse
//        works without a headless browser or a scraping library.
import axios from "axios";

const NIELSEN_URL = "https://www.nielsen.com/data-center/top-ten/";

// Nielsen's own provider labels, mapped to our TMDB watch-provider ids
// (server/routes/tv.js TV_PROVIDERS). Nielsen also lists Paramount+ and
// Pluto TV, which we don't have a tab for — those just won't match anything
// below and are silently dropped.
const PROVIDER_NAME_TO_ID = {
  netflix: 8,
  "hbo max": 1899,
  "prime video": 9,
  "disney+": 337,
  "apple tv": 350, // Nielsen's label omits the "+"
  hulu: 15,
  peacock: 386
};

function decodeEntities(s) {
  return s
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&#8211;/g, "-")
    .replace(/&nbsp;/g, " ");
}

function cellText(raw) {
  return decodeEntities(raw.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

// Nielsen's markup renders some numeric cells twice, space-separated, for an
// accessible/visual pair (e.g. "406 406", "240 240") — collapse that back to
// the real value rather than failing to parse a number at all.
function parseMinutes(raw) {
  const cleaned = (raw || "").replace(/,/g, "");
  // Nielsen's markup renders some numeric cells twice, space-separated
  // (e.g. "406 406"), for an accessible/visual pair.
  const doubled = cleaned.match(/^(\d{1,6})\s+\1$/);
  const n = Number(doubled ? doubled[1] : cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Every streaming chart on the page (Overall, Originals, Acquired, Movies)
// shares a "Streaming Provider(s)" column — that's the fingerprint used to
// find them, rather than hardcoding table ids, which Nielsen has reshuffled
// before.
function parseStreamingTables(html) {
  const entries = [];
  const tableRe = /<table[^>]*id="num\d+"[^>]*>([\s\S]*?)<\/table>/g;
  let tableMatch;

  while ((tableMatch = tableRe.exec(html))) {
    const rows = [...tableMatch[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(r =>
      [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(c => cellText(c[1]))
    );
    if (!rows.length) continue;

    const header = rows[0].map(h => h.toLowerCase());
    const providerIdx = header.findIndex(h => h.includes("streaming provider"));
    if (providerIdx === -1) continue; // not a streaming chart — skip (box office, ads, games, etc.)

    // Nielsen's Movies chart has no "# of Episodes" column — this service only
    // feeds the TV page's /tv/providers, so movie rows (which TMDB's
    // /search/tv can never resolve) are intentionally skipped here. Worth
    // revisiting for the Movies page separately.
    const isMovieTable = !header.some(h => h.includes("episode"));
    if (isMovieTable) continue;

    const titleIdx = header.findIndex(h => h.includes("program name"));
    const rankIdx = header.findIndex(h => h === "rank");
    const minutesIdx = header.findIndex(h => h.includes("minutes"));
    if (titleIdx === -1 || rankIdx === -1 || minutesIdx === -1) continue;

    for (const cells of rows.slice(1)) {
      const title = cells[titleIdx];
      const rank = Number(cells[rankIdx]);
      const minutes = parseMinutes(cells[minutesIdx]);
      // A title can stream on several services at once — Nielsen packs those
      // into one cell as "Netflix | Pluto TV" rather than separate columns.
      const providers = cells
        .slice(providerIdx)
        .flatMap(cell => cell.split("|").map(p => p.trim()))
        .filter(Boolean);
      if (!title || !Number.isFinite(rank) || !providers.length) continue;
      entries.push({ title, rank, minutes, providers });
    }
  }

  // The same title often appears in both the "Overall" table and whichever
  // of Originals/Acquired/Movies it belongs to — keep its best (lowest) rank
  // and union every provider mention across tables.
  const byTitle = new Map();
  for (const entry of entries) {
    const key = entry.title.toLowerCase();
    const existing = byTitle.get(key);
    if (!existing) {
      byTitle.set(key, { ...entry, providers: [...entry.providers] });
      continue;
    }
    existing.rank = Math.min(existing.rank, entry.rank);
    existing.minutes = Math.max(existing.minutes || 0, entry.minutes || 0) || existing.minutes;
    for (const p of entry.providers) {
      if (!existing.providers.includes(p)) existing.providers.push(p);
    }
  }
  return [...byTitle.values()];
}

// Titles come from several charts, each with its own #1, so their ranks can't be
// mixed: a service's list used to read #1, #2, #2, #3. Minutes watched mean the
// same thing in every chart, so rank by those within the service.
export function rankByMinutes(list) {
  list.sort((a, b) => (b.minutes || 0) - (a.minutes || 0) || a.rank - b.rank);
  list.forEach((entry, i) => (entry.rank = i + 1));
  return list;
}

let cache = { at: 0, byProviderId: new Map() };
const CACHE_TTL = 6 * 60 * 60 * 1000; // Nielsen republishes this weekly; 6h is plenty fresh.

async function loadNielsenData() {
  if (Date.now() - cache.at < CACHE_TTL && cache.byProviderId.size) {
    return cache.byProviderId;
  }

  const { data: html } = await axios.get(NIELSEN_URL, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; CinemetricsBot/1.0)" },
    timeout: 10000
  });

  const entries = parseStreamingTables(html);
  const byProviderId = new Map();
  for (const entry of entries) {
    for (const providerName of entry.providers) {
      const id = PROVIDER_NAME_TO_ID[providerName.trim().toLowerCase()];
      if (!id) continue;
      if (!byProviderId.has(id)) byProviderId.set(id, []);
      byProviderId.get(id).push({ title: entry.title, rank: entry.rank, minutes: entry.minutes });
    }
  }
  for (const list of byProviderId.values()) rankByMinutes(list);

  cache = { at: Date.now(), byProviderId };
  return byProviderId;
}

// Real, Nielsen-measured "most watched this week" titles for one TMDB
// watch-provider id. Returns [] (never throws into the caller) if Nielsen
// is unreachable or this provider had no qualifying title this week —
// callers should treat this as a supplement to TMDB discover, not a
// replacement, since Nielsen only reports ~10-40 titles total per week
// across every service combined.
export async function getNielsenTop10(providerId) {
  try {
    const byProviderId = await loadNielsenData();
    return byProviderId.get(Number(providerId)) || [];
  } catch (err) {
    console.error("NIELSEN TOP 10 ERROR:", err.message);
    return [];
  }
}
