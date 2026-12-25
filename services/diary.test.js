// Run: node --test services/diary.test.js
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

const kept = new Map();
globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
globalThis.window = new EventTarget();
const { diaryStats, entriesFor, listDiary, logWatched, removeEntry, restoreBackup, starText, toBackup, toLetterboxd, updateEntry } = await import("./diary.js");

const NOW = new Date(2026, 11, 25, 9);
const oppenheimer = { id: 872585, type: "movie", title: "Oppenheimer", year: 2023, runtime: 181 };
beforeEach(() => kept.clear());

test("a watch keeps its day, stars, heart and note, newest day first", () => {
  logWatched(oppenheimer, { rating: 4.5, liked: true, note: " Loud. ", watchedOn: "2026-12-01" }, NOW);
  logWatched({ id: 1396, type: "show", title: "Breaking Bad" }, { watchedOn: "2026-12-20" }, NOW);
  assert.deepEqual(listDiary().map(e => e.title), ["Breaking Bad", "Oppenheimer"]);
  const [e] = entriesFor(872585, "movie");
  assert.deepEqual([e.rating, e.liked, e.note, e.watchedOn, e.runtime], [4.5, true, "Loud.", "2026-12-01", 181]);
  assert.equal(entriesFor(872585, "show").length, 0);
});

test("a missing, broken or future day becomes today, and stars stay in half steps", () => {
  for (const watchedOn of [undefined, "", "yesterday", "2027-01-01"]) {
    kept.clear();
    assert.equal(logWatched(oppenheimer, { watchedOn }, NOW).watchedOn, "2026-12-25");
  }
  assert.equal(logWatched(oppenheimer, { rating: 3.3 }, NOW).rating, 3.5);
  assert.equal(logWatched(oppenheimer, { rating: 9 }, NOW).rating, 5);
  assert.equal(logWatched(oppenheimer, { rating: 0 }, NOW).rating, null);
});

test("an entry can be changed and removed", () => {
  const { entry } = logWatched(oppenheimer, { rating: 3 }, NOW);
  updateEntry(entry, { rating: 5, note: "Better the second time" }, NOW);
  assert.deepEqual([listDiary()[0].rating, listDiary()[0].note], [5, "Better the second time"]);
  removeEntry(entry);
  assert.equal(listDiary().length, 0);
});

test("the year's numbers", () => {
  logWatched(oppenheimer, { rating: 5, watchedOn: "2026-01-10" }, NOW);
  logWatched({ id: 2, type: "movie", title: "B", runtime: 119 }, { rating: 4, watchedOn: "2026-01-20" }, NOW);
  logWatched({ id: 3, type: "show", title: "C" }, { watchedOn: "2026-12-02" }, NOW);
  logWatched({ id: 4, type: "movie", title: "Old" }, { rating: 1, watchedOn: "2025-06-01" }, NOW);
  const s = diaryStats(listDiary(), 2026);
  assert.deepEqual([s.movies, s.shows, s.hours, s.average], [2, 1, 5, 4.5]);
  assert.deepEqual([s.months[0], s.months[11], s.stars[9], s.stars[7]], [2, 1, 1, 1]);
  assert.deepEqual(s.top.map(e => e.title), ["Oppenheimer", "B"]);
  assert.equal(diaryStats([], 2026).average, null);
});

test("the Letterboxd file has movies only, with quotes and second watches handled", () => {
  logWatched({ id: 5, type: "movie", title: 'Say "Hi", Now', year: 2020 }, { rating: 3.5, note: "Line one\nline two", watchedOn: "2026-02-01" }, NOW);
  logWatched({ id: 5, type: "movie", title: 'Say "Hi", Now', year: 2020 }, { watchedOn: "2026-03-01" }, NOW);
  logWatched({ id: 6, type: "show", title: "A show" }, {}, NOW);
  assert.equal(
    toLetterboxd(listDiary()),
    ['tmdbID,Title,Year,Rating,WatchedDate,Rewatch,Review', '5,"Say ""Hi"", Now",2020,3.5,2026-02-01,false,"Line one\nline two"', '5,"Say ""Hi"", Now",2020,,2026-03-01,true,'].join("\r\n") + "\r\n"
  );
});

test("a backup comes back on another device without doubling anything", () => {
  logWatched(oppenheimer, { rating: 4 }, NOW);
  kept.set("cm_watchlist_v1", JSON.stringify([{ id: 1, title: "Saved" }]));
  const file = toBackup(NOW);
  assert.deepEqual(restoreBackup(file), { diary: 0, list: 0 });
  kept.clear();
  kept.set("cm_watchlist_v1", JSON.stringify([{ id: 9, title: "Already here" }]));
  assert.deepEqual(restoreBackup(file), { diary: 1, list: 1 });
  assert.equal(listDiary()[0].title, "Oppenheimer");
  assert.equal(JSON.parse(kept.get("cm_watchlist_v1")).length, 2);
  for (const bad of ["", "{}", "not a file", '{"cinemetrics":1,"diary":[{"id":"<img>"}]}']) assert.equal(restoreBackup(bad), null);
});

test("stars in words", () => {
  assert.equal(starText(4.5), "4.5 stars");
  assert.equal(starText(1), "1 star");
  assert.equal(starText(null), "");
});
