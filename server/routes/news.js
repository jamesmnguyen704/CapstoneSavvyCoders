// File: server/routes/news.js
// Purpose: Aggregates movie AND TV news from a curated set of sources.
//          Kept intentionally small to avoid Valnet-network churn
//          (MovieWeb/Collider/ScreenRant all share editorial).
// Endpoints:
//   GET /        → movie-focused feed
//   GET /tv      → TV-focused feed (streaming shows, prestige, reality)
// Notes:
//   - Returned shape: { results: [{ id, title, url, image, excerpt,
//     source, publishedAt, tags, firstSeenAt, relatedSources }] }, sorted
//     by date desc. firstSeenAt and relatedSources are additive — every
//     field that existed before is unchanged, so an existing consumer that
//     only reads the old fields sees no difference.
//   - All feeds run in parallel with individual timeouts so one slow
//     source can't drag the whole response down.
//   - Dedupe is URL-based AND title-similarity-based to catch the same
//     story syndicated across publishers, PLUS a second entity/wording-aware
//     pass (server/services/newsEventGrouping.js) that catches differently
//     worded independent reports of the same development — the first pass
//     alone requires near-identical headlines and misses this case (see
//     docs/project-status.md's Step B research). A matched duplicate is no
//     longer discarded — it's attached to the surviving article's
//     relatedSources[] (url, publisher, publishedAt, firstSeenAt, and
//     which rule matched it), so every publisher independently reporting the
//     same development stays visible instead of silently collapsing into one.
//   - firstSeenAt is the genuine moment Cinemetrics' own discovery pass
//     first saw that URL, persisted in Mongo (server/models/newsFirstSeen.js)
//     so it survives both the 5-minute response cache and a server restart.
//     It is never backfilled from the article's own publishedAt.

import express from "express";
import axios from "axios";
import Parser from "rss-parser";
import { cacheJson } from "../utils/cache.js";
import { recordFirstSeen } from "../services/newsFirstSeen.js";
import { mergeByEvent } from "../services/newsEventGrouping.js";

const router = express.Router();

// RSS aggregation is slow and the wires only move every few minutes.
router.use(cacheJson(5 * 60 * 1000));

const parser = new Parser({
  timeout: 7000,
  customFields: {
    item: [
      ["media:content", "mediaContent", { keepArray: true }],
      ["media:thumbnail", "mediaThumbnail", { keepArray: true }],
      ["enclosure", "enclosure"],
      ["content:encoded", "contentEncoded"]
    ]
  }
});

const GUARDIAN_BASE = "https://content.guardianapis.com/search";

// How many stories the feed returns, and how many any one outlet may supply.
// Per-source cap is deliberately low: the gaming list now runs to 16 feeds, and
// at 6 apiece the high-volume wires (IGN, Kotaku, Destructoid) filled all 40
// slots before the slower hardware feeds got a look in.
const MAX_RESULTS = 40;
const MAX_PER_SOURCE = 4;

