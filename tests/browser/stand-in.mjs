// File: tests/browser/stand-in.mjs
// Purpose: The whole site on this computer with nothing real behind it: the
//          built pages, and the real API server talking to a pretend TMDB, news
//          and Nielsen. No keys, no network, no database.
// Notes:   Its own package.json keeps the browser driver out of what Netlify and
//          Render install. Build the site first, with
//          VITE_BACKEND_URL=http://127.0.0.1:4998 npm run build.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import axios from "axios";
import Parser from "rss-parser";
import { createWeek } from "../../netlify/lib/week.js";

export const SITE = "http://127.0.0.1:4173";
const API_PORT = 4998;
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../dist");

const NETFLIX = { provider_id: 8, provider_name: "Netflix", logo_path: "/netflix.jpg" };
const HULU = { provider_id: 15, provider_name: "Hulu", logo_path: "/hulu.jpg" };
const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

// Movie 1 and show 1 share a number on purpose: that's how TMDB numbers them.
const movie = id => ({
  id,
  title: `Movie ${id}`,
  overview: `What happens in movie ${id}.`,
  poster_path: `/m${id}.jpg`,
  backdrop_path: `/mb${id}.jpg`,
  release_date: day(-20 - id),
  vote_average: 5 + (id % 5),
  vote_count: 900,
  genre_ids: [28],
  popularity: 100 - id
});
const show = id => ({
  id,
  name: `Show ${id}`,
  overview: `What happens in show ${id}.`,
  poster_path: `/s${id}.jpg`,
  backdrop_path: `/sb${id}.jpg`,
  first_air_date: "2023-05-04",
  vote_average: 8,
  popularity: 100 - id
});
const list = (make, from, count) => Array.from({ length: count }, (_, i) => make(from + i));
const page = results => ({ page: 1, total_pages: 3, total_results: results.length * 3, results });

// Odd numbers are on Netflix, even ones on Hulu.
const providers = id => ({ results: { US: { link: "https://example.com/watch", flatrate: [id % 2 ? NETFLIX : HULU] } } });
const people = { cast: list(id => ({ id, name: `Actor ${id}`, character: `Part ${id}`, profile_path: `/p${id}.jpg` }), 1, 8), crew: [{ id: 50, name: "A Director", job: "Director" }] };

function tmdb(route, params) {
  const [kind, id, rest = ""] = route.match(/^\/(movie|tv)\/(\d+)(.*)$/)?.slice(1) || [];
  if (id) {
    const n = Number(id);
    if (n === 404404) return null;
    if (rest === "/watch/providers") return providers(n);
    if (rest === "/credits") return people;
    if (rest === "/recommendations") return page(list(movie, n + 1, 6));
    if (rest === "/videos") return { results: [{ key: "abc123", site: "YouTube", type: "Trailer", official: true, name: "Trailer", published_at: day(-30) }] };
    if (rest === "/images") return { backdrops: [], posters: [] };
    if (kind === "tv") {
      return { ...show(n), status: "Returning Series", genres: [{ name: "Drama" }], number_of_seasons: 2, number_of_episodes: 20, networks: [], created_by: [], credits: people, "watch/providers": providers(n) };
    }
    return { ...movie(n), runtime: 125, genres: [{ id: 28, name: "Action" }], keywords: { keywords: [] }, reviews: { results: [] }, release_dates: { results: [] } };
  }
  if (route === "/genre/movie/list") return { genres: [{ id: 28, name: "Action" }, { id: 35, name: "Comedy" }] };
  if (route === "/search/multi") return page([{ ...show(1), media_type: "tv" }, { ...movie(1), media_type: "movie" }, { id: 9, name: "A person", media_type: "person" }]);
  if (route === "/search/movie") return page([movie(1)]);
  if (route === "/discover/movie") {
    // Films still to come: one today, then one every ten days.
    if (params["primary_release_date.gte"] === day(0)) return page(list(id => ({ ...movie(id), release_date: day((id - 701) * 10) }), 701, 12));
    // Which services were asked for decides what comes back, as on TMDB.
    const wanted = String(params.with_watch_providers || "").split("|").filter(Boolean).map(Number);
    const all = list(movie, 100 * (params.page || 1), 20);
    return page(wanted.length ? all.filter(m => wanted.includes(m.id % 2 ? 8 : 15)) : all);
  }
  if (route === "/discover/tv") return page(list(show, params.with_watch_providers ? Number(params.with_watch_providers) * 100 : 1, 12));
  if (route.startsWith("/tv/")) return page(list(show, 20, 8));
  if (route.includes("person")) return { id: 1, name: "Actor 1", biography: "", cast: list(movie, 1, 6), crew: [] };
  return page(list(movie, 1, 20));
}

axios.defaults.adapter = async config => {
  const url = new URL(config.url);
  const answer = (status, data) => ({ data, status, statusText: "", headers: {}, config });
  const fail = status => Object.assign(new Error(`stand-in: ${status} ${url.href}`), { config, response: answer(status, {}) });
  if (url.hostname !== "api.themoviedb.org") throw fail(503);
  const data = tmdb(url.pathname.replace("/3", ""), { ...Object.fromEntries(url.searchParams), ...config.params });
  if (!data) throw fail(404);
  return answer(200, data);
};
Parser.prototype.parseURL = async url => ({
  items: list(n => ({ title: `Story ${n} from ${new URL(url).hostname}`, link: `https://example.com/${n}`, isoDate: new Date().toISOString() }), 1, 3)
});
axios.defaults.proxy = false;

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".mp4": "video/mp4", ".svg": "image/svg+xml", ".png": "image/png" };

// Netlify's part: real files first, then the pages listed in _redirects, then
// the not-found page with a real 404.
let saved = null;
const week = createWeek({
  store: { get: async () => saved, set: async v => (saved = v) },
  fetchJson: async path => (await fetch(`http://127.0.0.1:${API_PORT}${path}`)).json()
});

function serveSite() {
  const routes = fs.readFileSync(path.join(DIST, "_redirects"), "utf8").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#")).map(l => l.split(/\s+/)[0]);
  return http.createServer((req, res) => {
    const at = decodeURIComponent(new URL(req.url, SITE).pathname);
    if (at === "/api/this-week") {
      return week(() => {}).then(facts => {
        res.writeHead(facts ? 200 : 503, { "Content-Type": "application/json" });
        res.end(JSON.stringify(facts));
      });
    }
    const file = path.join(DIST, at);
    if (file.startsWith(DIST) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
      return fs.createReadStream(file).pipe(res);
    }
    const known = routes.some(r => r === at || (r.endsWith("/*") && at.startsWith(r.slice(0, -1))));
    res.writeHead(known ? 200 : 404, { "Content-Type": "text/html" });
    fs.createReadStream(path.join(DIST, known ? "index.html" : "404.html")).pipe(res);
  });
}

export async function start() {
  process.env.TMDB_API_KEY = "stand-in";
  if (!process.env.LOUD) for (const say of ["log", "warn", "error"]) console[say] = () => {};
  const { default: app } = await import("../../server/app.js");
  const listen = (server, port) => new Promise(done => server.listen(port, "127.0.0.1", () => done(server)));
  const open = await Promise.all([listen(http.createServer(app), API_PORT), listen(serveSite(), 4173)]);
  return () => open.forEach(s => { s.closeAllConnections(); s.close(); });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.env.LOUD = "1";
  await start();
  console.log(`Site: ${SITE}  API: http://127.0.0.1:${API_PORT}`);
}
