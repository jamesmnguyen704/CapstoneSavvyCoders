// Run: node --test server/routes/movies.test.js (no database, no network)
// The movie routes against a stand-in for TMDB.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import axios from "axios";
import moviesRouter from "./movies.js";
import tvRouter from "./tv.js";

const asked = [];
const NETFLIX = { results: { US: { flatrate: [
        { provider_id: 1796, provider_name: "Netflix Standard with Ads", logo_path: "/a.jpg" },
        { provider_id: 8, provider_name: "Netflix", logo_path: "/n.jpg" }
      ], link: "https://tmdb/watch" } } };

function tmdb(url, params = {}) {
  asked.push({ url, params });
  if (url.includes("/trending/")) return { results: [{ id: 1, title: "Both" }, { id: 2, title: "Theaters only" }, { id: 3, title: "Neither" }] };
  if (url.includes("/now_playing")) return { results: [{ id: 1 }, { id: 2 }] };
  if (url.includes("/search/multi")) {
    return {
      results: [
        { id: 5, media_type: "tv", name: "Silo", poster_path: "/s.jpg", first_air_date: "2023-05-04", vote_average: 8.1 },
        { id: 6, media_type: "person", name: "Someone Silo", profile_path: "/p.jpg" },
        { id: 7, media_type: "movie", title: "Silo", poster_path: "/m.jpg", release_date: "2019-05-08" },
        { id: 8, media_type: "movie", title: "No picture" }
      ]
    };
  }
  if (url.includes("/search/movie")) return { results: [{ id: 7, title: "Silo", poster_path: "/m.jpg" }] };
  if (/\/tv\/1\/watch\/providers/.test(url)) return NETFLIX;
  if (/\/movie\/1\/watch\/providers/.test(url)) return NETFLIX;
  if (url.includes("/watch/providers")) return { results: {} };
  if (url.includes("/recommendations")) return { results: [{ id: 9, title: "A good match", poster_path: "/g.jpg" }] };
  if (url.includes("/credits")) return { cast: [], crew: [] };
  if (url.includes("/discover/")) return { results: [], page: 1, total_pages: 1, total_results: 0 };
  if (/\/movie\/1\?/.test(url)) return { id: 1, title: "Both", genres: [] };
  return { results: [] };
}

let server;
let base;
let realGet;
before(async () => {
  realGet = axios.get;
  axios.get = async (url, config) => ({ data: tmdb(url, config?.params) });
  const app = express();
  app.use(express.json());
  app.use("/movies", moviesRouter);
  app.use("/tv", tvRouter);
  await new Promise(done => (server = app.listen(0, "127.0.0.1", done)));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  axios.get = realGet;
  server.close();
});

const get = async path => (await fetch(base + path)).json();

test("trending says when a film is in theaters and streaming at once", async () => {
  const { results } = await get("/movies/trending");
  assert.equal(results[0].availability.label, "In theaters and on Netflix");
  assert.equal(results[1].availability.label, "Playing in theaters");
  assert.equal(results[2].availability, undefined);
});

test("the labels for a page of cards follow the same rule", async () => {
  const res = await fetch(`${base}/movies/meta/availability`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ movieIds: [1, 2, 3] })
  });
  const labels = await res.json();
  assert.equal(labels[1].label, "In theaters and on Netflix");
  assert.equal(labels[2].type, "theaters");
  assert.equal(labels[3], undefined);
});

test("details suggest TMDB's recommendations", async () => {
  const movie = await get("/movies/1/details");
  assert.deepEqual(movie.similar.map(m => m.title), ["A good match"]);
});

test("highest rated needs hundreds of votes, other sorts a few, box office none", async () => {
  const floor = async sort => {
    asked.length = 0;
    await get(`/movies/discover?sort=${sort}`);
    return asked.find(a => a.url.includes("/discover/movie")).params["vote_count.gte"];
  };
  assert.equal(await floor("vote_average.desc"), 500);
  assert.equal(await floor("popularity.desc"), 25);
  assert.equal(await floor("revenue.desc"), undefined);
});

test("popular TV asks only for shows that stream in the US", async () => {
  asked.length = 0;
  await get("/tv");
  const { params } = asked.find(a => a.url.includes("/discover/tv"));
  assert.equal(params.watch_region, "US");
  assert.ok(params.with_watch_monetization_types.includes("flatrate"));
});

test("search can include shows, and never people", async () => {
  const both = (await get("/movies/search?q=silo&tv=1")).results;
  assert.deepEqual(both.map(r => [r.type, r.id, r.title]), [["show", 5, "Silo"], ["movie", 7, "Silo"]]);
  assert.equal(both[0].release_date, "2023-05-04");
  const movies = (await get("/movies/search?q=silo")).results;
  assert.deepEqual(movies.map(r => r.id), [7]);
});

test("movies can be limited to US subscriptions, and the answer says so", async () => {
  asked.length = 0;
  const found = await get("/movies/discover?services=8|1796");
  const { params } = asked.find(a => a.url.includes("/discover/movie"));
  assert.equal(params.with_watch_providers, "8|1796");
  assert.equal(params.watch_region, "US");
  assert.equal(params.with_watch_monetization_types, "flatrate");
  assert.equal(found.services, "8|1796");
  asked.length = 0;
  const all = await get("/movies/discover?services=8;drop");
  assert.equal(asked.find(a => a.url.includes("/discover/movie")).params.with_watch_providers, undefined);
  assert.equal(all.services, "");
});

test("movie and show labels list every service by number", async () => {
  const ask = async (path, body) =>
    (await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
  assert.deepEqual((await ask("/movies/meta/availability", { movieIds: [1] }))[1].services.map(s => s.id), [8, 1796]);
  const shows = await ask("/tv/meta/availability", { showIds: [1, 2] });
  assert.equal(shows[1].label, "Now streaming on Netflix");
  assert.deepEqual(shows[1].services.map(s => s.id), [8, 1796]);
  assert.equal(shows[2], undefined);
});
