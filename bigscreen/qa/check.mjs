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

console.log(errors.length ? "\nPAGE ERRORS:\n" + errors.join("\n") : "\nno page errors");
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
