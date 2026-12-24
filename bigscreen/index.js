// File: bigscreen/index.js
// Purpose: Cinemetrics "Big Screen" — a 10-foot, D-pad-driven TV mode at
//          /big-screen. Loaded as its own lazy chunk; owns the full viewport
//          while mounted and hands the page back untouched on leave.
// Notes:
//  - Focus model is a hand-rolled {zone, row, col-per-row} grid, not
//    geometric spatial nav: one page of horizontal rows is exactly the case
//    where a fixed model is more predictable than nearest-neighbour search.
//  - Remote keys: D-pad arrives as ArrowUp/Down/Left/Right (37-40), OK as
//    Enter (13). BACK usually never reaches a page (TV Bro and a WebView
//    host both consume it), so every overlay has an on-screen Close button;
//    Escape/Backspace/GoBack and a host-dispatched `tvback` event also work.
//  - Overlays push a history entry so desktop Back / browser Back close them.
//  - No hardware control lives here. This is a public page.
import "./bigscreen.css";
import { escapeAttr as esc } from "../views/_cards";
import {
  TMDB,
  initialRows,
  rowLoaders,
  loadFeatured,
  loadMovieDetail,
  trailerKeyFor,
  headlinesFor,
  backlogPool
} from "./data";

// Feed loading. A row still on skeletons after ROW_TIMEOUT_MS flips to a
// retry state (a cold backend can take a minute to wake; a hung feed must
// never leave a permanent skeleton), then retries with backoff. A late answer
// from any attempt is still accepted.
const ROW_TIMEOUT_MS = 12000;
const RETRY_DELAYS_MS = [8000, 20000, 45000];
// The last featured premiere is cached so a cold start paints the real hero
// at once. Public TMDB metadata only; ignored once it is a few days old.
const FEATURED_CACHE_KEY = "bs.featured.v1";
const FEATURED_CACHE_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

function readFeaturedCache() {
  try {
    const hit = JSON.parse(localStorage.getItem(FEATURED_CACHE_KEY) || "null");
    if (hit && hit.f && hit.f.title && Date.now() - hit.at < FEATURED_CACHE_MAX_AGE_MS) return hit.f;
  } catch {}
  return null;
}
function writeFeaturedCache(f) {
  try {
    localStorage.setItem(FEATURED_CACHE_KEY, JSON.stringify({ at: Date.now(), f }));
  } catch {}
}

const CHIPS = [
  { id: "roulette", icon: "fa-dice", label: "Roulette" },
  { id: "backlog", icon: "fa-shuffle", label: "Backlog" },
  { id: "trailers", icon: "fa-clapperboard", label: "Trailers" },
  { id: "jump:ps5", icon: "fa-gamepad", label: "Games" },
  { id: "jump:marvel", icon: "fa-bolt", label: "Marvel" },
  { id: "ambient", icon: "fa-moon", label: "Ambient" },
  { id: "site", icon: "fa-arrow-up-right-from-square", label: "Full Site" }
];

const KEYMAP = {
  ArrowLeft: "left", Left: "left", 37: "left", 21: "left",
  ArrowRight: "right", Right: "right", 39: "right", 22: "right",
  ArrowUp: "up", Up: "up", 38: "up", 19: "up",
  ArrowDown: "down", Down: "down", 40: "down", 20: "down",
  Enter: "ok", " ": "ok", 13: "ok", 23: "ok",
  Escape: "back", Backspace: "back", GoBack: "back", BrowserBack: "back",
  27: "back", 8: "back", 166: "back", 461: "back", 10009: "back",
  MediaPlayPause: "playpause", 179: "playpause", 85: "playpause"
};

let S = null; // mounted state; null when Big Screen isn't on screen

// ===========================================================================
// mount / unmount
// ===========================================================================

export function mountBigScreen({ navigate } = {}) {
  if (S) return; // already mounted (e.g. popstate re-resolving the same URL)
  const root = document.querySelector("#root");
  document.documentElement.classList.add("bs-active");
  document.title = "Big Screen | Cinemetrics";

  const params = new URLSearchParams(location.search);
  const ambientSecs = Number(params.get("ambient"));

  S = {
    navigate: navigate || (p => (location.href = p)),
    root,
    el: null,
    rows: initialRows(),
    featured: readFeaturedCache(),
    focus: { zone: "hero", row: 0 },
    cols: { nav: 0, hero: 0 },
    layers: [],
    timers: [],
    heroToken: 0,
    bdToken: 0,
    bdFront: 0,
    lastKeyAt: 0,
    sawArrowKey: false,
    cursorHintShown: false,
    idleMs: ambientSecs > 0 ? ambientSecs * 1000 : 4 * 60 * 1000,
    idleTimer: null,
    listeners: []
  };

  root.innerHTML = shellHtml();
  S.el = root.querySelector(".bs");
  renderAllRows();

  listen(window, "keydown", onKeyDown, true);
  listen(window, "popstate", onPopState);
  // The Android TV wrapper (android-tv/) turns the remote's BACK into a
  // cancelable `tvback` event. preventDefault() = "handled here"; left
  // alone, the wrapper goes back in history or exits the app.
  listen(window, "tvback", e => {
    if (back()) e.preventDefault();
  });
  listen(window, "resize", () => applyFocus({ quiet: true }));
  listen(S.el, "click", onClick);
  listen(S.el, "wheel", onWheel, { passive: true });
  listen(window, "mousemove", onMouseMove, { passive: true });

  // A TV layout is unreadable on a phone. Say so and offer the way back.
  if (window.innerWidth < 900) {
    const note = document.createElement("div");
    note.className = "bs-small";
    note.innerHTML = `<p>Big Screen is made for TVs. Open this page on a TV or a computer.</p><a href="/">Go to the regular site</a>`;
    S.el.appendChild(note);
  }

  if (!/Android/i.test(navigator.userAgent)) {
    setTimeout(() => toast("Arrow keys to browse · Enter to select · Esc to go back", 5000), 1200);
  }
  tickClock();
  S.timers.push(setInterval(tickClock, 15000));
  S.timers.push(setInterval(tickCountdown, 1000));
  resetIdle();

  // Paint the static game rows immediately with a game as the stand-in
  // hero, then upgrade to the real featured premiere once it lands.
  applyFocus();
  loadFeaturedWithRetry();
  S.rows.forEach((_, i) => loadRow(i));
}

function scheduleRetry(attempt, again) {
  if (!S || attempt >= RETRY_DELAYS_MS.length) return false;
  S.timers.push(setTimeout(() => S && again(attempt + 1), RETRY_DELAYS_MS[attempt]));
  return true;
}