// Movie-focused configuration.
// Every URL here was verified live before being added — parses, returns items,
// and carries usable images. Feeds that 404'd (Empire, Vulture), paywalled
// (EW, 402), timed out (AV Club), or had gone stale (IndieWire's newest item
// was over two years old) are listed in REJECTED_FEEDS below so nobody
// re-adds them. Valnet properties (Collider / ScreenRant / CBR) are still
// excluded on purpose: they parse fine but publish near-identical headlines
// across all three, so they'd eat slots the dedupe pass can't fully reclaim.
const MOVIE_FEEDS = [
  { source: "IGN",          url: "https://feeds.feedburner.com/ign/movies-all" },
  { source: "/Film",        url: "https://www.slashfilm.com/feed/" },
  { source: "Deadline",     url: "https://deadline.com/v/film/feed/" },
  { source: "Variety",      url: "https://variety.com/v/film/feed/" },
  { source: "FirstShowing", url: "https://www.firstshowing.net/feed/" },
  { source: "Polygon",      url: "https://www.polygon.com/rss/index.xml" },
  { source: "BBC",          url: "https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml" },
  { source: "JoBlo",        url: "https://www.joblo.com/feed/" },
  { source: "MovieWeb",     url: "https://movieweb.com/feed/movie-news/" },
  { source: "ComingSoon",   url: "https://www.comingsoon.net/movies/news/feed" },
  { source: "Rotten Tomatoes", url: "https://editorial.rottentomatoes.com/feed/" },
  // THR's feed carries no image data at all — no enclosure, no media:* tags,
  // and a ~180-char description with no inline <img>. Its cards fall back to
  // the placeholder tile. Kept anyway because the reporting is worth it.
  { source: "The Hollywood Reporter", url: "https://www.hollywoodreporter.com/c/movies/feed/" }
];
const MOVIE_GUARDIAN = {
  section: "film",
  query: [
    "marvel", "MCU", "avengers",
    "DC", "batman", "superman", "spider-man",
    '"star wars"', '"box office"', "blockbuster", "franchise", "sequel",
    '"comic-con"', '"comic con"', "cinemacon", '"cinema con"',
    "superhero", "disney", "pixar", "james bond",
    "james cameron", "dune", "avatar"
  ].join(" OR ")
};

// TV-focused configuration — streaming prestige, adult superhero,
// genre series that matter (not daytime soaps / local news).
const TV_FEEDS = [
  { source: "IGN",        url: "https://feeds.feedburner.com/ign/tv-all" },
  { source: "Deadline",   url: "https://deadline.com/v/tv/feed/" },
  { source: "Variety",    url: "https://variety.com/v/tv/feed/" },
  { source: "TVLine",     url: "https://tvline.com/feed/" },
  { source: "Decider",    url: "https://decider.com/feed/" },
  { source: "MovieWeb",   url: "https://movieweb.com/feed/tv-news/" },
  { source: "ComingSoon", url: "https://www.comingsoon.net/tv/news/feed" },
  { source: "Rotten Tomatoes", url: "https://editorial.rottentomatoes.com/feed/" },
  { source: "The Hollywood Reporter", url: "https://www.hollywoodreporter.com/c/tv/feed/" }
];

// Streaming-focused configuration — what just landed on which service,
// release schedules, and platform business news.
const STREAMING_FEEDS = [
  { source: "ComingSoon",      url: "https://www.comingsoon.net/streaming/news/feed" },
  { source: "Decider",         url: "https://decider.com/feed/" },
  { source: "What's on Netflix", url: "https://www.whats-on-netflix.com/feed/" },
  { source: "TVLine",          url: "https://tvline.com/feed/" },
  { source: "Variety",         url: "https://variety.com/v/digital/feed/" }
];
const STREAMING_GUARDIAN = {
  section: "tv-and-radio",
  query: [
    "netflix", '"hbo max"', '"apple tv"', "hulu", '"amazon prime"',
    '"prime video"', '"disney plus"', '"disney+"', "peacock", "paramount",
    "streaming", '"box set"', "binge"
  ].join(" OR ")
};

