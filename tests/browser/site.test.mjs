// File: tests/browser/site.test.mjs
// Purpose: What a visitor does, in a real browser, on every pull request.
// Run:     VITE_BACKEND_URL=http://127.0.0.1:4998 npm run build
//          npm install --prefix tests/browser
//          node --test tests/browser/site.test.mjs
// Notes:   Needs Google Chrome. Call node directly: through "npm test" it would
//          be the old Node 16 that the `node` package brings along.
import test, { after, afterEach, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { SITE, start } from "./stand-in.mjs";

const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const COMPUTER = { viewport: { width: 1366, height: 800 } };

let stop;
let browser;
let context;
let page;
let crashes;

before(async () => {
  stop = await start();
  browser = await chromium.launch({ channel: "chrome" });
});
after(async () => {
  await browser?.close();
  stop?.();
});

// A new visitor every time: nothing saved, nothing cached.
async function visit(device) {
  await context?.close();
  context = await browser.newContext(device);
  // Nothing outside this computer: pictures are a dot, everything else fails.
  await context.route(url => url.hostname !== "127.0.0.1", route =>
    route.request().resourceType() === "image" ? route.fulfill({ contentType: "image/png", body: PIXEL }) : route.abort()
  );
  page = await context.newPage();
  page.setDefaultTimeout(15000);
  crashes = [];
  page.on("pageerror", err => crashes.push(String(err)));
}
beforeEach(() => visit(COMPUTER));
afterEach(() => assert.deepEqual(crashes, [], "the page threw an error"));

const open = async path => {
  await page.goto(SITE + path);
  await page.waitForSelector("main.page:not([aria-busy])");
};
const at = () => new URL(page.url()).pathname;
const text = selector => page.locator(selector).innerText();
const names = selector => page.locator(`${selector} .tile__title`).allInnerTexts();

const PAGES = ["/", "/marvel", "/games", "/theaters", "/tv", "/my-list", "/hot-takes", "/about", "/privacy", "/login", "/signup", "/movie/1", "/show/1", "/comments/1"];

test("every page opens, has one title, and fits a phone", async () => {
  await visit(PHONE);
  for (const path of PAGES) {
    await open(path);
    await page.waitForSelector("h1", { timeout: 15000 });
    assert.equal(await page.locator("h1:visible").count(), 1, `${path} has one main title`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(wide <= 0, `${path} runs ${wide}px off the side`);
  }
});

test("an unknown address says so, with a real 404", async () => {
  const res = await page.goto(`${SITE}/nope`);
  assert.equal(res.status(), 404);
  await page.getByText("This page isn't playing").waitFor();
});

test("a movie opens over the page, Back closes it, and its link works alone", async () => {
  await open("/");
  await page.locator("#moviesResults .tile__open").first().click();
  await page.waitForSelector("#infoModal .info-title");
  const link = at();
  assert.match(link, /^\/movie\/\d+$/);
  await page.goBack();
  await page.waitForSelector("#infoModal", { state: "hidden" });
  assert.equal(at(), "/");
  await open(link);
  await page.waitForSelector("#detailPage h1.info-title");
});

test("search finds shows and movies, and opens the right one", async () => {
  await open("/");
  await page.fill("#navSearch", "one");
  await page.waitForSelector(".search-item");
  assert.deepEqual(await page.locator(".search-item-title").allInnerTexts(), ["Show 1", "Movie 1"]);
  assert.match(await text(".search-item >> nth=0"), /TV show 2023/);
  await page.locator(".search-item").first().click();
  await page.waitForSelector("#infoModal .info-title");
  assert.equal(at(), "/show/1");
  assert.equal(await text("#infoModal .info-title"), "Show 1");
});

test("My List keeps a movie and a show that share a number", async () => {
  await open("/show/1");
  await page.getByRole("button", { name: "Add to My List" }).click();
  await page.getByRole("button", { name: "In My List" }).waitFor();
  await open("/movie/1");
  await page.getByRole("button", { name: "Add to My List" }).click();
  await open("/my-list");
  assert.deepEqual(await names("#myListBody"), ["Movie 1", "Show 1"]);
  await page.getByRole("button", { name: "TV shows" }).click();
  assert.deepEqual(await names("#myListBody"), ["Show 1"]);
  await page.getByRole("button", { name: "Pick one for me" }).click();
  await page.waitForSelector("#infoModal .info-title");
  assert.equal(await text("#infoModal .info-title"), "Show 1");
  await page.keyboard.press("Escape");
  await page.locator("#myListBody .card-bookmark").first().click();
  await page.waitForFunction(() => document.querySelectorAll("#myListBody .tile").length === 1);
  assert.deepEqual(await names("#myListBody"), ["Movie 1"]);
});

test("only my services: My List", async () => {
  await context.addInitScript(() => {
    if (localStorage.getItem("cm_watchlist_v1")) return;
    localStorage.setItem("cm_watchlist_v1", JSON.stringify([{ id: 1, title: "Movie 1" }, { id: 2, title: "Movie 2" }, { id: 3, type: "show", title: "Show 3" }]));
  });
  await open("/my-list");
  await page.getByRole("switch", { name: "Only my services" }).click();
  await page.getByText("Pick at least one service").waitFor();
  await page.getByText("Which services do you have?").waitFor();
  await page.getByRole("button", { name: "Netflix" }).click();
  await page.waitForSelector("#myListBody .tile");
  assert.deepEqual(await names("#myListBody"), ["Movie 1", "Show 3"]);
  await page.getByRole("button", { name: "Netflix" }).click();
  await page.getByRole("button", { name: "Hulu" }).click();
  await page.waitForFunction(() => document.querySelectorAll("#myListBody .tile").length === 1);
  assert.deepEqual(await names("#myListBody"), ["Movie 2"]);
  // Coming back, the choice is kept and folded to one line.
  await open("/my-list");
  await page.getByRole("switch", { name: "Only my services" }).click();
  assert.equal(await page.locator(".services").getAttribute("open"), null);
  assert.match(await text(".services summary"), /^Hulu/);
});

test("only my services: Home and TV remember the same choice", async () => {
  await open("/");
  await page.waitForSelector("#moviesFilters");
  await page.getByRole("switch", { name: "Only my services" }).click();
  await page.locator("#moviesServices").getByRole("button", { name: "Hulu" }).click();
  await page.waitForFunction(() => {
    const ids = [...document.querySelectorAll("#moviesResults .tile")].map(t => Number(t.dataset.movieId));
    return ids.length > 0 && ids.every(id => id % 2 === 0);
  });
  await open("/tv");
  await page.locator('[data-tv-provider="mine"]').click();
  await page.waitForSelector("#tvShows .tile__open");
  assert.equal(await page.locator('#tvShows [data-my-service="hulu"]').getAttribute("aria-pressed"), "true");
  assert.match((await names("#tvShows"))[0], /^Show 15\d\d$/, "Hulu's own list");
});

test("with the database off, nothing leads to a log-in that can't work", async () => {
  await open("/signup");
  await page.getByText("Accounts are off right now").waitFor();
  assert.equal(await page.locator("form").count(), 0);
  assert.equal(await page.getByRole("link", { name: "Log in" }).isVisible(), false);
});

test("when the server is down, pages say so instead of looking empty", async () => {
  await context.route("http://127.0.0.1:4998/**", route => route.abort());
  await open("/tv");
  await page.getByText("The show list didn't load").waitFor();
  await open("/");
  await page.getByText("The movies didn't load").first().waitFor();
  await page.fill("#navSearch", "one");
  await page.getByText("Search isn't answering right now").waitFor();
});

test("the menu works by keyboard on a phone", async () => {
  await visit(PHONE);
  await open("/");
  const menu = page.getByRole("button", { name: "Menu" });
  await menu.focus();
  await page.keyboard.press("Enter");
  assert.equal(await menu.getAttribute("aria-expanded"), "true");
  await page.getByRole("link", { name: "My List" }).first().click();
  await page.waitForFunction(() => location.pathname === "/my-list");
});
