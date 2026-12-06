// Renders art/banner.html -> res/drawable-xxxhdpi/{banner,icon}.png at 2x.
// Needs playwright-core and a local Chrome: `PLAYWRIGHT_CORE=<path to playwright-core> node art/render.mjs`
import { pathToFileURL, fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
const pw = await import(process.env.PLAYWRIGHT_CORE ? pathToFileURL(join(process.env.PLAYWRIGHT_CORE, "index.mjs")).href : "playwright-core");
const chromium = pw.chromium || pw.default.chromium;
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe"
});
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 400, height: 320 } });
await page.goto(pathToFileURL(join(here, "banner.html")).href, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
const out = join(here, "..", "res", "drawable-xxxhdpi");
mkdirSync(out, { recursive: true });
await page.locator("#banner").screenshot({ path: join(out, "banner.png") });
await page.locator("#icon").screenshot({ path: join(out, "icon.png"), omitBackground: true });
await browser.close();
console.log("wrote", out);