function loadFeaturedWithRetry(attempt = 0) {
  let settled = false;
  let retried = false;
  const retry = () => {
    if (retried || settled) return;
    retried = true;
    scheduleRetry(attempt, loadFeaturedWithRetry);
  };
  S.timers.push(setTimeout(retry, ROW_TIMEOUT_MS));
  loadFeatured()
    .catch(() => null)
    .then(f => {
      if (!S) return;
      if (!f) return retry();
      if (settled || S.featuredFresh) return;
      settled = true;
      S.featuredFresh = true;
      S.featured = f;
      writeFeaturedCache(f);
      S.heroKey = null; // fresh data may differ from the cached copy shown so far
      // The catch-up row's "hrs a night before <premiere>" needs the date.
      const cu = S.rows.findIndex(r => r.id === "catchup");
      if (cu >= 0 && !S.rows[cu].loading) renderRow(cu);
      if (S.focus.zone !== "row") applyFocus({ quiet: true });
    });
}

function loadRow(i, attempt = 0) {
  const row = S.rows[i];
  const loader = rowLoaders[row.id];
  if (!loader) return; // static rows (the game library) have nothing to fetch
  let retried = false;
  const retry = () => {
    if (retried || !S || row.items.length) return;
    retried = true;
    row.loading = false; // skeleton -> retry state; never a permanent skeleton
    row.retrying = scheduleRetry(attempt, n => loadRow(i, n));
    renderRow(i);
    applyFocus({ quiet: true });
  };
  S.timers.push(setTimeout(retry, ROW_TIMEOUT_MS));
  Promise.resolve()
    .then(loader)
    .catch(() => [])
    .then(items => {
      if (!S || row.items.length) return;
      if (!Array.isArray(items) || !items.length) return retry();
      row.items = items;
      row.loading = false;
      row.retrying = false;
      renderRow(i);
      applyFocus({ quiet: true });
    });
}

export function unmountBigScreen() {
  if (!S) return;
  // Close open overlay layers first so their own cleanup runs (ambient slide
  // and clock intervals, the trailer bar's quiet timer, iframe teardown).
  // Without this, leaving /big-screen with a layer open leaves timers running
  // and backdrops loading against a page that no longer exists.
  while (S.layers.length) {
    const layer = S.layers.pop();
    try {
      layer.onClose && layer.onClose();
    } catch {}
    layer.el.remove();
  }
  S.bdToken++; // abandon any backdrop decode still in flight
  S.heroToken++;
  S.timers.forEach(t => clearInterval(t));
  clearTimeout(S.idleTimer);
  clearTimeout(S.heroTimer);
  clearTimeout(S.toastTimer);
  S.listeners.forEach(([target, type, fn, opts]) => target.removeEventListener(type, fn, opts));
  document.documentElement.classList.remove("bs-active");
  S = null;
}

function listen(target, type, fn, opts) {
  target.addEventListener(type, fn, opts);
  S.listeners.push([target, type, fn, opts]);
}

// ===========================================================================
// markup
// ===========================================================================

function shellHtml() {
  return `
  <div class="bs" data-mode="hero" role="application" aria-label="Cinemetrics Big Screen">
    <div class="bs-backdrop" aria-hidden="true">
      <div class="bs-backdrop-layer"></div>
      <div class="bs-backdrop-layer"></div>
      <div class="bs-backdrop-shade"></div>
      <div class="bs-accent-glow"></div>
    </div>

    <header class="bs-top">
      <div class="bs-brand">
        <span class="bs-brand-name">Cinemetrics</span>
        <span class="bs-brand-tag">Big Screen</span>
      </div>
      <nav class="bs-chips" aria-label="Quick actions">
        ${CHIPS.map(
          (c, i) => `<div class="bs-chip" role="button" tabindex="-1" data-zone="nav" data-col="${i}">
              <i class="fa-solid ${c.icon}" aria-hidden="true"></i>${c.label}</div>`
        ).join("")}
      </nav>
      <div class="bs-clock" aria-hidden="true"></div>
    </header>

    <div class="bs-hero-art" aria-hidden="true"></div>
    <section class="bs-hero" aria-live="polite">
      <div class="bs-kicker"></div>
      <h1 class="bs-title"></h1>
      <div class="bs-meta"></div>
      <p class="bs-overview"></p>
      <ul class="bs-headlines" hidden></ul>
      <div class="bs-actions"></div>
    </section>

    <div class="bs-rows-viewport">
      <div class="bs-rows"></div>
    </div>

    <div class="bs-toast" role="status"></div>
  </div>`;
}

function renderAllRows() {
  S.el.querySelector(".bs-rows").innerHTML = S.rows
    .map((row, i) => `<section class="bs-row" data-row="${i}" style="--row-accent:${row.accent || "var(--bs-gold)"}"></section>`)
    .join("");
  S.rows.forEach((_, i) => renderRow(i));
}

function renderRow(i) {
  const row = S.rows[i];
  const el = S.el.querySelector(`.bs-row[data-row="${i}"]`);
  if (!el) return;
  const count = row.items.length;
  let kindCount =
    row.items[0]?.type === "game" ? `${count} games` : row.kind === "wide" ? `${count} stories` : count ? `${count} titles` : "";
  if (row.id === "catchup" && count) kindCount = catchUpMath(row.items);
  let body;
  if (row.loading) {
    body = `<div class="bs-track">${Array.from({ length: 9 }, () => `<div class="bs-card ${row.kind === "wide" ? "bs-card--wide" : ""} bs-card--skeleton"></div>`).join("")}</div>`;
  } else if (!count) {
    body = `<div class="bs-row-empty">${row.retrying ? "Couldn't reach this feed yet — trying again…" : "Couldn't reach this feed right now — it'll be back on the next visit."}</div>`;
  } else {
    body = `<div class="bs-track">${row.items.map((item, c) => cardHtml(item, row, i, c)).join("")}</div>`;
  }
  el.innerHTML = `
    <div class="bs-row-head">
      ${row.logo ? `<img src="${esc(row.logo)}" alt="" onerror="this.remove()" />` : ""}
      <span class="bs-row-title">${esc(row.title)}</span>
      <span class="bs-row-bar"></span>
      <span class="bs-row-count">${kindCount}</span>
    </div>
    <div class="bs-row-clip">${body}</div>`;
  el.classList.toggle("is-empty", !row.loading && !count);
}

// "12 films · 27 hrs · ~2 hrs a night before Dec 18" — runtimes are TMDB's.
function catchUpMath(items) {
  const mins = items.reduce((t, i) => t + (i.runtime || 0), 0);
  const hrs = Math.round(mins / 60);
  const premiere = S.featured?.countdownTo;
  const days = daysUntil(premiere);
  const pace = days > 0 ? ` · ~${(mins / 60 / days).toFixed(1)} hrs a night to ${shortDate(premiere)}` : "";
  return `${items.length} films · ${hrs} hrs${pace} · from TMDB cast credits`;
}

function heroesLine(heroes, max = 5, { roles = true } = {}) {
  const shown = heroes.slice(0, max).map(h => (roles && h.role ? `${h.name} as ${h.role}` : h.name));
  const more = heroes.length - shown.length;
  return `${shown.join(", ")}${more > 0 ? `, and ${more} more` : ""}`;
}

