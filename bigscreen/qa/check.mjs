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
const ROW = { catchup: 0, ps5: 1, recent: 4, trending: 5, tv: 6, marvel: 7, marvelNews: 8, doomsdayNews: 9, topRated: 11 };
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
      castOverflowRem: (() => { const c = d.querySelector(".bs-cast"); return c ? Math.max(0, (c.scrollHeight - c.clientHeight) / rem) : 0; })(),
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
      ok(g.buttonsInside && !g.creditOverlapsButtons && g.creditInside && g.castOverflowRem <= 0.1,
        `detail ${w}x${h}@${dpr}: ${label} fits`,
        `"${g.title}" lowest button ${(g.lowestButton / g.rem).toFixed(1)}rem of ${(g.vh / g.rem).toFixed(1)}rem${g.creditOverlapsButtons ? ", credit overlaps buttons" : ""}${g.castOverflowRem > 0.1 ? `, cast row clipped by ${g.castOverflowRem.toFixed(1)}rem` : ""}`);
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

// ---------------------------------------------------------------------------
// F5 — readable text. Every visible text element must be >= MIN_REM and reach
// 4.5:1 contrast against what is actually painted behind it. Contrast is
// measured from a screenshot taken with all text hidden, using the brightest
// background pixels under each element (the worst case for light text).
// ---------------------------------------------------------------------------
const MIN_REM = 1.4;
async function textAudit(page) {
  const items = await page.evaluate(() => {
    const dpr = devicePixelRatio || 1;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const out = [];
    const walker = document.createTreeWalker(document.querySelector(".bs"), NodeFilter.SHOW_TEXT);
    const seen = new Set();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.nodeValue.trim()) continue;
      const el = n.parentElement;
      if (seen.has(el) || el.closest("script,style") || el.tagName === "I") continue;
      seen.add(el);
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      let alpha = 1;
      for (let p = el; p && p !== document.body; p = p.parentElement) alpha *= parseFloat(getComputedStyle(p).opacity);
      if (alpha < 0.1) continue;
      const r = el.getBoundingClientRect();
      // Skip text hidden behind an overlay layer (a detail screen covers the rows).
      const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
      if (!top || !(el.contains(top) || top.contains(el))) continue;
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue;
      const m = /rgba?\(([^)]+)\)/.exec(cs.color).slice(1)[0].split(",").map(Number);
      out.push({
        text: n.nodeValue.trim().slice(0, 40),
        cls: (el.className && String(el.className).split(" ")[0]) || el.tagName,
        rem: parseFloat(cs.fontSize) / rem,
        color: [m[0], m[1], m[2], (m[3] ?? 1) * alpha],
        box: [r.left * dpr, r.top * dpr, r.width * dpr, r.height * dpr]
      });
    }
    return out;
  });
  await page.addStyleTag({ content: ".bs *{color:transparent !important;text-shadow:none !important;-webkit-text-fill-color:transparent !important}" });
  const png = (await page.screenshot()).toString("base64");
  await page.evaluate(() => document.head.lastElementChild.remove());
  return page.evaluate(
    async ({ items, png }) => {
      const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + png)).blob());
      const cv = new OffscreenCanvas(bmp.width, bmp.height);
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0);
      const lin = c => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      return items.map(it => {
        const [bx, by, bw, bh] = it.box;
        // Sample the inner part of the box: rounded corners and borders are not text background.
        const [x, y, w, h] = [bx + bw * 0.12, by + bh * 0.12, bw * 0.76, bh * 0.76].map(Math.round);
        const cw = Math.max(1, Math.min(w, bmp.width - x)), ch = Math.max(1, Math.min(h, bmp.height - y));
        const d = ctx.getImageData(Math.max(0, x), Math.max(0, y), cw, ch).data;
        const cs = [];
        for (let i = 0; i < d.length; i += 4 * 7) {
          const a = it.color[3];
          const fg = [0, 1, 2].map(k => it.color[k] * a + d[i + k] * (1 - a));
          const lf = L(...fg), lb = L(d[i], d[i + 1], d[i + 2]);
          const c = (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05);
          cs.push(c);
        }
        // 10th percentile: ignores the few pixels at rounded corners or a stray bright spot.
        cs.sort((a, b) => a - b);
        const worst = cs[Math.floor(cs.length * 0.1)];
        return { text: it.text, cls: it.cls, rem: +it.rem.toFixed(2), contrast: +worst.toFixed(2) };
      });
    },
    { items, png }
  );
}
if (run("text")) {
  for (const [w, h, dpr] of [VIEWPORTS[0], VIEWPORTS[1]]) {
    const label = `${w}x${h}@${dpr}`;
    const page = await newPage(w, h, dpr);
    await page.goto(BASE + "/big-screen", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(9000);
    const audit = async (name, setup) => {
      if (setup) await setup();
      const rows = await textAudit(page);
      const small = rows.filter(r => r.rem < MIN_REM - 0.001);
      const weak = rows.filter(r => r.contrast < 4.5);
      ok(small.length === 0 && weak.length === 0, `text ${label}: ${name} (${rows.length} text runs)`,
        [...small.map(r => `${r.cls} "${r.text}" ${r.rem}rem`), ...weak.map(r => `${r.cls} "${r.text}" ${r.contrast}:1`)].slice(0, 6).join("; ") ||
          `min ${Math.min(...rows.map(r => r.rem))}rem, min contrast ${Math.min(...rows.map(r => r.contrast))}:1`);
    };
    await audit("hero + countdown", null);
    const bar = await page.evaluate(() => {
      const chips = [...document.querySelectorAll(".bs-chip")].map(e => e.getBoundingClientRect());
      const clock = document.querySelector(".bs-clock").getBoundingClientRect();
      const brand = document.querySelector(".bs-brand").getBoundingClientRect();
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      return { gapToClock: (clock.left - Math.max(...chips.map(r => r.right))) / rem, gapFromBrand: (Math.min(...chips.map(r => r.left)) - brand.right) / rem };
    });
    ok(bar.gapToClock >= 1 && bar.gapFromBrand >= 1, `text ${label}: top bar chips clear the brand and the clock`, `${bar.gapFromBrand.toFixed(1)}rem / ${bar.gapToClock.toFixed(1)}rem`);
    await audit("rows view", async () => { await key(page, "ArrowDown", 2, 500); await page.waitForTimeout(800); });
    await key(page, "ArrowUp", 2, 400);
    await audit("movie detail", async () => { await openDetailAt(page, ROW.trending, 0); });
    await key(page, "Escape", 1, 700);
    await audit("game detail (library record)", async () => { await openDetailAt(page, ROW.recent, 0); });
    await key(page, "Escape", 1, 700);
    await audit("news row cards", async () => { await key(page, "ArrowDown", 9, 300); await page.waitForTimeout(800); });
    await page.close();
  }
}

// ---------------------------------------------------------------------------
// F6 — cold backend and hung feeds. The API (port 3000) is held open without
// answering, which is what a sleeping Render instance looks like to the page.
//   a) never an empty hero: content within 5 s even with nothing cached
//   b) a cached featured premiere paints immediately on the next visit
//   c) rows leave their skeletons for a retry state within ~12 s
//   d) a feed that answers late (after that) still fills the row in
// ---------------------------------------------------------------------------
const API_ROWS = [0, 5, 6, 7, 8, 9, 10, 11, 12]; // catchup trending tv marvel marvelNews doomsdayNews upcoming topRated gamingNews
const rowState = (page, rows) =>
  page.evaluate(
    rows =>
      rows.map(r => {
        const el = document.querySelector(`.bs-row[data-row="${r}"]`);
        return {
          row: r,
          skeletons: el ? el.querySelectorAll(".bs-card--skeleton").length : -1,
          cards: el ? el.querySelectorAll(".bs-card:not(.bs-card--skeleton)").length : -1,
          message: el?.querySelector(".bs-row-empty")?.textContent || ""
        };
      }),
    rows
  );
const heroTitle = page => page.evaluate(() => document.querySelector(".bs-title")?.textContent.trim() || "");
if (run("feeds")) {
  const ctxOpts = { viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 };
  // Requests wait until `wakeAfterMs` has passed since the route was set up
  // (a sleeping Render instance), then go straight through.
  const hold = async (context, wakeAfterMs) => {
    const wakeAt = Date.now() + wakeAfterMs;
    await context.route("http://localhost:3000/**", route =>
      wakeAfterMs === Infinity ? undefined : setTimeout(() => route.continue().catch(() => {}), Math.max(0, wakeAt - Date.now()))
    );
  };

  // a) cold backend, nothing cached
  let ctx = await browser.newContext(ctxOpts);
  await hold(ctx, Infinity);
  let page = await ctx.newPage();
  page.on("pageerror", e => errors.push(`pageerror (feeds a): ${e.message}`));
  await page.goto(BASE + "/big-screen", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(5000);
  const t5 = await heroTitle(page);
  ok(t5.length > 0, "feeds: hero is never empty on a cold backend (5 s, nothing cached)", `"${t5}"`);
  await page.waitForTimeout(9000); // 14 s in
  const st = await rowState(page, API_ROWS);
  const stuck = st.filter(r => r.skeletons > 0);
  ok(stuck.length === 0, "feeds: no permanent skeletons — hung rows reach a retry state by 14 s", stuck.length ? `still skeletons: rows ${stuck.map(r => r.row).join(",")}` : `${st.length} rows: "${st[1].message}"`);
  ok(st.every(r => /trying again|Couldn.t reach/.test(r.message)), "feeds: each hung row says what is happening");
  await ctx.close();

  // b) cached premiere on the next cold visit (same browser profile = same localStorage)
  ctx = await browser.newContext(ctxOpts);
  page = await ctx.newPage();
  page.on("pageerror", e => errors.push(`pageerror (feeds b): ${e.message}`));
  await page.goto(BASE + "/big-screen", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(9000);
  const fresh = await heroTitle(page);
  await page.close();
  await ctx.route("http://localhost:3000/**", () => {}); // from now on the backend is "asleep"
  page = await ctx.newPage();
  page.on("pageerror", e => errors.push(`pageerror (feeds b2): ${e.message}`));
  await page.goto(BASE + "/big-screen", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  const cached = await heroTitle(page);
  ok(fresh.length > 0 && cached === fresh, "feeds: cached featured premiere paints immediately while the backend is asleep", `fresh "${fresh}" / cold "${cached}"`);
  await ctx.close();

  // c/d) backend wakes up 16 s after the page opens: skeletons flip to a retry state, then the data lands
  ctx = await browser.newContext(ctxOpts);
  page = await ctx.newPage();
  await hold(ctx, 16000);
  page.on("pageerror", e => errors.push(`pageerror (feeds d): ${e.message}`));
  await page.goto(BASE + "/big-screen", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(14000);
  const mid = await rowState(page, API_ROWS);
  ok(mid.every(r => r.skeletons === 0), "feeds: while the backend is slow (14 s) rows show a retry state, not skeletons");
  await page.waitForTimeout(22000);
  const late = await rowState(page, API_ROWS);
  const empty = late.filter(r => r.cards === 0);
  ok(empty.length <= 1, "feeds: rows fill in once a slow backend finally answers", empty.length ? `still empty: rows ${empty.map(r => r.row).join(",")}` : `${late.filter(r => r.cards > 0).length}/${late.length} rows populated`);
  await ctx.close();
}

console.log(errors.length ? "\nPAGE ERRORS:\n" + errors.join("\n") : "\nno page errors");
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
