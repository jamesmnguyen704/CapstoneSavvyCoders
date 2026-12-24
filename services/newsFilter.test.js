// Run: node --test services/newsFilter.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { aboutTheScreen } from "./newsFilter.js";

test("movie sites are always kept", () => {
  assert.ok(aboutTheScreen({ source: "Variety", title: "A quiet Tuesday" }));
});

test("mixed sites are kept only for movie and TV stories", () => {
  assert.ok(aboutTheScreen({ source: "BBC", title: "Hollywood stunt co-ordinator on his dream job" }));
  assert.ok(!aboutTheScreen({ source: "BBC", title: "Singer's family give hampers to hospital staff" }));
  assert.ok(!aboutTheScreen({ source: "Polygon", title: "Where to find the ski resort in Forza Horizon 6" }));
  assert.ok(!aboutTheScreen({ source: "Polygon", title: "This is why Saros matters" }));
});