function cardHtml(item, row, r, c) {
  const wide = row.kind === "wide";
  const fallback = `<div class="bs-card-fallback">
      ${item.rig?.logo ? `<img src="${esc(item.rig.logo)}" alt="" onerror="this.remove()" />` : ""}
      <b>${esc(item.title)}</b></div>`;
  const art = item.poster
    ? `<img data-src="${esc(item.poster)}" alt="" decoding="async" />`
    : "";
  const flag = item.type === "game" && item.recalled ? `<span class="bs-card-flag">From memory</span>` : "";
  const date = item.catchup
    ? `<span class="bs-card-date">#${item.catchup.rank} · ${item.catchup.heroes.length} cast</span>`
    : item.upcoming && item.releaseDate
      ? `<span class="bs-card-date">${esc(shortDate(item.releaseDate))}</span>`
      : "";
  const caption = wide
    ? `<div class="bs-card-caption"><small>${esc(item.source || "")}${item.publishedAt ? " · " + esc(ago(item.publishedAt)) : ""}</small><span>${esc(item.title)}</span></div>`
    : "";
  return `<div class="bs-card${wide ? " bs-card--wide" : ""}${item.coverWide ? " is-wide-art" : ""}"
      role="button" tabindex="-1" aria-label="${esc(item.title)}"
      data-zone="row" data-row="${r}" data-col="${c}">
      ${item.poster ? "" : fallback}${art}${flag}${date}${caption}</div>`;
}

// Images load only for rows near focus, and only a screen or so ahead of the
// focused column — 10 rows of full posters would be ~150 MB decoded on a
// 2 GB TV otherwise.
function hydrate() {
  const active = S.focus.zone === "row" ? S.focus.row : 0;
  for (let r = Math.max(0, active - 1); r <= Math.min(S.rows.length - 1, active + 2); r++) {
    const col = S.cols[`r${r}`] || 0;
    const imgs = S.el.querySelectorAll(`.bs-row[data-row="${r}"] img[data-src]`);
    imgs.forEach(img => {
      const card = img.closest(".bs-card");
      if (Number(card.dataset.col) > col + 10) return;
      img.onload = () => {
        // A few library covers are store banners (e.g. 231x87), not box
        // art. Letterbox anything landscape instead of cover-cropping it
        // into an unreadable smear — no data edits needed to catch new ones.
        if (img.naturalWidth > img.naturalHeight * 0.9 && !card.classList.contains("bs-card--wide")) {
          card.classList.add("is-wide-art");
          const item = S && S.rows[r].items[Number(card.dataset.col)];
          if (item) item.coverWide = true;
        }
        img.classList.add("is-loaded");
      };
      img.onerror = () => {
        const item = S && S.rows[r].items[Number(card.dataset.col)];
        img.remove();
        if (item && !card.querySelector(".bs-card-fallback")) {
          card.insertAdjacentHTML("afterbegin", `<div class="bs-card-fallback"><b>${esc(item.title)}</b></div>`);
        }
      };
      img.src = img.dataset.src;
      img.removeAttribute("data-src");
    });
  }
}

// ===========================================================================
// focus engine
// ===========================================================================

function zoneEls(zone, row) {
  if (zone === "nav") return [...S.el.querySelectorAll(".bs-chip")];
  if (zone === "hero") return [...S.el.querySelectorAll(".bs-actions .bs-btn")];
  return [...S.el.querySelectorAll(`.bs-row[data-row="${row}"] .bs-card:not(.bs-card--skeleton)`)];
}

function colKey(f = S.focus) {
  return f.zone === "row" ? `r${f.row}` : f.zone;
}

function navigableRows() {
  return S.rows.map((r, i) => (r.items.length || r.loading ? i : -1)).filter(i => i >= 0);
}

function move(dir) {
  const f = S.focus;
  if (dir === "left" || dir === "right") {
    const els = zoneEls(f.zone, f.row);
    if (!els.length) return;
    const k = colKey();
    const next = (S.cols[k] || 0) + (dir === "left" ? -1 : 1);
    if (next < 0 || next >= els.length) return;
    S.cols[k] = next;
    return applyFocus();
  }

  const rows = navigableRows();
  if (dir === "down") {
    if (f.zone === "nav") S.focus = zoneEls("hero").length ? { zone: "hero", row: 0 } : { zone: "row", row: rows[0] };
    else if (f.zone === "hero") S.focus = { zone: "row", row: rows[0] };
    else {
      const next = rows.find(r => r > f.row);
      if (next === undefined) return;
      S.focus = { zone: "row", row: next };
    }
  } else {
    if (f.zone === "nav") return;
    if (f.zone === "hero") S.focus = { zone: "nav", row: 0 };
    else {
      const prev = [...rows].reverse().find(r => r < f.row);
      S.focus = prev === undefined ? { zone: "hero", row: 0 } : { zone: "row", row: prev };
      if (S.focus.zone === "hero" && !S.featured) S.focus = { zone: "nav", row: 0 };
    }
  }
  applyFocus();
}

function focusedEl() {
  const els = zoneEls(S.focus.zone, S.focus.row);
  if (!els.length) return null;
  const k = colKey();
  S.cols[k] = Math.min(S.cols[k] || 0, els.length - 1);
  return els[S.cols[k]];
}

function focusedItem() {
  if (S.focus.zone !== "row") return null;
  return S.rows[S.focus.row]?.items[S.cols[colKey()] || 0] || null;
}

function applyFocus({ quiet = false } = {}) {
  if (!S) return;
  // A row can empty out after a failed load — never leave focus on nothing.
  if (S.focus.zone === "row" && !zoneEls("row", S.focus.row).length && !S.rows[S.focus.row]?.loading) {
    const rows = navigableRows().filter(r => S.rows[r].items.length);
    S.focus = rows.length ? { zone: "row", row: rows[0] } : { zone: "hero", row: 0 };
  }
  const inRows = S.focus.zone === "row";

  // Hero buttons depend on what the hero shows; build them before focusing.
  if (!inRows) showFeaturedHero();

  S.el.querySelectorAll(".is-focused").forEach(n => n.classList.remove("is-focused"));
  const el = focusedEl();
  if (el) {
    el.classList.add("is-focused");
    try {
      el.focus({ preventScroll: true });
    } catch {}
  }
  S.el.dataset.mode = inRows ? "rows" : "hero";

  // Keep every row's remembered card marked (dimmed rows show where you were).
  S.rows.forEach((_, r) => {
    const rowEl = S.el.querySelector(`.bs-row[data-row="${r}"]`);
    if (!rowEl) return;
    rowEl.classList.toggle("is-active", inRows && r === S.focus.row);
    rowEl.classList.toggle("is-above", inRows && r < S.focus.row);
    rowEl.classList.toggle("is-dim", inRows && r > S.focus.row);
    positionTrack(r);
  });
  positionRows();

  if (inRows) {
    const item = focusedItem();
    if (item) showItemHero(item, S.rows[S.focus.row]);
  }
  hydrate();
  if (!quiet) resetIdle();
}

