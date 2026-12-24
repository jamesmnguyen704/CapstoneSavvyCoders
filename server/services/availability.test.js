// Run: node --test server/services/availability.test.js (no database needed)
import test from "node:test";
import assert from "node:assert/strict";
import { availabilityOf } from "./availability.js";

const netflix = { provider_id: 8, provider_name: "Netflix", logo_path: "/n.jpg" };
const ads = { provider_id: 1796, provider_name: "Netflix Standard with Ads", logo_path: "/a.jpg" };

test("a film in theaters and on a service says both", () => {
  const a = availabilityOf(true, [ads, netflix]);
  assert.equal(a.label, "In theaters and on Netflix");
  assert.equal(a.provider, "Netflix");
  assert.equal(a.logo, "https://image.tmdb.org/t/p/w45/n.jpg");
});

test("one or the other keeps its own label", () => {
  assert.deepEqual(availabilityOf(true, []), { type: "theaters", label: "Playing in theaters" });
  assert.equal(availabilityOf(false, [netflix]).label, "Now streaming on Netflix");
});

test("neither gives no label, and a missing list is fine", () => {
  assert.equal(availabilityOf(false, []), null);
  assert.equal(availabilityOf(false, undefined), null);
});

test("a service people have is named before a cable channel's app", () => {
  const tnt = { provider_id: 363, provider_name: "TNT", logo_path: "/t.jpg" };
  const max = { provider_id: 1899, provider_name: "HBO Max", logo_path: "/h.jpg" };
  assert.equal(availabilityOf(false, [tnt, max]).provider, "HBO Max");
  assert.equal(availabilityOf(false, [tnt]).provider, "TNT");
  assert.deepEqual(availabilityOf(false, [tnt, max]).services.map(s => s.id), [1899, 363]);
});
