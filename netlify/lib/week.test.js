// Run: node --test netlify/lib/week.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { createWeek, gather } from "./week.js";

const HOUR = 3600e3;
const NOW = Date.parse("2026-12-26T18:00:00Z");
const film = (id, date, more = {}) => ({ id, title: `Film ${id}`, release_date: date, poster_path: `/${id}.jpg`, ...more });
const API = {
  "/movies/upcoming-curated": { 2026: [], 2027: [film(3, "2027-01-15"), film(4, "2027-02-01", { customDate: "2027-02-01" })], popular: [film(3, "2027-01-15"), film(5, "2026-11-01")] },
  "/movies/trending": { results: [film(9, "2026-12-01")] },
  "/tv/providers?provider=8": { results: [{ id: 2, name: "Second", poster_path: "/s.jpg", measured: true, minutes: 300 }, { id: 1, name: "Top show", poster_path: "/t.jpg", measured: true, minutes: 900 }] },
  "/tv/providers?provider=15": { results: [{ id: 3, name: "Only a guess", poster_path: "/g.jpg", measured: false }] }
};
const from = api => async path => {
  if (!(path in api)) throw new Error(`no answer: ${path}`);
  return api[path];
};
const shelf = (saved = null) => ({ saved, async get() { return this.saved; }, async set(v) { this.saved = v; } });

test("it keeps the parts that answered, each film once, and only shows that were counted", async () => {
  const week = await gather(from(API), null, NOW);
  assert.deepEqual(week.releases.map(r => [r.id, r.date, r.confirmed]), [[3, "2027-01-15", true], [4, "2027-02-01", false]]);
  assert.deepEqual(week.tops.map(t => [t.service, t.name]), [["Netflix", "Top show"]]);
});

test("a film that opened yesterday stays for a week, though the server has dropped it", async () => {
  const before = { releases: [{ id: 1, title: "Opened Friday", date: "2026-12-25" }, { id: 2, title: "Long gone", date: "2026-12-10" }] };
  const week = await gather(from(API), before, NOW);
  assert.deepEqual(week.releases.map(r => r.id), [1, 3, 4]);
});

test("without the release list there's nothing worth saving", async () => {
  await assert.rejects(gather(from({}), null, NOW));
});

test("a saved copy answers at once, and an old one is renewed behind the visitor", async () => {
  const store = shelf({ savedAt: NOW - HOUR, releases: [] });
  let asked = 0;
  const fetchJson = async p => (asked++, from(API)(p));
  const week = createWeek({ store, fetchJson, now: () => NOW });
  assert.equal((await week(() => assert.fail("still fresh"))).savedAt, NOW - HOUR);
  assert.equal(asked, 0);
  store.saved.savedAt = NOW - 5 * HOUR;
  const later = [];
  assert.equal((await week(p => later.push(p))).savedAt, NOW - 5 * HOUR);
  await Promise.all(later);
  assert.equal(store.saved.savedAt, NOW);
  assert.equal(store.saved.releases.length, 2);
});

test("a sleeping server never replaces a good copy, and an empty shelf says so", async () => {
  const old = { savedAt: NOW - 50 * HOUR, releases: [film(3)] };
  const store = shelf(old);
  const later = [];
  await createWeek({ store, fetchJson: from({}), now: () => NOW })(p => later.push(p));
  await Promise.all(later);
  assert.equal(store.saved, old);
  assert.equal(await createWeek({ store: shelf(), fetchJson: from({}), now: () => NOW })(() => {}), null);
});