// Netflix-style: the focused card stays pinned at the left safe edge; the
// track slides under it, clamped so the row never scrolls past its end.
function positionTrack(r) {
  const track = S.el.querySelector(`.bs-row[data-row="${r}"] .bs-track`);
  if (!track || !track.children.length) return;
  const col = Math.min(S.cols[`r${r}`] || 0, track.children.length - 1);
  const first = track.children[0].offsetLeft;
  const target = track.children[col].offsetLeft - first;
  const max = Math.max(0, track.scrollWidth - S.el.clientWidth);
  track.style.transform = `translate3d(${-Math.min(target, max)}px,0,0)`;
}

// The active row sits at a fixed height; in hero mode the first row peeks
// up from the bottom instead.
function positionRows() {
  const rowsEl = S.el.querySelector(".bs-rows");
  const H = S.el.clientHeight;
  let y;
  if (S.focus.zone === "row") {
    const rowEl = S.el.querySelector(`.bs-row[data-row="${S.focus.row}"]`);
    y = H * 0.405 - (rowEl ? rowEl.offsetTop : 0);
  } else {
    y = H * 0.7;
  }
  rowsEl.style.transform = `translate3d(0,${Math.round(y)}px,0)`;
}

// ===========================================================================
// hero
// ===========================================================================

function setAccent(color) {
  S.el.style.setProperty("--bs-accent", color || "var(--bs-gold)");
}

function showFeaturedHero() {
  const f = S.featured;
  if (!f) {
    // Featured still loading (or failed): lead with the first game so the
    // screen is never empty — the library is static and always there.
    const row = S.rows.find(r => r.items[0]?.type === "game");
    if (row) showItemHero(row.items[0], row, { asFeatured: true });
    else setHeroText({ kicker: "Cinemetrics", title: "Loading…", overview: "Pulling tonight's premieres and your game library." });
    return;
  }
  if (S.heroKey === `featured:${f.key}`) return;
  S.heroKey = `featured:${f.key}`;
  // Cancel any card preview still waiting on its debounce, or it would land
  // after this and paint a game's art over the featured backdrop.
  clearTimeout(S.heroTimer);
  S.heroToken++;
  setAccent(null);
  const until = daysUntil(f.countdownTo);
  setHeroText({
    kicker: `<i class="fa-solid fa-star" aria-hidden="true"></i> ${esc(f.kicker || "Featured")}${until > 0 ? ` · In theaters ${esc(longDate(f.releaseDate))}` : ""}`,
    title: f.title,
    meta: metaHtml(f),
    overview: f.tagline ? `${f.tagline} ${f.overview}` : f.overview
  });
  const actions = [];
  if (f.trailerKey) actions.push(btn("trailer", "fa-play", "Play Trailer", true));
  actions.push(btn("details", "fa-circle-info", "Details"));
  actions.push(btn("catchup", "fa-list-check", "Catch-Up Guide"));
  S.el.querySelector(".bs-actions").innerHTML =
    actions.join("") + (until > 0 ? `<div class="bs-countdown" data-countdown="${esc(f.countdownTo)}"></div>` : "");
  tickCountdown();
  setHeroArt(null);
  const pics = f.backdrops?.length ? f.backdrops : [f.backdrop];
  setBackdrop(pics[0], false);
}

function btn(action, icon, label, primary) {
  return `<div class="bs-btn${primary ? " bs-btn--primary" : ""}" role="button" tabindex="-1" data-zone="hero" data-action="${action}">
    <i class="fa-solid ${icon}" aria-hidden="true"></i>${esc(label)}</div>`;
}

function showItemHero(item, row, { asFeatured = false } = {}) {
  const key = `${asFeatured ? "f" : "i"}:${item.key}`;
  if (S.heroKey === key) return;
  S.heroKey = key;
  const token = ++S.heroToken;

  let kicker = "";
  if (item.type === "game") {
    kicker = `${item.rig?.logo ? `<img src="${esc(item.rig.logo)}" alt="" onerror="this.remove()" />` : ""}${esc(item.rig?.name || "Game")} · ${item.recalled ? "From memory" : "In library"}`;
  } else if (item.type === "news") {
    kicker = `<i class="fa-solid fa-satellite-dish" aria-hidden="true"></i> ${esc(item.source || "News")}${item.publishedAt ? " · " + esc(ago(item.publishedAt)) : ""}`;
  } else if (item.catchup) {
    kicker = `<i class="fa-solid fa-list-check" aria-hidden="true"></i> Doomsday Catch-Up · #${item.catchup.rank} · ${item.catchup.heroes.length} of the Doomsday cast`;
  } else {
    kicker = esc(row?.title || (item.type === "tv" ? "Series" : "Movie"));
  }
  setAccent(item.rig?.accent || row?.accent || null);

  setHeroText({
    kicker,
    title: item.title,
    meta: metaHtml(item),
    overview:
      item.type === "game"
        ? gameOverview(item)
        : item.catchup
          ? `Doomsday cast in this film: ${heroesLine(item.catchup.heroes)}.`
          : item.overview
  });
  if (asFeatured) {
    S.el.querySelector(".bs-actions").innerHTML = btn("open-first", "fa-gamepad", "Browse Library", true);
  }

  // Games: no synopsis exists in the library, so show real wire headlines
  // that mention the title instead of inventing one.
  const list = S.el.querySelector(".bs-headlines");
  list.hidden = true;
  if (item.type === "game") {
    headlinesFor(item.title).then(found => {
      if (!S || token !== S.heroToken || !found.length) return;
      list.innerHTML = found
        .map(a => `<li><small>${esc(a.source)} · ${esc(ago(a.publishedAt))}</small>${esc(a.title)}</li>`)
        .join("");
      list.hidden = false;
      S.el.querySelector(".bs-overview").hidden = true;
    });
  }

  // Backdrop changes are debounced so holding ▶ across a row doesn't fire a
  // 1280px image request per card.
  clearTimeout(S.heroTimer);
  S.heroTimer = setTimeout(() => {
    if (!S || token !== S.heroToken) return;
    if (item.type === "game") {
      setBackdrop(item.backdrop, true);
      setHeroArt(item.poster, item.coverWide);
    } else {
      setBackdrop(item.backdrop || item.poster, !item.backdrop);
      setHeroArt(item.backdrop ? null : item.poster);
    }
  }, 220);
}

const STATS_NOTE = "Playtime and achievements as recorded in the library's Steam export — not live from Steam.";

function gameOverview(item) {
  const base = item.overview || `Part of the ${item.rig?.name || ""} library.`;
  return item.stats ? `${base} ${STATS_NOTE}` : base;
}

