// Run: node --test services/watchlist.test.js
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

const kept = new Map();
globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
globalThis.window = new EventTarget();
const { addToWatchlist, inWatchlist, listWatchlist, removeFromWatchlist, toggleWatchlist } = await import("./watchlist.js");

beforeEach(() => kept.clear());

test("a movie and a show with the same number are two different titles", () => {
  addToWatchlist({ id: 1396, title: "Mirror", release_date: "1975-03-07" });
  addToWatchlist({ id: 1396, name: "Breaking Bad", type: "show", first_air_date: "2008-01-20" });
  assert.equal(listWatchlist().length, 2);
  assert.ok(inWatchlist(1396) && inWatchlist(1396, "show"));
  removeFromWatchlist(1396, "show");
  assert.deepEqual(listWatchlist().map(i => i.title), ["Mirror"]);
  assert.equal(inWatchlist(1396, "show"), false);
});

test("a show keeps its name and first year", () => {
  addToWatchlist({ id: 1, name: "Silo", type: "show", first_air_date: "2023-05-04" });
  const [saved] = listWatchlist();
  assert.deepEqual([saved.title, saved.year, saved.type], ["Silo", 2023, "show"]);
});

test("lists saved before shows existed are all movies and still work", () => {
  kept.set("cm_watchlist_v1", JSON.stringify([{ id: 550, title: "Fight Club", year: 1999 }]));
  assert.ok(inWatchlist(550));
  assert.equal(inWatchlist(550, "show"), false);
  assert.equal(toggleWatchlist({ id: 550, title: "Fight Club" }), "removed");
  assert.equal(listWatchlist().length, 0);
});
