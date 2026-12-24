// Run: node --test services/calendar.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { comingUp, daysUntil, toIcs } from "./calendar.js";

const now = new Date(2026, 11, 24, 22, 30);

test("days are whole calendar days, however late it is", () => {
  assert.equal(daysUntil("2026-12-25", now), 1);
  assert.equal(daysUntil("2026-12-24", now), 0);
  assert.equal(daysUntil("not a date", now), null);
});

test("movies and games share one list: soonest first, no past dates, no repeats", () => {
  const rows = comingUp(
    [
      { id: 1, title: "B", release_date: "2027-01-08" },
      { id: 1, title: "B", release_date: "2027-01-08" },
      { id: 2, title: "Out already", release_date: "2026-12-01" },
      { id: 3, title: "A", release_date: "2026-12-30", customDate: "2027-02-01" },
      { id: 4, title: "No date" }
    ],
    [{ title: "Fable", date: "2027-01-10" }, { title: "Someday", date: null }],
    now
  );
  assert.deepEqual(rows.map(r => r.title), ["B", "Fable", "A"]);
});

test("the calendar file is an all-day event with safe text", () => {
  const ics = toIcs([{ id: 5, title: "Salt; Pepper, and\nMore", date: "2026-12-31", kind: "Movie" }], now);
  assert.match(ics, /DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101/);
  assert.match(ics, /SUMMARY:Salt\\; Pepper\\, and\\nMore \(movie release\)/);
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
});

test("a bad date makes an empty calendar, not a broken one", () => {
  assert.doesNotMatch(toIcs([{ id: 1, title: "X", date: "soon", kind: "Game" }], now), /VEVENT/);
});
