// Big Screen regression checks (desktop browser, read-only against the app).
//
// Needs: the app served on BASE (default http://localhost:1234) with the API
// running, and playwright-core + a Chrome install. playwright-core is not a
// repo dependency — point PLAYWRIGHT_CORE at an install, e.g.
//   PLAYWRIGHT_CORE=file:///C:/path/to/node_modules/playwright-core/index.mjs
//   node bigscreen/qa/check.mjs [check ...]      (no args = all checks)
//
// Checks: unmount | detail | images | text | feeds
// Exit code 1 if any assertion fails.

const { chromium } = await import(process.env.PLAYWRIGHT_CORE || "playwright-core");
const BASE = process.env.BASE || "http://localhost:1234";
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const want = new Set(process.argv.slice(2));
const run = name => want.size === 0 || want.has(name);

let failed = 0;
const ok = (cond, label, extra = "") => {
  if (!cond) failed++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? "  — " + extra : ""}`);
};

const browser = await chromium.launch({ executablePath: CHROME });
const errors = [];
async function newPage(w, h, dpr, init) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  page.on("pageerror", e => errors.push(`pageerror @${w}x${h}: ${e.message}`));
  if (init) await page.addInitScript(init);
  return page;
}
const key = async (page, k, n = 1, wait = 350) => {
  for (let i = 0; i < n; i++) {
    await page.keyboard.press(k);
    await page.waitForTimeout(wait);
  }
};

// ---------------------------------------------------------------------------
// F1 — leaving /big-screen with an overlay open must stop its timers.
// ---------------------------------------------------------------------------
if (run("unmount")) {
  const page = await newPage(960, 540, 2, () => {
    window.__live = new Map();
    const si = window.setInterval.bind(window);
    const ci = window.clearInterval.bind(window);
    window.setInterval = (fn, ms, ...a) => {
      const id = si(fn, ms, ...a);
      window.__live.set(id, { ms, at: performance.now() });
      return id;
    };
    window.clearInterval = id => {
      window.__live.delete(id);
      return ci(id);
    };
  });
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  // Client-side (no page reload) navigation into Big Screen, with the idle
  // screensaver set to start after 3 s. The router resolves on popstate.
  await page.evaluate(() => {
    window.__sameDoc = true;
    history.pushState({}, "", "/big-screen?ambient=3");
    dispatchEvent(new PopStateEvent("popstate", { state: {} }));
  });
  await page.waitForSelector(".bs", { timeout: 15000 });
  await page.waitForSelector(".bs-ambient.is-open", { timeout: 15000 });
  const mark = await page.evaluate(() => performance.now());
  await page.waitForTimeout(500);
  const before = await page.evaluate(m => [...window.__live.values()].filter(v => v.at < m).length, mark);
  // Leave through the router while the screensaver is open (no key press).
  await page.evaluate(() => {
    history.pushState({}, "", "/games");
    dispatchEvent(new PopStateEvent("popstate", { state: {} }));
  });
  await page.waitForFunction(() => !document.querySelector(".bs"), null, { timeout: 15000 });
  ok(await page.evaluate(() => window.__sameDoc === true), "unmount: left without a page reload (so the check is meaningful)");
  await page.waitForTimeout(1500);
  const leaked = await page.evaluate(m => [...window.__live.values()].filter(v => v.at < m && (v.ms === 12000 || v.ms === 15000 || v.ms === 1000)).length, mark);
  ok(before > 0, "unmount: ambient screensaver was open with timers running", `${before} intervals live before leaving`);
  ok(leaked === 0, "unmount: no Big Screen intervals survive leaving with the screensaver open", `${leaked} leaked`);
  // Backdrop loads: nothing from TMDB's w1280/original path should still be requested after leaving.
  let late = 0;
  page.on("request", r => /image\.tmdb\.org\/t\/p\/(w1280|original)\//.test(r.url()) && late++);
  await page.waitForTimeout(13000); // longer than the 12 s slide interval
  ok(late === 0, "unmount: no backdrop image requests after leaving (12 s window)", `${late} requests`);
  await page.close();
}

// ---------------------------------------------------------------------------
// F2 — every detail screen fits the viewport: Back and the other buttons are
// fully visible and nothing overlaps the TMDB credit line.
// Row order comes from bigscreen/data.js initialRows().
// ---------------------------------------------------------------------------
const ROW = { catchup: 0, ps5: 1, recent: 4, trending: 5, tv: 6, marvel: 7, marvelNews: 8, topRated: 10 };
const VIEWPORTS = [[960, 540, 2], [1920, 1080, 1], [3840, 2160, 1]];
async function openDetailAt(page, row, col) {
  await page.evaluate(({ row, col }) => {
    document.querySelector(`.bs-card[data-row="${row}"][data-col="${col}"]`)?.click();
  }, { row, col });
  await page.waitForSelector(".bs-detail.is-open", { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(3500); // TMDB detail (cast, facts) lands
}
async function detailGeometry(page) {
  return page.evaluate(() => {
    const vh = innerHeight, vw = innerWidth, rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const d = document.querySelector(".bs-detail");
    if (!d) return null;
    const r = el => el.getBoundingClientRect();
    const btns = [...d.querySelectorAll(".bs-btn")].map(r);
    const credit = d.querySelector(".bs-credit");
    const cr = credit && r(credit);
    const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return {
      rem, vh, vw,
      title: d.querySelector(".bs-title")?.textContent,
      lowestButton: Math.max(...btns.map(b => b.bottom)),
      buttonsInside: btns.every(b => b.top >= 0 && b.bottom <= vh - 0.5 * rem && b.right <= vw),
      creditInside: !cr || (cr.bottom <= vh && cr.top >= 0),
      creditOverlapsButtons: !!cr && btns.some(b => overlaps(b, cr)),
      mainBottom: Math.max(...[...d.querySelectorAll(".bs-detail-main > *")].filter(e => !e.hidden && e.offsetHeight).map(e => r(e).bottom)),
      castClipped: (() => { const c = d.querySelector(".bs-cast"); return !!c && c.scrollHeight > c.clientHeight + 1; })(),
      factsLines: Math.round(r(d.querySelector(".bs-facts")).height / (rem * 1.4 * 1.35))
    };
  });
}
if (run("detail")) {
  for (const [w, h, dpr] of VIEWPORTS) {
    const page = await newPage(w, h, dpr);
    await page.goto(BASE + "/big-screen", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(9000);
    for (const [label, row, col] of [
      ["catch-up #1", ROW.catchup, 0], ["catch-up #3", ROW.catchup, 2], ["catch-up #12", ROW.catchup, 11],
      ["movie (trending)", ROW.trending, 0], ["tv", ROW.tv, 0], ["game", ROW.ps5, 0],
      ["game (steam stats)", ROW.recent, 0], ["news", ROW.marvelNews, 0], ["top rated", ROW.topRated, 0]
    ]) {
      await openDetailAt(page, row, col);
      const g = await detailGeometry(page);
      if (!g) { ok(false, `detail ${w}x${h}: ${label} opened`); continue; }
      ok(g.buttonsInside && !g.creditOverlapsButtons && g.creditInside && !g.castClipped,
        `detail ${w}x${h}@${dpr}: ${label} fits`,
        `"${g.title}" lowest button ${(g.lowestButton / g.rem).toFixed(1)}rem of ${(g.vh / g.rem).toFixed(1)}rem${g.creditOverlapsButtons ? ", credit overlaps buttons" : ""}${g.castClipped ? ", cast row clipped" : ""}`);
      await key(page, "Escape", 1, 700);
    }
    await page.close();
  }
}

// ---------------------------------------------------------------------------
// F3 / F4 — image sharpness. Reports how far each on-screen image is stretched
// (painted device px / natural px) and asserts the size policy.
// ---------------------------------------------------------------------------
async function imageScales(page, scope) {
  return page.evaluate(async scope => {
    const dpr = devicePixelRatio || 1;
    const natural = url =>
      new Promise(res => {
        const im = new Image();
        im.onload = () => res([im.naturalWidth, im.naturalHeight]);
        im.onerror = () => res([0, 0]);
        im.src = url;
      });
    const out = [];
    for (const [name, sel] of Object.entries(scope)) {
      const el = document.querySelector(sel);
      const m = el && /url\("?([^")]+)"?\)/.exec(getComputedStyle(el).backgroundImage || "");
      const url = m && m[1];
      if (!url) {
        out.push({ name, missing: true });
        continue;
      }
      const r = el.getBoundingClientRect();
      const [nw, nh] = await natural(url);
      const contain = /contain/.test(getComputedStyle(el).backgroundSize);
      const sx = (r.width * dpr) / nw;
      const sy = (r.height * dpr) / nh;
      out.push({
        name,
        token: (/\/t\/p\/(w\d+|original)\//.exec(url) || [])[1] || "other",
        natural: nw + "x" + nh,
        ratio: r.height / r.width,
        upscale: +(contain ? Math.min(sx, sy) : Math.max(sx, sy)).toFixed(2)
      });
    }
    return out;
  }, scope);
}
if (run("images")) {
  const EXPECT = { "960x540@2": "w1280", "1920x1080@1": "w1280", "3840x2160@1": "original" };
  for (const [w, h, dpr] of VIEWPORTS) {
    const label = `${w}x${h}@${dpr}`;
    const page = await newPage(w, h, dpr);
    await page.goto(BASE + "/big-screen", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(9000);
    const hero = (await imageScales(page, { hero: ".bs-backdrop-layer.is-on" }))[0];
    ok(!hero.missing && hero.token === EXPECT[label], `images ${label}: hero backdrop follows the size policy`,
      `${hero.token}, ${hero.natural} -> upscale ${hero.upscale}x (expected ${EXPECT[label]})`);
    await openDetailAt(page, ROW.trending, 0);
    const [poster, bd] = await imageScales(page, { poster: ".bs-detail-poster", backdrop: ".bs-detail .bs-backdrop-layer" });
    ok(!poster.missing && Math.abs(poster.ratio - 1.5) < 0.03, `images ${label}: detail poster is not stretched`,
      poster.missing ? "no poster" : `height/width ${poster.ratio.toFixed(2)} (want 1.50)`);
    ok(!poster.missing && poster.upscale <= 1.15, `images ${label}: detail poster is sharp`,
      poster.missing ? "" : `${poster.token}, ${poster.natural} -> upscale ${poster.upscale}x`);
    console.log(`INFO  images ${label}: detail backdrop ${bd.token} ${bd.natural} -> upscale ${bd.upscale}x`);
    await page.close();
  }
  // The override used for on-TV memory trials.
  const page = await newPage(960, 540, 2);
  await page.goto(BASE + "/big-screen?bd=original", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(9000);
  const o = (await imageScales(page, { hero: ".bs-backdrop-layer.is-on" }))[0];
  ok(!o.missing && o.token === "original", "images: ?bd=original override selects the original size",
    `${o.token}, ${o.natural} -> upscale ${o.upscale}x`);
  await page.close();
}

console.log(errors.length ? "\nPAGE ERRORS:\n" + errors.join("\n") : "\nno page errors");
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