// Gaming — platform-balanced (Nintendo Life / Push Square / Pure Xbox cover
// Switch / PlayStation / Xbox respectively) plus the general trades.
const GAMING_FEEDS = [
  { source: "IGN",           url: "https://feeds.feedburner.com/ign/games-all" },
  { source: "GameSpot",      url: "https://www.gamespot.com/feeds/news/" },
  { source: "Eurogamer",     url: "https://www.eurogamer.net/feed" },
  { source: "PC Gamer",      url: "https://www.pcgamer.com/rss/" },
  { source: "Kotaku",        url: "https://kotaku.com/rss" },
  { source: "Nintendo Life", url: "https://www.nintendolife.com/feeds/latest" },
  { source: "Push Square",   url: "https://www.pushsquare.com/feeds/latest" },
  { source: "Pure Xbox",     url: "https://www.purexbox.com/feeds/latest" },
  { source: "ComingSoon",    url: "https://www.comingsoon.net/games/news/feed" },
  // Hardware and adjacent tech — the console/game feeds above barely cover
  // handhelds, GPUs, VR or storefront platform news.
  { source: "Rock Paper Shotgun", url: "https://www.rockpapershotgun.com/feed" },
  { source: "The Verge",     url: "https://www.theverge.com/rss/games/index.xml" },
  { source: "Ars Technica",  url: "https://feeds.arstechnica.com/arstechnica/gaming" },
  { source: "Tom's Hardware", url: "https://www.tomshardware.com/feeds/all" },
  { source: "Road to VR",    url: "https://www.roadtovr.com/feed/" },
  { source: "Windows Central", url: "https://www.windowscentral.com/feeds/all" },
  { source: "Destructoid",   url: "https://www.destructoid.com/feed/" }
];
const GAMING_GUARDIAN = {
  section: "games",
  query: [
    "playstation", "xbox", "nintendo", "switch", "steam", '"game pass"',
    '"grand theft auto"', "zelda", "mario", "pokemon", '"call of duty"',
    "esports", '"video game"', "indie",
    '"steam deck"', "handheld", "gpu", "nvidia", '"graphics card"', "vr headset"
  ].join(" OR ")
};

// Checked and deliberately not used — keep this list so a dead feed doesn't
// get re-added later. (Same reason /Film's TV URL was dropped previously.)
export const REJECTED_FEEDS = {
  "https://www.marvel.com/rss/news": "403 — Marvel.com blocks non-browser clients",
  "https://www.slashfilm.com/category/marvel/feed/": "404",
  "https://thedirect.com/feed": "200 but zero parseable items",
  "https://www.engadget.com/gaming/rss.xml": "404 — Engadget has no gaming-only feed",
  "https://www.empireonline.com/movies/news/feed/": "404",
  "https://www.vulture.com/rss/index.xml": "404",
  "https://ew.com/feed/": "402 paywall",
  "https://www.avclub.com/rss": "times out (>12s)",
  "https://www.indiewire.com/c/film/feed/": "stale — newest item 2+ years old",
  "https://www.screendaily.com/1.rss": "parses but returns 0 items",
  "https://collider.com/feed/": "Valnet — duplicates ScreenRant/CBR",
  "https://screenrant.com/feed/": "Valnet — duplicates Collider/CBR",
  "https://www.cbr.com/feed/": "Valnet — duplicates Collider/ScreenRant"
};
const TV_GUARDIAN = {
  section: "tv-and-radio",
  query: [
    '"the boys"', "invincible", "daredevil", '"house of the dragon"',
    '"last of us"', "severance", "succession", "stranger things",
    "mandalorian", "loki", '"what if"', "wednesday", "bridgerton",
    '"squid game"', "beef", '"true detective"', '"the bear"',
    "streaming", "netflix", '"hbo max"', '"apple tv"', "hulu",
    '"amazon prime"', "paramount", '"disney plus"', "peacock"
  ].join(" OR ")
};

