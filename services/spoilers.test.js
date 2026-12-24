// Run: node --test services/spoilers.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { spoilerReason } from "./spoilers.js";

const opening = new Date(2026, 11, 24);

test("a headline naming a film that just came out is covered", () => {
  assert.equal(spoilerReason({ title: "Avengers: Doomsday Directors Explain That Scene" }, opening), "Avengers: Doomsday");
  assert.equal(spoilerReason({ title: "Inside the finale", excerpt: "What Doctor Doom does next" }, opening), "Avengers: Doomsday");
});

test("it stops covering the film ten weeks after release, and never starts early", () => {
  const title = "Avengers: Doomsday box office";
  assert.equal(spoilerReason({ title }, new Date(2027, 2, 15)), null);
  assert.equal(spoilerReason({ title }, new Date(2026, 10, 1)), null);
});

test("words that announce a spoiler are covered whatever the title", () => {
  assert.equal(spoilerReason({ title: "Fallout season 3 ending explained" }, opening), "a movie or show");
  assert.equal(spoilerReason({ title: "Every post-credits scene, ranked" }, opening), "a movie or show");
});

test("ordinary headlines, and broken ones, are left alone", () => {
  assert.equal(spoilerReason({ title: "Werwulf first reviews are in" }, opening), null);
  assert.equal(spoilerReason({ title: "Boardroom drama at Paramount" }, opening), null);
  assert.equal(spoilerReason({}, opening), null);
  assert.equal(spoilerReason(null, opening), null);
});
