// Run: node --test services/myServices.test.js
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

const kept = new Map();
globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
globalThis.window = new EventTarget();
const { asSeenBy, mixed, myServices, onMyServices, providerIds, toggleService } = await import("./myServices.js");

beforeEach(() => kept.clear());

test("picking a service twice takes it off again", () => {
  toggleService("netflix");
  toggleService("hulu");
  assert.deepEqual(myServices(), ["netflix", "hulu"]);
  toggleService("netflix");
  assert.deepEqual(myServices(), ["hulu"]);
});

test("damaged or unknown saved values are ignored", () => {
  kept.set("cm_services_v1", '["netflix","blockbuster"]');
  assert.deepEqual(myServices(), ["netflix"]);
  kept.set("cm_services_v1", "{oops");
  assert.deepEqual(myServices(), []);
});

test("the plan with ads counts as the same service", () => {
  assert.deepEqual(providerIds(["netflix"]), [8, 1796]);
  assert.ok(onMyServices({ type: "streaming", services: [{ id: 1796 }] }, ["netflix"]));
  assert.equal(onMyServices({ type: "streaming", services: [{ id: 15 }] }, ["netflix"]), false);
});

test("a title in theaters or nowhere isn't on a service", () => {
  assert.equal(onMyServices(undefined, ["netflix"]), false);
  assert.equal(onMyServices({ type: "theaters", label: "Playing in theaters" }, ["netflix"]), false);
});

test("an older server that only sends the service's name still works", () => {
  assert.ok(onMyServices({ type: "streaming", provider: "Disney Plus" }, ["disney"]));
  assert.ok(onMyServices({ type: "streaming", provider: "Netflix" }, ["netflix"]));
  assert.equal(onMyServices({ type: "streaming", provider: "Hulu" }, ["netflix"]), false);
});

test("a poster names the visitor's own service when it's one of them", () => {
  const both = { type: "streaming", provider: "Netflix", label: "In theaters and on Netflix", logo: "n", services: [{ id: 8, name: "Netflix", logo: "n" }, { id: 15, name: "Hulu", logo: "h" }] };
  assert.deepEqual([asSeenBy(both, ["hulu"]).label, asSeenBy(both, ["hulu"]).logo], ["In theaters and on Hulu", "h"]);
  assert.equal(asSeenBy(both, ["disney"]), both);
  assert.equal(asSeenBy(undefined, ["hulu"]), undefined);
});

test("several services are dealt out in turn, each show once", () => {
  const show = id => ({ id });
  assert.deepEqual(mixed([[show(1), show(2), show(3)], [show(9), show(1)]]).map(s => s.id), [1, 9, 2, 3]);
});
