// Run: node --test server/services/nielsenTop10.test.js (no database needed)
import test from "node:test";
import assert from "node:assert/strict";
import { rankByMinutes } from "./nielsenTop10.js";

test("a service's titles are ranked once, by minutes watched", () => {
  const list = rankByMinutes([
    { title: "A", rank: 1, minutes: 900 },
    { title: "B", rank: 2, minutes: 400 },
    { title: "C", rank: 2, minutes: 700 },
    { title: "D", rank: 1, minutes: null }
  ]);
  assert.deepEqual(list.map(e => [e.rank, e.title]), [[1, "A"], [2, "C"], [3, "B"], [4, "D"]]);
});