function setHeroText({ kicker, title, meta, overview }) {
  const q = s => S.el.querySelector(s);
  q(".bs-kicker").innerHTML = kicker || "";
  const t = q(".bs-title");
  t.textContent = title || "";
  t.classList.toggle("is-long", String(title || "").length > 26);
  q(".bs-meta").innerHTML = meta || "";
  const o = q(".bs-overview");
  o.textContent = overview || "";
  o.hidden = false;
  q(".bs-headlines").hidden = true;
}

function metaHtml(item) {
  const bits = [];
  // Every number says what it is: a TMDB audience score, a runtime, or a
  // recorded Steam-library stat — never a bare figure the viewer has to guess.
  if (item.rating) bits.push(`<span><span class="bs-star">★</span> ${Number(item.rating).toFixed(1)}<small>TMDB</small></span>`);
  if (item.type === "tv") bits.push(`<span class="bs-pill">Series</span>`);
  if (item.upcoming && item.releaseDate) bits.push(`<span class="bs-pill bs-pill--accent">${esc(longDate(item.releaseDate))}</span>`);
  else if (item.year) bits.push(`<span>${esc(item.year)}</span>`);
  if (item.runtime) bits.push(`<span><small class="bs-pre">Runtime</small>${Math.floor(item.runtime / 60)}h ${item.runtime % 60}m</span>`);
  if (item.platforms) item.platforms.forEach(p => bits.push(`<span class="bs-pill">${esc(p)}</span>`));
  if (item.type === "game" && item.featured) bits.push(`<span class="bs-pill bs-pill--accent">Featured</span>`);
  if (item.stats) {
    // Recorded in the library export — a snapshot, not live Steam data.
    const [got, total] = item.stats.achievements;
    bits.push(`<span class="bs-pill bs-pill--muted">Steam library record</span>`);
    bits.push(`<span><small class="bs-pre">Playtime</small>${esc(item.stats.playtime)}</span>`);
    if (item.stats.lastPlayed) bits.push(`<span><small class="bs-pre">Last played</small>${esc(longDate(item.stats.lastPlayed))}</span>`);
    if (total) bits.push(`<span><small class="bs-pre">Achievements</small>${got} of ${total}</span>`);
  }
  if (item.type === "news") bits.push(`<span class="bs-pill bs-pill--muted">${esc(item.category === "marvel" ? "Marvel" : "Gaming")} wire</span>`);
  return bits.join("");
}

// Two stacked layers crossfade; the next image is fully decoded before it
// fades in, so there's never a half-painted frame on a slow TV.
function setBackdrop(url, isArt, host = S.el) {
  const token = ++S.bdToken;
  const layers = host.querySelectorAll(":scope > .bs-backdrop .bs-backdrop-layer, :scope > .bs-backdrop-layer");
  if (!url) {
    layers.forEach(l => l.classList.remove("is-on"));
    return;
  }
  const im = new Image();
  im.decoding = "async";
  im.src = url;
  const show = () => {
    if (!S || token !== S.bdToken) return;
    const back = layers[S.bdFront ^ 1];
    const front = layers[S.bdFront];
    back.style.backgroundImage = `url("${url}")`;
    back.classList.toggle("is-art", Boolean(isArt));
    back.classList.add("is-on");
    if (front) front.classList.remove("is-on");
    S.bdFront ^= 1;
  };
  (im.decode ? im.decode() : Promise.resolve()).then(show, show);
}

function setHeroArt(url, wide) {
  const art = S.el.querySelector(".bs-hero-art");
  if (!url) return art.classList.remove("is-on");
  art.style.backgroundImage = `url("${url}")`;
  art.classList.toggle("is-wide", Boolean(wide));
  art.classList.add("is-on");
}

// ===========================================================================
// input
// ===========================================================================

function onKeyDown(e) {
  if (!S) return;
  const action = KEYMAP[e.key] || KEYMAP[e.keyCode];
  if (!action) {
    resetIdle();
    return;
  }
  e.preventDefault();
  e.stopPropagation();
  if (action !== "back" && action !== "ok") S.sawArrowKey = true;

  // Holding a direction repeats ~30x/s on some remotes; cap it so the UI
  // can keep up instead of queueing a dozen transitions.
  const now = performance.now();
  if (e.repeat && now - S.lastKeyAt < 110) return;
  S.lastKeyAt = now;

  const top = S.layers[S.layers.length - 1];
  if (top) return top.onKey ? top.onKey(action) : layerNav(top, action);

  resetIdle();
  if (action === "ok") return select();
  if (action === "back") return back();
  if (action === "playpause") return;
  move(action);
}

function onClick(e) {
  const target = e.target.closest("[data-zone], [data-layer-btn]");
  if (!target || !S) return;
  const top = S.layers[S.layers.length - 1];
  if (target.dataset.layerBtn !== undefined && top) {
    top.index = Number(target.dataset.layerBtn);
    return layerNav(top, "ok");
  }
  if (top) return;
  const zone = target.dataset.zone;
  if (zone === "row") {
    S.focus = { zone: "row", row: Number(target.dataset.row) };
    S.cols[colKey()] = Number(target.dataset.col);
  } else if (zone === "nav") {
    S.focus = { zone: "nav", row: 0 };
    S.cols.nav = Number(target.dataset.col);
  } else if (zone === "hero") {
    S.focus = { zone: "hero", row: 0 };
    S.cols.hero = zoneEls("hero").indexOf(target);
  }
  applyFocus();
  select();
}

let wheelAt = 0;
function onWheel(e) {
  if (!S || S.layers.length) return;
  const now = performance.now();
  if (now - wheelAt < 260 || Math.abs(e.deltaY) < 8) return;
  wheelAt = now;
  move(e.deltaY > 0 ? "down" : "up");
}

// TV Bro's default "cursor mode" turns the D-pad into a mouse and never
// sends arrow keys to the page. A page can't switch that off, so tell the
// viewer once how to hand the remote to Cinemetrics.
function onMouseMove() {
  if (!S) return;
  resetIdle();
  const ua = navigator.userAgent;
  if (S.sawArrowKey || S.cursorHintShown || !/Android/i.test(ua) || /CinemetricsTV/.test(ua)) return;
  S.cursorHintShown = true;
  toast("Remote acting as a mouse? In TV Bro, open the cursor menu and turn on Direct navigation.", 9000);
}

function select() {
  const f = S.focus;
  if (f.zone === "nav") return runChip(CHIPS[S.cols.nav || 0].id);
  if (f.zone === "hero") {
    const el = focusedEl();
    const action = el?.dataset.action;
    if (action === "trailer") return openTrailer(S.featured);
    if (action === "details") return openDetail(S.featured);
    if (action === "roulette") return openRoulette();
    if (action === "catchup") return runChip("jump:catchup");
    if (action === "open-first") {
      S.focus = { zone: "row", row: 0 };
      return applyFocus();
    }
    return;
  }
  const item = focusedItem();
  if (item) openDetail(item);
}

