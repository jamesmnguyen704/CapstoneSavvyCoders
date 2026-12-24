// Run: node --test services/newsFilter.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { aboutTheScreen, aboutTvShows } from "./newsFilter.js";

test("movie sites are always kept", () => {
  assert.ok(aboutTheScreen({ source: "Variety", title: "A quiet Tuesday" }));
});

test("mixed sites are kept only for movie and TV stories", () => {
  assert.ok(aboutTheScreen({ source: "BBC", title: "Hollywood stunt co-ordinator on his dream job" }));
  assert.ok(!aboutTheScreen({ source: "BBC", title: "Singer's family give hampers to hospital staff" }));
  assert.ok(!aboutTheScreen({ source: "Polygon", title: "Where to find the ski resort in Forza Horizon 6" }));
  assert.ok(!aboutTheScreen({ source: "Polygon", title: "This is why Saros matters" }));
  assert.ok(!aboutTheScreen({ source: "Polygon", title: "The best PS5 games of 2026", excerpt: "From Star Wars to Saros" }));
});

test("TV news leaves out match listings", () => {
  assert.ok(!aboutTvShows({ title: "NFL Christmas schedule: how to watch" }));
  assert.ok(aboutTvShows({ title: "Fallout season 3 starts filming" }));
});
