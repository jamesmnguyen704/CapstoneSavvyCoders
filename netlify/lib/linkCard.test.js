// Run: node --test netlify/lib/linkCard.test.js
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { cardFor, weekCard, withCard } from "./linkCard.js";

const written = fs.readFileSync(new URL("../../index.html", import.meta.url), "utf8").replace(/\s*\n\s*/g, " ");
// What the build makes of it: no quotes where HTML doesn't need them.
const built = written.replace(/ \/>/g, ">").replace(/="([^"\s=<>]+)"/g, "=$1");
const page = built;
const of = (html, name) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1];

test("a movie's link carries its own title, words and picture", () => {
  const html = withCard(page, cardFor({ title: "Dune: Part Two", release_date: "2024-02-27", overview: "Paul unites with the Fremen.", backdrop_path: "/d.jpg" }, "/movie/693134"));
  assert.equal(of(html, "og:title"), "Dune: Part Two (2024) | Cinemetrics");
  assert.equal(of(html, "og:description"), "Paul unites with the Fremen.");
  assert.equal(of(html, "og:image"), "https://image.tmdb.org/t/p/w1280/d.jpg");
  assert.equal(of(html, "twitter:image"), of(html, "og:image"));
  assert.equal(of(html, "og:url"), "https://capstonesavvycoders.netlify.app/movie/693134");
  assert.match(html, /<title>Dune: Part Two \(2024\) \| Cinemetrics<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/capstonesavvycoders\.netlify\.app\/movie\/693134"/);
});

test("it works on the page as written and as built", () => {
  const card = cardFor({ title: "X", overview: "Words.", poster_path: "/x.jpg" }, "/movie/1");
  for (const html of [written, built]) {
    const done = withCard(html, card);
    for (const name of ["description", "og:title", "og:description", "og:url", "og:image", "twitter:title", "twitter:description", "twitter:image"]) {
      assert.ok(!/games|social-card/.test(of(done, name)), name);
    }
    assert.match(done, /<meta (name|property)="?twitter:card"? content="?summary_large_image/);
  }
});

test("nothing typed on TMDB can break out of the tag", () => {
  const html = withCard(page, cardFor({ name: `"><script>alert(1)</script> $& $1`, overview: "" }, "/show/1"));
  assert.ok(!html.includes("<script>alert"));
  assert.equal(of(html, "og:title"), "&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; $&amp; $1 | Cinemetrics");
});

test("long descriptions end on a whole word", () => {
  const { description } = cardFor({ title: "X", overview: "word ".repeat(100) }, "/movie/1");
  assert.ok(description.length <= 200 && description.endsWith("word…"));
});

test("without a picture the site's own stays, and without a title there's no card", () => {
  assert.match(withCard(page, cardFor({ title: "X" }, "/movie/1")), /og:image content=\S+social-card\.jpg>/);
  assert.equal(cardFor({ message: "Could not load" }, "/movie/1"), null);
});

test("This Week's link names the films that are out", () => {
  const saved = { releases: [{ id: 1, title: "A", date: "2026-12-25", poster_path: "/p.jpg", backdrop_path: "/a.jpg" }, { id: 2, title: "Later", date: "2027-02-01", poster_path: "/l.jpg" }] };
  const html = withCard(page, weekCard(saved, new Date(2026, 11, 24)));
  assert.equal(of(html, "og:title"), "This week in movies, Dec 21 to 27 | Cinemetrics");
  assert.match(of(html, "og:description"), /^Out this week: A\. /);
  assert.equal(of(html, "og:image"), "https://image.tmdb.org/t/p/w1280/a.jpg");
  assert.equal(weekCard({ releases: [] }), null);
});