function stripHtml(s) {
  return String(s ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

// Normalize a title for similarity comparison: lowercase, strip punctuation,
// drop common filler words, and clip to the first 8 keywords. Different
// publishers syndicating the same story usually keep 5+ shared keywords.
const STOP_WORDS = new Set([
  "the","a","an","and","or","of","to","in","on","for","with","is","are",
  "this","that","his","her","its","from","by","at","as","new","says"
]);
function titleKey(title) {
  return String(title || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(w => w && !STOP_WORDS.has(w))
    .slice(0, 8)
    .join(" ");
}

// The frontend drops this straight into style="background-image:url('...')".
// HTML-escaping on render isn't enough there: the browser decodes &#39; back
// to a literal ' before CSS ever sees the attribute, so an unescaped quote
// baked into the URL itself breaks out of url('...') and injects arbitrary
// CSS. This is the server-side gate — only a well-formed http(s) URL with no
// quote/paren/whitespace characters makes it through, so every caller gets a
// value that's already safe to embed, not just one view that remembered to
// re-check it.
function isSafeImageUrl(url) {
  return typeof url === "string" && /^https?:\/\/[^\s'"()]+$/.test(url);
}

function extractImage(item) {
  // Try several common RSS image locations in priority order.
  let candidate = null;
  if (item.enclosure?.url && /^image\//i.test(item.enclosure.type || "image/")) {
    candidate = item.enclosure.url;
  } else if (Array.isArray(item.mediaContent) && item.mediaContent[0]?.$.url) {
    candidate = item.mediaContent[0].$.url;
  } else if (Array.isArray(item.mediaThumbnail) && item.mediaThumbnail[0]?.$.url) {
    candidate = item.mediaThumbnail[0].$.url;
  } else {
    // Fall back to the first <img> in the content/description.
    const hay = item.contentEncoded || item.content || item.description || "";
    const match = String(hay).match(/<img[^>]+src=["']([^"']+)["']/i);
    candidate = match ? match[1] : null;
  }
  return isSafeImageUrl(candidate) ? candidate : null;
}

function truncate(s, n) {
  const str = stripHtml(s);
  return str.length > n ? str.slice(0, n - 1).trimEnd() + "…" : str;
}

async function fetchRssSource({ source, url }) {
  try {
    const feed = await parser.parseURL(url);
    return (feed.items || []).slice(0, 8).map(item => ({
      id: item.guid || item.link,
      title: item.title || "",
      url: item.link || "",
      image: extractImage(item),
      excerpt: truncate(item.contentSnippet || item.content || item.description || "", 220),
      source,
      publishedAt: item.isoDate || item.pubDate || null,
      tags: []
    }));
  } catch (err) {
    console.warn(`NEWS RSS ${source} failed:`, err.message);
    return [];
  }
}

async function fetchGuardian({ section, query }) {
  const apiKey = process.env.GUARDIAN_API_KEY || "test";
  try {
    const response = await axios.get(GUARDIAN_BASE, {
      params: {
        section,
        q: query,
        "show-fields": "thumbnail,trailText,byline",
        "show-tags": "keyword",
        "order-by": "newest",
        "page-size": 20,
        "api-key": apiKey
      },
      timeout: 7000
    });
    return (response.data?.response?.results || []).map(item => ({
      id: item.id,
      title: item.webTitle,
      url: item.webUrl,
      image: item.fields?.thumbnail || null,
      excerpt: stripHtml(item.fields?.trailText || ""),
      source: "The Guardian",
      publishedAt: item.webPublicationDate,
      tags: (item.tags || []).map(t => t.webTitle).filter(Boolean)
    }));
  } catch (err) {
    console.warn(`NEWS Guardian (${section}) failed:`, err.message);
    return [];
  }
}

// Pure, synchronous, no network/DB — the actual dedupe/grouping decision,
// pulled out so it can be unit-tested against hand-built fixtures instead of
// live RSS feeds. Takes the sorted, filtered article list `aggregate()`
// assembles and returns the same surviving-article list as before, each now
// carrying relatedSources[] instead of having its duplicates silently
// dropped. Selection of WHICH article survives as primary is unchanged from
// the original behavior (first one encountered in newest-first order).
export function groupAndDedupe(all) {
  const seenUrls = new Set();
  const seenTitles = new Set();
  const perSource = new Map();
  const primaryByUrl = new Map();
  const primaryByTitleKey = new Map();
  const results = [];

  for (const item of all) {
    if (seenUrls.has(item.url)) {
      const owner = primaryByUrl.get(item.url);
      if (owner) owner.relatedSources.push(toRelatedSource(item, "url"));
      continue;
    }

    const key = titleKey(item.title);
    if (key && seenTitles.has(key)) {
      const owner = primaryByTitleKey.get(key);
      if (owner) owner.relatedSources.push(toRelatedSource(item, "title", key));
      continue;
    }

    // A true per-source cap overflow (same prolific outlet, unrelated
    // stories) — not a duplicate of anything, so it's dropped exactly like
    // before rather than attached to any group.
    const used = perSource.get(item.source) || 0;
    if (used >= MAX_PER_SOURCE) continue;

    seenUrls.add(item.url);
    if (key) seenTitles.add(key);
    perSource.set(item.source, used + 1);

    const primary = { ...item, relatedSources: [] };
    results.push(primary);
    primaryByUrl.set(item.url, primary);
    if (key) primaryByTitleKey.set(key, primary);
    if (results.length >= MAX_RESULTS) break;
  }
  return results;
}

function toRelatedSource(item, matchedBy, titleKeyMatched = null) {
  return {
    url: item.url,
    publisher: item.source,
    publishedAt: item.publishedAt || null,
    matchedBy, // "url" or "title" — why the dedupe pass considered this the same story
    titleKeyMatched
  };
}

// Stamps genuine, persisted first-seen timestamps onto the grouped results
// (and their relatedSources) — separated from groupAndDedupe so that pure
// function stays synchronous and DB-free for testing.
export async function attachFirstSeen(results) {
  const allUrls = results.flatMap(r => [r.url, ...r.relatedSources.map(s => s.url)]);
  const firstSeenMap = await recordFirstSeen(allUrls);
  for (const r of results) {
    r.firstSeenAt = firstSeenMap.get(r.url) ?? null;
    for (const rs of r.relatedSources) {
      rs.firstSeenAt = firstSeenMap.get(rs.url) ?? null;
    }
  }
  return results;
}

async function aggregate({ rssFeeds, guardian, match }) {
  const [guardianResults, ...rssResults] = await Promise.all([
    fetchGuardian(guardian),
    ...rssFeeds.map(fetchRssSource)
  ]);

  const all = [...guardianResults, ...rssResults.flat()]
    .filter(a => a && a.title && a.url)
    // `match` narrows a general wire to one beat. The feeds are whole-section
    // firehoses, so without this a Marvel tab is just the movie tab again.
    .filter(a => !match || match.test(`${a.title} ${a.description || ""}`));

  // Sort newest-first so the oldest near-duplicate loses.
  all.sort((a, b) => {
    const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    return tb - ta;
  });

  // Two passes, deliberately kept separate: groupAndDedupe() is the
  // original exact-URL/title-prefix match (untouched, still the one
  // news.grouping.test.js exercises on its own). mergeByEvent() is an
  // additive second pass — entity + word-overlap + time-bound — that
  // catches differently-worded reports of the same development that the
  // first pass structurally can't (see newsEventGrouping.js). Running them
  // in sequence rather than replacing the first pass means the original,
  // well-understood behavior is still exactly what it was; this only adds
  // a further merge on top.
  const deduped = groupAndDedupe(all);
  const results = mergeByEvent(deduped);
  await attachFirstSeen(results);
  return results;
}

// One entry per tab. Adding a tab is adding a row here plus a button in
// views/news.js — the handler below is shared.
// TV and streaming are the same beat in practice — the /tv page shows them as
// one wire, so dedupe across both source lists rather than running two feeds
// that repeat each other.
const TV_STREAMING_FEEDS = [
  ...TV_FEEDS,
  ...STREAMING_FEEDS.filter(f => !TV_FEEDS.some(t => t.url === f.url))
];

// Marvel reuses the movie wire and narrows it by keyword. Titles and characters
// are listed explicitly rather than relying on "marvel" alone, because most
// coverage names the film or the actor without ever saying the studio.
// Every alternative is wrapped in \b: without it "thor" matched inside
// "Author" and "loki" would match "Lokian", pulling unrelated stories onto
// the Marvel page. Each term is grouped so the boundary applies per term,
// not just to the first and last of the list.
const MARVEL_TERMS = [
  "marvel", "mcu", "avengers", "doomsday", "secret wars",
  "x-?men", "fantastic four", "spider-?man", "doctor doom", "dr\\.? doom",
  "thunderbolts", "deadpool", "wolverine", "loki", "thor", "iron man",
  "captain america", "black panther", "daredevil", "multiverse",
  "ant-?man", "doctor strange", "guardians of the galaxy", "hulk",
  "kevin feige", "disney\\+ marvel"
];
const MARVEL_MATCH = new RegExp(
  MARVEL_TERMS.map(t => `\\b(?:${t})\\b`).join("|"),
  "i"
);
const MARVEL_GUARDIAN = {
  section: "film",
  query: ["marvel", "MCU", "avengers", "superhero", '"doctor doom"', "x-men"].join(" OR ")
};
// The general movie wire only yields a handful of Marvel stories on a given
// day, so the Marvel tab adds two superhero-beat outlets on top of it. Both
// verified live: parse, return items, carry Marvel coverage.
const MARVEL_FEEDS = [
  ...MOVIE_FEEDS,
  { source: "ComicBook.com",  url: "https://comicbook.com/feed/" },
  { source: "SuperHeroHype",  url: "https://www.superherohype.com/feed" }
];

// Doomsday wire: the Marvel outlets plus a targeted Guardian search, narrowed
// to the finale itself so a Big Screen row and the Marvel hub can lead with it.
const DOOMSDAY_TERMS = /\b(?:avengers:? doomsday|doomsday|secret wars|doctor doom|dr\.? doom)\b/i;
// Spoiler-free until release: drop stories that advertise spoilers, leaks or
// post-credits/ending talk. Same `.test()` shape the aggregator calls.
const DOOMSDAY_SPOILERS = /\b(?:spoil\w*|leak\w*|post-?credits?|ending explained)\b/i;
const DOOMSDAY_MATCH = {
  test: text => DOOMSDAY_TERMS.test(text) && !DOOMSDAY_SPOILERS.test(text)
};
// ComicBook.com's Avengers: Doomsday tag feed (verified 2026-12-05: 50 items,
// images in the description) replaces its general feed here, so its share of
// the per-source cap goes to Doomsday stories.
const DOOMSDAY_FEEDS = [
  ...MOVIE_FEEDS,
  { source: "ComicBook.com", url: "https://comicbook.com/tag/avengers-doomsday/feed/" },
  { source: "SuperHeroHype", url: "https://www.superherohype.com/feed" }
];
const DOOMSDAY_GUARDIAN = {
  section: "film",
  query: ['"avengers: doomsday"', '"avengers doomsday"', '"secret wars"', '"doctor doom"'].join(" OR ")
};

const TABS = {
  movies:      { path: "/",             label: "movie",     rssFeeds: MOVIE_FEEDS,         guardian: MOVIE_GUARDIAN },
  marvel:      { path: "/marvel",       label: "Marvel",    rssFeeds: MARVEL_FEEDS,        guardian: MARVEL_GUARDIAN, match: MARVEL_MATCH },
  doomsday:    { path: "/doomsday",     label: "Doomsday",  rssFeeds: DOOMSDAY_FEEDS,        guardian: DOOMSDAY_GUARDIAN, match: DOOMSDAY_MATCH },
  tv:          { path: "/tv",           label: "TV",        rssFeeds: TV_FEEDS,            guardian: TV_GUARDIAN },
  streaming:   { path: "/streaming",    label: "streaming", rssFeeds: STREAMING_FEEDS,     guardian: STREAMING_GUARDIAN },
  gaming:      { path: "/gaming",       label: "gaming",    rssFeeds: GAMING_FEEDS,        guardian: GAMING_GUARDIAN },
  tvStreaming: { path: "/tv-streaming", label: "TV",        rssFeeds: TV_STREAMING_FEEDS,  guardian: TV_GUARDIAN }
};

for (const [key, tab] of Object.entries(TABS)) {
  router.get(tab.path, async (req, res) => {
    try {
      const results = await aggregate({
        rssFeeds: tab.rssFeeds,
        guardian: tab.guardian,
        match: tab.match
      });
      if (!results.length) {
        return res
          .status(502)
          .json({ message: `No ${tab.label} news sources responded`, results: [] });
      }
      res.json({ results });
    } catch (err) {
      console.error(`NEWS ${key.toUpperCase()} ERROR:`, err.message);
      res.status(500).json({ message: `Failed to load ${tab.label} news`, results: [] });
    }
  });
}

export default router;
