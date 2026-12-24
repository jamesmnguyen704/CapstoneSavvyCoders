// Run: node --test views/*.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { ROAD_TITLES, paceLine, roadAhead, roadProgress, roadTitles, titleNote } from "./_roadData.js";
import { ROAD_TO_DOOMSDAY } from "./_marvelData.js";
import { phaseIDs } from "../shared/mcuPhases.js";

const NOW = new Date(2026, 11, 23, 20, 0);
const SECRET_WARS = 1003598;

test("every MCU film on the site is on the list, in the same phase", () => {
  for (const [phase, ids] of Object.entries(phaseIDs)) {
    for (const id of ids.filter(i => i !== SECRET_WARS)) {
      const t = ROAD_TITLES.find(x => x.tmdb === id);
      assert.ok(t, `missing film ${id}`);
      assert.equal(`Phase ${t.phase}`, phase, t.title);
    }
  }
  const known = new Set(Object.values(phaseIDs).flat());
  const extra = ROAD_TITLES.filter(t => t.kind === "film" && t.phase !== null && !known.has(t.tmdb));
  assert.deepEqual(extra.map(t => t.title), []);
});

test("the Short road is Disney's list plus the two films since", () => {
  const short = roadTitles("short", NOW).map(t => t.title);
  const disney = ROAD_TO_DOOMSDAY.titles.flatMap(t =>
    t === "Loki (Seasons 1–2)" ? ["Loki, season 1", "Loki, season 2"] : [t]
  );
  assert.deepEqual([...short].sort(), [...disney, "Spider-Man: Brand New Day", "Avengers: Doomsday"].sort());
});

test("keys are unique and titles are in release order", () => {
  const keys = ROAD_TITLES.map(t => t.key);
  assert.equal(new Set(keys).size, keys.length);
  const dates = ROAD_TITLES.filter(t => t.date).map(t => t.date);
  assert.deepEqual(dates, [...dates].sort());
});

test("only released titles count", () => {
  assert.equal(roadTitles("short", NOW).length, 18);
  assert.equal(roadTitles("all", NOW).length, 63);
  assert.deepEqual(roadAhead("all", NOW).map(t => t.key), ["born-again-3"]);
  const dayBefore = new Date(2026, 11, 17, 12);
  assert.ok(!roadTitles("short", dayBefore).some(t => t.key === "doomsday"));
});

test("progress counts only what's on the chosen route and finds the first gap", () => {
  const p = roadProgress("short", ["x-men", "x2", "avengers", "iron-man", "not-a-title"], NOW);
  assert.equal(p.done, 3);
  assert.equal(p.left, 15);
  assert.equal(p.next.key, "first-avenger");
  assert.equal(roadProgress("short", undefined, NOW).done, 0);
  const all = roadTitles("all", NOW).map(t => t.key);
  assert.equal(roadProgress("all", all, NOW).next, null);
});

test("pace never promises more than the days allow", () => {
  assert.equal(paceLine(18, 358), "One every 19 days gets you there.");
  assert.equal(paceLine(63, 358), "One every 5 days gets you there.");
  assert.equal(paceLine(10, 15), "One a day gets you there.");
  assert.equal(paceLine(63, 20), "4 a day gets you there.");
  assert.equal(paceLine(0, 100), "You're all caught up.");
  assert.equal(paceLine(5, 0), "");
  for (let left = 1; left <= 63; left++) {
    for (let days = 1; days <= 400; days += 7) {
      const line = paceLine(left, days);
      const every = /every (\d+) days/.exec(line);
      const perDay = /^(\d+) a day/.exec(line);
      const needed = every ? left * +every[1] : perDay ? Math.ceil(left / +perDay[1]) : left;
      assert.ok(needed <= days, `${left} left, ${days} days: "${line}"`);
    }
  }
});

test("notes read naturally", () => {
  const note = key => titleNote(ROAD_TITLES.find(t => t.key === key));
  assert.equal(note("loki-1"), "2021, 6 episodes");
  assert.equal(note("infinity-war"), "2018");
  assert.equal(note("werewolf-by-night"), "2022 special");
  assert.equal(note("born-again-3"), "Expected March 2027");
});
