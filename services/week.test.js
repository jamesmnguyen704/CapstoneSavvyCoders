// Run: node --test services/week.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { captions, thisWeek, weekLabel } from "./week.js";

const FRIDAY = new Date(2026, 11, 25, 9);
const film = (id, title, date, more = {}) => ({ id, title, date, poster_path: `/${id}.jpg`, confirmed: true, ...more });
const saved = {
  releases: [film(2, "Later", "2027-01-15"), film(1, "Big One", "2026-12-25"), film(3, "Next Monday", "2026-12-28"), film(4, "Guess", "2026-12-26", { confirmed: false }), film(5, "Last week", "2026-12-20")],
  tops: [{ id: 7, service: "Netflix", name: "A Show" }, { id: 8, service: "Hulu", name: "B Show" }],
  trending: [film(9, "Trend", "2026-12-01")]
};

test("the week runs Monday to Sunday, and later dates wait their turn", () => {
  const w = thisWeek(saved, FRIDAY);
  assert.deepEqual([w.from, w.to], ["2026-12-21", "2026-12-27"]);
  assert.deepEqual(w.opening.map(f => f.title), ["Big One"]);
  assert.deepEqual(w.next.map(f => [f.title, f.days]), [["Next Monday", 3], ["Later", 21]]);
  assert.equal(weekLabel(w), "Dec 21 to 27");
  assert.equal(weekLabel(thisWeek(saved, new Date(2026, 11, 30))), "Dec 28 to Jan 3");
});

test("a Sunday belongs to the week that's ending", () => {
  assert.equal(thisWeek(saved, new Date(2026, 11, 27, 23)).from, "2026-12-21");
});

test("a date TMDB hasn't confirmed is never posted", () => {
  const w = thisWeek(saved, FRIDAY);
  assert.ok(![...w.opening, ...w.next].some(f => f.title === "Guess"));
});

test("every caption is a fact, has its credit and link, and fits Threads", () => {
  const w = thisWeek(saved, FRIDAY);
  const text = captions(w);
  assert.equal(text.week, "Out this week: Big One.\n\nWhich one are you seeing?\n\nDates and details: capstonesavvycoders.netlify.app/this-week\nData: TMDB");
  assert.match(text.countdown(w.next[1]), /^21 days until Later comes out, Friday, January 15, 2027\./);
  assert.match(text.countdown({ ...w.next[0], days: 1 }), /^1 day until/);
  assert.match(text.countdown({ ...w.next[0], days: 0 }), /^Next Monday is out today\./);
  assert.match(text.service, /Netflix: A Show\nHulu: B Show/);
  assert.match(text.service, /Viewing: Nielsen/);
  assert.match(text.versus(saved.releases[0], saved.trending[0]), /^You can only keep one: Later or Trend\?/);
  const long = thisWeek({ ...saved, releases: Array.from({ length: 30 }, (_, i) => film(i, `A very long film title number ${i}`, "2026-12-25")) }, FRIDAY);
  for (const t of [text.week, text.service, captions(long).week]) assert.ok(t.length <= 500, String(t.length));
});

test("a quiet week still has something true to say", () => {
  const w = thisWeek({ releases: [], tops: [], trending: [] }, FRIDAY);
  assert.equal(captions(w).week, null);
  assert.equal(captions(w).service, null);
});