// Returns true when Back did something here, false at the top level (so a
// host app can treat that as "exit").
function back() {
  if (S.layers.length) {
    closeTopLayer();
    return true;
  }
  if (S.focus.zone === "row") {
    S.focus = { zone: "hero", row: 0 };
    applyFocus();
    return true;
  }
  return false;
}

function runChip(id) {
  if (id === "roulette") return openRoulette();
  if (id === "backlog") return openRoulette({ mode: "games" });
  if (id === "trailers") return openTrailerNight();
  if (id === "ambient") return openAmbient();
  if (id === "site") return S.navigate("/");
  if (id.startsWith("jump:")) {
    const r = S.rows.findIndex(row => row.id === id.slice(5));
    if (r >= 0) {
      S.focus = { zone: "row", row: r };
      applyFocus();
    }
  }
}

// ===========================================================================
// overlay layers (detail / trailer / roulette / ambient)
// ===========================================================================

function openLayer(layer, { history: useHistory = true, replace = false } = {}) {
  if (replace && S.layers.length) {
    const old = S.layers.pop();
    old.onClose && old.onClose();
    old.el.remove();
    layer.inHistory = old.inHistory;
  } else if (useHistory) {
    history.pushState({ bsLayer: S.layers.length + 1 }, "", location.href);
    layer.inHistory = true;
  }
  layer.index = layer.index || 0;
  S.el.appendChild(layer.el);
  S.layers.push(layer);
  requestAnimationFrame(() => layer.el.classList.add("is-open"));
  focusLayer(layer);
}

function focusLayer(layer) {
  const btns = layer.el.querySelectorAll("[data-layer-btn]");
  btns.forEach(b => b.classList.remove("is-focused"));
  const b = btns[layer.index];
  if (b) {
    b.classList.add("is-focused");
    try {
      b.focus({ preventScroll: true });
    } catch {}
  }
}

function layerNav(layer, action) {
  const btns = layer.el.querySelectorAll("[data-layer-btn]");
  if (action === "back") return closeTopLayer();
  if (action === "left" || action === "up") layer.index = Math.max(0, layer.index - 1);
  if (action === "right" || action === "down") layer.index = Math.min(btns.length - 1, layer.index + 1);
  if (action === "ok") {
    const act = btns[layer.index]?.dataset.act;
    return layer.onAction && layer.onAction(act);
  }
  focusLayer(layer);
}

// Closing goes through history when the layer pushed an entry, so browser
// Back and on-screen Close stay in sync; popstate does the actual teardown.
function closeTopLayer() {
  const top = S.layers[S.layers.length - 1];
  if (!top) return;
  if (top.inHistory && history.state && history.state.bsLayer === S.layers.length) {
    history.back();
  } else {
    removeTopLayer();
  }
}

function removeTopLayer() {
  const top = S.layers.pop();
  if (!top) return;
  top.onClose && top.onClose();
  top.el.classList.remove("is-open");
  setTimeout(() => top.el.remove(), 320);
  if (!S.layers.length) applyFocus({ quiet: true });
  else focusLayer(S.layers[S.layers.length - 1]);
}

function onPopState(e) {
  if (!S) return;
  const depth = (e.state && e.state.bsLayer) || 0;
  while (S.layers.filter(l => l.inHistory).length > depth) removeTopLayer();
}

function makeLayer(cls, inner) {
  const el = document.createElement("div");
  el.className = `bs-layer ${cls}`;
  el.innerHTML = inner;
  return el;
}

function layerBtn(i, act, icon, label, primary) {
  return `<div class="bs-btn${primary ? " bs-btn--primary" : ""}" role="button" tabindex="-1" data-layer-btn="${i}" data-act="${act}">
    <i class="fa-solid ${icon}" aria-hidden="true"></i>${esc(label)}</div>`;
}

// ---- detail ------------------------------------------------------------------

function openDetail(item, { fromRoulette = false, mode = "movies" } = {}) {
  if (!item) return;
  const acts = [];
  if (item.type === "movie") acts.push(["trailer", "fa-play", "Play Trailer", true]);
  if (item.type === "news") acts.push(["read", "fa-newspaper", "Read Article", true]);
  if (fromRoulette) acts.push(["spin", "fa-dice", "Spin Again"]);
  if (item.type === "movie") acts.push(["comments", "fa-comments", "Fan Comments"]);
  acts.push(["close", "fa-arrow-left", "Back"]);

  const posterCls = item.type === "news" ? " bs-detail-poster--news" : "";
  const art = item.type === "movie" || item.type === "tv" ? sharpPoster(item.poster, 24) : item.poster;
  const el = makeLayer(
    "bs-detail",
    `<div class="bs-backdrop-layer${item.backdrop && item.type !== "game" && item.type !== "news" ? "" : " is-art"}" style="background-image:url('${esc(item.backdrop || item.poster || "")}')"></div>
    <div class="bs-backdrop-shade"></div>
    <div class="bs-detail-body">
      <div class="bs-detail-poster${posterCls}${item.coverWide ? " is-wide" : ""}" style="${art ? `background-image:url('${esc(art)}')` : ""}">
        ${art ? "" : `<div class="bs-card-fallback"><b>${esc(item.title)}</b></div>`}
      </div>
      <div class="bs-detail-main">
        <div class="bs-kicker">${detailKicker(item)}</div>
        <h1 class="bs-title${String(item.title).length > 26 ? " is-long" : ""}">${esc(item.title)}</h1>
        <div class="bs-tagline" hidden></div>
        <div class="bs-meta">${metaHtml(item)}</div>
        <p class="bs-overview">${esc(
          item.type === "game"
            ? `${item.rouletteReason && fromRoulette ? item.rouletteReason + " " + (item.overview || "") : item.overview || `In the ${item.rig?.name || ""} library.`}${item.recalled ? " Recalled from memory — not confirmed against a store library." : ""}${item.stats ? " " + STATS_NOTE : ""}`
            : item.overview || ""
        )}</p>
        <dl class="bs-facts"></dl>
        <ul class="bs-headlines" hidden></ul>
        <div class="bs-cast"></div>
        <div class="bs-actions">${acts.map((a, i) => layerBtn(i, a[0], a[1], a[2], a[3])).join("")}</div>
      </div>
    </div>
    ${
      item.type === "movie" || item.type === "tv"
        ? `<p class="bs-credit">Movie &amp; TV data from TMDB — this product uses the TMDB API but is not endorsed or certified by TMDB.<span class="bs-credit-jw" hidden> Streaming availability from JustWatch.</span></p>`
        : ""
    }`
  );
  el.style.setProperty("--bs-accent", item.rig?.accent || "var(--bs-gold)");

  const layer = {
    el,
    onAction: act => {
      if (act === "close") return closeTopLayer();
      if (act === "trailer") return openTrailer(item);
      if (act === "read") return (location.href = item.url);
      if (act === "spin") return openRoulette({ replace: true, mode });
      if (act === "comments") return S.navigate(`/comments/${item.id}`);
    }
  };
  openLayer(layer, { replace: fromRoulette });

  if (item.type === "movie") fillMovieDetail(item, el);
  if (item.type === "game") {
    headlinesFor(item.title).then(found => {
      if (!found.length) return;
      const list = el.querySelector(".bs-headlines");
      list.innerHTML = found.map(a => `<li><small>${esc(a.source)} · ${esc(ago(a.publishedAt))}</small>${esc(a.title)}</li>`).join("");
      list.hidden = false;
    });
  }
}

