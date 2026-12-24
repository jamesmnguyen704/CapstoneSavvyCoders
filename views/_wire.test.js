// Run: node --test views/_wire.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { arrange } from "./_wire.js";

const story = (spoiler, pic, topics = []) => ({ spoiler, pic, topics });
const feed = [story(true, true), story(false, false), story(false, true, ["marvel"]), story(false, true), story(true, false, ["marvel"])];

test("the lead is the first safe story with a picture", () => {
  const plan = arrange(feed, { limit: 9 });
  assert.equal(plan.lead, 2);
  assert.deepEqual([...plan.shown].sort(), [1, 2, 3]);
  assert.equal(plan.covered, 2);
  assert.equal(plan.more, 0);
});

test("the limit counts the lead and reports the rest", () => {
  const plan = arrange(feed, { limit: 2 });
  assert.deepEqual([...plan.shown], [2, 1]);
  assert.equal(plan.more, 1);
  assert.equal(arrange(feed, { limit: 2, expanded: true }).more, 0);
});

test("with the shield off everything shows", () => {
  const plan = arrange(feed, { limit: 9, hide: false });
  assert.equal(plan.shown.size, 5);
  assert.equal(plan.covered, 0);
  assert.equal(plan.lead, 0);
});

test("a topic counts only its own stories", () => {
  const plan = arrange(feed, { limit: 9, topic: "marvel" });
  assert.deepEqual([...plan.shown], [2]);
  assert.equal(plan.covered, 1);
});

test("a feed that is all spoilers shows nothing, and doesn't crash", () => {
  const plan = arrange([story(true, true)], { limit: 9 });
  assert.equal(plan.shown.size, 0);
  assert.equal(plan.covered, 1);
});