// Cards carry a w342 poster; the detail screen paints a poster 24rem wide, which
// is 384 device px on a 960x540@2x TV and 768 on a 4K monitor. Ask TMDB for the
// smallest size that covers the painted pixels so it isn't stretched soft.
const POSTER_SIZES = [[342, "w342"], [500, "w500"], [780, "w780"]];
function sharpPoster(url, widthRem) {
  if (!url || !/\/t\/p\/w\d+\//.test(url)) return url;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 8;
  const px = widthRem * rem * (window.devicePixelRatio || 1);
  const pick = (POSTER_SIZES.find(([w]) => px <= w) || [0, "original"])[1];
  return url.replace(/\/t\/p\/w\d+\//, `/t/p/${pick}/`);
}

function detailKicker(item) {
  if (item.type === "game") return `${item.rig?.logo ? `<img src="${esc(item.rig.logo)}" alt="" onerror="this.remove()" />` : ""}${esc(item.rig?.name || "Game")}`;
  if (item.type === "news") return `${esc(item.source || "News")}${item.publishedAt ? " · " + esc(ago(item.publishedAt)) : ""}`;
  if (item.type === "tv") return "Series";
  return item.franchise ? esc(item.franchise) : "Movie";
}

async function fillMovieDetail(item, el) {
  const d = await loadMovieDetail(item.id);
  if (!d || !S) return;
  if (d.tagline) {
    const t = el.querySelector(".bs-tagline");
    t.textContent = d.tagline;
    t.hidden = false;
  }
  el.querySelector(".bs-meta").innerHTML = metaHtml({ ...item, runtime: d.runtime, rating: d.vote_average || item.rating }) +
    (d.certification ? `<span class="bs-pill">${esc(d.certification)}</span>` : "");
  const facts = [];
  if (item.catchup) facts.push(["Doomsday cast here", heroesLine(item.catchup.heroes, 6, { roles: false })]);
  if (d.genres?.length) facts.push(["Genre", d.genres.map(g => (typeof g === "string" ? g : g.name)).join(" · ")]);
  if (d.director?.name) facts.push(["Director", d.director.name]);
  const streams = d.watchProviders?.stream || [];
  if (streams.length) {
    facts.push(["Streaming", streams.map(p => p.provider_name || p.name).filter(Boolean).slice(0, 4).join(", ")]);
    // TMDB's watch-provider data is JustWatch's; crediting it is required.
    const jw = el.querySelector(".bs-credit-jw");
    if (jw) jw.hidden = false;
  }
  el.querySelector(".bs-facts").innerHTML = facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
  el.querySelector(".bs-cast").innerHTML = (d.cast || [])
    .slice(0, 7)
    .map(
      c => `<div class="bs-cast-member"><div style="${c.profile_path ? `background-image:url('${TMDB}/w185${esc(c.profile_path)}')` : ""}"></div>
        <b>${esc(c.name)}</b><span>${esc(String(c.character || "").split("/")[0].trim())}</span></div>`
    )
    .join("");
}

// ---- trailer -----------------------------------------------------------------

async function openTrailer(item, { night = null } = {}) {
  if (!item) return;
  const key = item.trailerKey || (await trailerKeyFor(item.id));
  if (!S) return;
  if (!key) return toast(`No trailer on file for ${item.title} yet.`);

  const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
  const acts = [["close", "fa-xmark", "Close"], ["pause", "fa-pause", "Pause"]];
  if (night) acts.push(["next", "fa-forward-step", "Next Trailer"]);
  const el = makeLayer(
    "bs-trailer",
    `<iframe src="${src}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen title="${esc(item.title)} trailer"></iframe>
     <div class="bs-trailer-bar">
       <div><span>${night ? "Trailer Night" : "Now playing"}</span><br /><b>${esc(item.title)}</b></div>
       <div class="bs-actions" style="pointer-events:auto">${acts.map((a, i) => layerBtn(i, a[0], a[1], a[2], i === 0)).join("")}</div>
     </div>`
  );
  const frame = el.querySelector("iframe");
  const bar = el.querySelector(".bs-trailer-bar");
  let quietTimer = null;
  let playing = true;
  const wake = () => {
    bar.classList.remove("is-quiet");
    clearTimeout(quietTimer);
    quietTimer = setTimeout(() => bar.classList.add("is-quiet"), 4000);
  };
  const command = func => frame.contentWindow && frame.contentWindow.postMessage(JSON.stringify({ event: "command", func, args: [] }), "*");
  const togglePlay = () => {
    playing = !playing;
    command(playing ? "playVideo" : "pauseVideo");
    const b = el.querySelector('[data-act="pause"]');
    if (b) b.innerHTML = `<i class="fa-solid ${playing ? "fa-pause" : "fa-play"}" aria-hidden="true"></i>${playing ? "Pause" : "Play"}`;
  };
  const layer = {
    el,
    onClose: () => {
      clearTimeout(quietTimer);
      frame.src = "about:blank"; // stop audio immediately, free the decoder
    },
    onKey: action => {
      const wasQuiet = bar.classList.contains("is-quiet");
      wake();
      if (action === "playpause") return togglePlay();
      if (wasQuiet && action !== "back") return; // first press just reveals the bar
      layerNav(layer, action);
    },
    onAction: act => {
      if (act === "close") return closeTopLayer();
      if (act === "pause") return togglePlay();
      if (act === "next" && night) return night.next();
    }
  };
  openLayer(layer, { replace: Boolean(night && night.replacing) });
  wake();
}

async function openTrailerNight() {
  const pool = shuffle(
    [...(S.rows.find(r => r.id === "trending")?.items || []), ...(S.rows.find(r => r.id === "upcoming")?.items || [])].filter(i => i.type === "movie")
  );
  if (!pool.length) return toast("Trailers are still loading — try again in a moment.");
  let i = 0;
  let first = true;
  const night = {
    replacing: false,
    next: async () => {
      for (let tries = 0; tries < 6 && i < pool.length; tries++) {
        const item = pool[i++];
        const key = await trailerKeyFor(item.id);
        if (!S) return;
        if (key) {
          night.replacing = !first;
          first = false;
          return openTrailer({ ...item, trailerKey: key }, { night });
        }
      }
      toast("That's every trailer in the queue.");
    }
  };
  toast("Trailer Night — finding trailers…", 1800);
  night.next();
}

// ---- roulette ---------------------------------------------------------------

function openRoulette({ replace = false, mode = "movies" } = {}) {
  const games = mode === "games";
  const pool = games
    ? backlogPool()
    : S.rows
        .filter(r => ["trending", "topRated", "marvel", "upcoming"].includes(r.id))
        .flatMap(r => r.items)
        .filter(i => i.type === "movie" && i.poster);
  if (pool.length < 4) return toast("Movies are still loading — try again in a moment.");

  const reel = Array.from({ length: 26 }, () => pool[Math.floor(Math.random() * pool.length)]);
  const winnerIndex = 21;
  const winner = reel[winnerIndex];
  const el = makeLayer(
    "bs-roulette",
    `<h2>${games ? "Backlog Roulette" : "Movie Roulette"}</h2>
     <div class="bs-reel-window"><div class="bs-reel">${reel.map(m => `<div style="background-image:url('${esc(m.poster)}')"></div>`).join("")}</div></div>
     <p>${games ? "Spinning your game library…" : "Spinning the Cinemetrics vault…"}</p>`
  );
  let done = false;
  const layer = {
    el,
    onKey: action => {
      if (action === "back") {
        done = true;
        return closeTopLayer();
      }
    }
  };
  openLayer(layer, { replace });

  // One transform animation over the whole reel — no per-frame JS.
  requestAnimationFrame(() => {
    const strip = el.querySelector(".bs-reel");
    const cell = strip.children[0];
    const step = cell.offsetWidth + parseFloat(getComputedStyle(strip).gap || 0);
    const center = el.querySelector(".bs-reel-window").clientWidth / 2 - cell.offsetWidth / 2;
    strip.style.transform = `translate3d(${center}px,0,0)`;
    requestAnimationFrame(() => {
      strip.style.transition = "transform 3.2s cubic-bezier(0.12, 0.8, 0.18, 1)";
      strip.style.transform = `translate3d(${center - winnerIndex * step}px,0,0)`;
    });
    setTimeout(() => {
      if (done || !S || S.layers[S.layers.length - 1] !== layer) return;
      el.querySelector("p").innerHTML = `Tonight's pick: <b>${esc(winner.title)}</b>${winner.rouletteReason ? `<br />${esc(winner.rouletteReason)}` : ""}`;
      setTimeout(() => {
        if (done || !S || S.layers[S.layers.length - 1] !== layer) return;
        openDetail(winner, { fromRoulette: true, mode });
      }, games ? 1800 : 1100);
    }, 3400);
  });
}

// ---- ambient (idle screensaver) ----------------------------------------------

function resetIdle() {
  if (!S) return;
  clearTimeout(S.idleTimer);
  S.idleTimer = setTimeout(() => {
    if (S && !S.layers.length) openAmbient();
  }, S.idleMs);
}

function openAmbient() {
  const slides = shuffle(
    S.rows
      .filter(r => ["trending", "marvel", "upcoming", "topRated", "tv"].includes(r.id))
      .flatMap(r => r.items)
      .filter(i => i.backdrop && i.type !== "game")
  ).slice(0, 30);
  if (S.featured?.backdrops) S.featured.backdrops.forEach(b => slides.unshift({ ...S.featured, backdrop: b }));
  if (!slides.length) return toast("Ambient mode needs the movie feeds — still loading.");

  const el = makeLayer(
    "bs-ambient",
    `<div class="bs-backdrop-layer"></div><div class="bs-backdrop-layer"></div><div class="bs-backdrop-shade"></div>
     <div class="bs-ambient-clock"></div>
     <div class="bs-ambient-caption"><small></small><b></b></div>`
  );
  let i = 0;
  let front = 0;
  const layersEls = el.querySelectorAll(".bs-backdrop-layer");
  const show = () => {
    const s = slides[i++ % slides.length];
    const im = new Image();
    im.src = s.backdrop;
    const paint = () => {
      const back = layersEls[front ^ 1];
      back.style.backgroundImage = `url("${s.backdrop}")`;
      back.classList.remove("is-on");
      void back.offsetWidth; // restart the Ken Burns animation
      back.classList.add("is-on");
      layersEls[front].classList.remove("is-on");
      front ^= 1;
      el.querySelector(".bs-ambient-caption small").textContent = s.upcoming ? `Coming ${longDate(s.releaseDate)}` : s.franchise || (s.type === "tv" ? "Series" : "Now on Cinemetrics");
      el.querySelector(".bs-ambient-caption b").textContent = s.title;
    };
    (im.decode ? im.decode() : Promise.resolve()).then(paint, paint);
  };
  const clock = () => (el.querySelector(".bs-ambient-clock").textContent = timeNow());
  show();
  clock();
  const t1 = setInterval(show, 12000);
  const t2 = setInterval(clock, 15000);
  const layer = {
    el,
    onClose: () => {
      clearInterval(t1);
      clearInterval(t2);
    },
    onKey: () => closeTopLayer() // any key wakes
  };
  // Mouse movement also wakes it.
  el.addEventListener("mousemove", () => S && S.layers[S.layers.length - 1] === layer && closeTopLayer(), { once: true });
  openLayer(layer, { history: false });
}

// ===========================================================================
// small helpers
// ===========================================================================

function toast(msg, ms = 3200) {
  if (!S) return;
  const t = S.el.querySelector(".bs-toast");
  t.textContent = msg;
  t.classList.add("is-on");
  clearTimeout(S.toastTimer);
  S.toastTimer = setTimeout(() => t.classList.remove("is-on"), ms);
}

function tickClock() {
  if (!S) return;
  const c = S.el.querySelector(".bs-clock");
  if (c) c.textContent = timeNow();
}

function tickCountdown() {
  if (!S) return;
  const el = S.el.querySelector(".bs-countdown[data-countdown]");
  if (!el) return;
  const diff = new Date(`${el.dataset.countdown}T00:00:00`) - new Date();
  if (diff <= 0) return el.remove();
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  const pad = n => String(n).padStart(2, "0");
  el.innerHTML = [[d, "Days"], [pad(h), "Hrs"], [pad(m), "Min"], [pad(s), "Sec"]]
    .map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`)
    .join("");
}

function timeNow() {
  return new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function daysUntil(date) {
  if (!date) return 0;
  return Math.ceil((new Date(`${date}T00:00:00`) - new Date()) / 86400000);
}

function longDate(date) {
  if (!date) return "";
  const d = new Date(`${date}T00:00:00`);
  return isNaN(d) ? date : d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

function shortDate(date) {
  const d = new Date(`${date}T00:00:00`);
  return isNaN(d) ? date : d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function ago(iso) {
  const t = new Date(iso).getTime();
  if (!t) return "";
  const mins = Math.max(1, Math.round((Date.now() - t) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
