// File: index.js
// client side— initializes router, fetches data, and renders views.
// Notes: Attaches auth handlers, intro/trailer modal logic, and router hooks to populate state.

import { closeOverlay, dismissOverlays, openOverlay, registerOverlay } from "./services/overlays";
import { Header, Nav, Main, Footer } from "./components";
import CommentsComponent from "./components/Comments";
import * as state from "./store";
import Navigo from "navigo";

// Local intro MP4 (Parcel will bundle/serve this)
import teaserMp4 from "./Assets/images/teaser.mp4";
import {
  fetchHomeData,
  fetchUpcomingCurated,
  fetchMarvelMovies,
  fetchMovieVideos,
  fetchComments,
  fetchTopThreads,
  fetchCommentCounts,
  fetchAvailability,
  fetchTvAvailability,
  fetchUserMedia,
  saveUserMedia,
  fetchCommunityRating,
  fetchAllUsers,
  postComment,
  deleteComment,
  voteComment,
  fetchNewsTab,
  fetchInTheaters,
  fetchTheatersNear,
  fetchNowPlaying,
  fetchTrending,
  fetchTvShows,
  fetchTvByProvider,
  fetchTvDetails,
  fetchMovieDetails,
  fetchDoomsday,
  searchTitles,
  fetchWhereToWatch,
  accountsAreOn,
  fetchThisWeek,
  fetchGenres,
  discoverMovies,
  fetchPersonDetails
} from "./services/api";
import { browseAllSection, renderMoviesResults } from "./views/movies";
import { homeDates, homeNews } from "./views/home";
import { renderGamesResults, gameModalContent } from "./views/games";
import { renderTheaterResults } from "./views/theaters";
import { renderTvShows } from "./views/tv";
import { saveButton, skeletonCards } from "./views/_cards";
import { handleWireClick } from "./views/_wire";
import { esc, posterUrl, wallPictures } from "./views/_ui";
import { showDetail } from "./views/_showDetail";
import { attachLog, logBox } from "./views/_log";
import { attachPostMaker, renderPostMaker } from "./views/postMaker";
import { saveFile } from "./services/saveFile";
import { listDiary, restoreBackup, toBackup, toLetterboxd } from "./services/diary";
import { setSpoilersHidden } from "./services/spoilers";
import { daysUntil, isoDay, toIcs } from "./services/calendar";
import { watchForSlowServer } from "./services/wake";
import {
  listWatchlist,
  toggleWatchlist,
  inWatchlist,
  typeOf
} from "./services/watchlist";
import { asSeenBy, mixed, myServices, providerIds, SERVICES, toggleService } from "./services/myServices";
import { renderMyList, shownItems } from "./views/myList";
import { servicePicker, setPicking } from "./views/_services";
import { readRoad, setRoute, setSeen, toggleSeen } from "./services/road";
import { roadTracker } from "./views/_road";
import { roadProgress, roadTitles } from "./views/_roadData";
import { viewerRegion } from "./views/_marvelData";

// API base URL works with Netlify and Render
// Parcel replaces `process.env.VITE_BACKEND_URL` at build time.
const API_BASE =
  process.env.VITE_BACKEND_URL ||
  (typeof window !== "undefined" && window.__API_BASE__) ||
  "http://localhost:3000";

watchForSlowServer();

// A new page starts at the top; Back returns to where the visitor was. This
// listener is added before the router's so it knows which one is happening.
const scrollOf = new Map();
let shownPath = null;
let wentBack = false;
window.addEventListener("popstate", () => (wentBack = true));

function placeScroll() {
  const path = window.location.pathname;
  // Each page is its own address to search engines, not a copy of Home.
  const canonical = document.querySelector("link[rel=canonical]");
  if (canonical) canonical.href = `${new URL(canonical.href).origin}${path}`;
  if (path !== shownPath) {
    window.scrollTo(0, wentBack ? scrollOf.get(path) || 0 : 0);
    // Keyboard and screen reader users start at the new page, not at nothing.
    if (shownPath) document.querySelector("main")?.focus({ preventScroll: true });
  }
  shownPath = path;
  wentBack = false;
}

const router = new Navigo("/");

// How long a fetched wire stays good on the client. Matches the API's own
// 5-minute response cache, so a refetch past this either serves that cache or
// genuinely pulls fresh headlines.
const NEWS_MAX_AGE_MS = 5 * 60 * 1000;

// Reads the username out of the stored JWT without a round trip. This is
// read-only UI state (which form to show, which delete buttons to render) —
// the server independently verifies the token and enforces ownership on
// every write, so nothing security-relevant depends on this being trustworthy.
function getCurrentUser() {
  const token = localStorage.getItem("token");
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return { id: payload.id, username: payload.username };
  } catch {
    return null;
  }
}

// my modal helper
function getModalEls() {
  const modal = document.querySelector("#trailerModal");
  const frame = document.querySelector("#trailerFrame");
  const video = document.querySelector("#introVideo");
  return { modal, frame, video };
}

function openIntroModal() {
  openOverlay({ kind: "video", intro: true });
}

registerOverlay("video", {
  element: () => document.querySelector("#trailerModal"),
  show: view => {
    const { frame, video } = getModalEls();
    if (view.intro) {
      video.classList.remove("hidden");
      video.src = teaserMp4;
      video.play().catch(() => {});
      return;
    }
    // A fresh frame each time: changing the address of an old one would add a
    // step to the browser's history and break the back button. `rel=0` keeps
    // YouTube from suggesting unrelated videos; `playsinline` is for iPhones.
    const next = frame.cloneNode(false);
    next.src = `https://www.youtube.com/embed/${view.key}?autoplay=1&rel=0&playsinline=1`;
    next.title = view.title ? `${view.title} trailer` : "Trailer";
    next.classList.remove("hidden");
    frame.replaceWith(next);
  },
  hide: () => {
    const { frame, video } = getModalEls();
    const empty = frame.cloneNode(false);
    empty.removeAttribute("src");
    empty.classList.add("hidden");
    frame.replaceWith(empty);
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.classList.add("hidden");
  }
});

// Pick the best YouTube clip TMDB gave us. Plenty of titles — especially
// unreleased ones — have no `Trailer` at all, so fall back through Teaser →
// Clip → Featurette rather than telling the user "no trailer available".
function pickTrailer(videos = []) {
  const yt = videos.filter(v => v.site === "YouTube" && v.key);
  const byType = type =>
    yt.filter(v => v.type === type).sort((a, b) => (b.official === true) - (a.official === true));

  return (
    byType("Trailer")[0] ||
    byType("Teaser")[0] ||
    byType("Clip")[0] ||
    byType("Featurette")[0] ||
    yt[0] ||
    null
  );
}

// to prevent duplicate event listeners
let modalListenersAttached = false;

function attachModalListenersOnce() {
  if (modalListenersAttached) return;
  modalListenersAttached = true;

  // One delegated click handler
  document.addEventListener("click", async e => {
    // NAV: Play Intro button
    if (e.target.closest("#playIntroNavBtn")) {
      e.preventDefault();
      openIntroModal();
      return;
    }

    // Cards: Trailer buttons
    const trailerBtn = e.target.closest(".trailer-btn");
    if (trailerBtn) {
      e.preventDefault();
      const movieId = trailerBtn.dataset.id;

      try {
        const videos = await fetchMovieVideos(movieId);
        const trailer = pickTrailer(videos);

        if (!trailer) {
          showToast("No trailer for this one yet", "info");
          return;
        }

        openOverlay({ kind: "video", key: trailer.key, title: trailerBtn.dataset.title });
      } catch (err) {
        console.error("Trailer fetch error:", err);
        showToast("The trailer didn't load. Try again in a minute.", "error");
      }
      return;
    }

    // Click outside the video closes it.
    if (e.target.id === "trailerModal") closeOverlay();
  });
}

// where my rendering happens
// A well-formed route (e.g. /comments/999999999) still gets served as HTTP
// 200 by Netlify's rewrite — there's no server rendering this app to return
// a real 4xx from. This is the client-side half of that fix: tell crawlers
// not to index a page whose content turned out not to exist, the moment we
// know that, same signal a real 404 status would carry. Cleared on every
// other render so a stale flag can't stick around on a later, real page.
function setRobotsMeta(noindex) {
  let meta = document.querySelector('meta[name="robots"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "robots";
    document.head.appendChild(meta);
  }
  meta.content = noindex ? "noindex, nofollow" : "index, follow";
}

async function render(st = state.Home) {
  console.log("Rendering with state:", st);

  // Every store already carries a `header` for in-page display — reuse it
  // for the browser tab/search-result title too, instead of every route
  // showing the same bare "Cinemetrics" regardless of what's on screen.
  document.title =
    st.header && st.header !== "Cinemetrics"
      ? `${st.header} | Cinemetrics`
      : "Cinemetrics | Movies, TV and games";

  setRobotsMeta(st === state.ViewNotFound || Boolean(st._entityNotFound) || Boolean(st.unlisted));

  const mainContent = await Main(st);

  document.querySelector("#root").innerHTML = `
    <a class="skip" href="#main">Skip to the page</a>
    ${Header(st)}
    ${mainContent}
    ${Footer(st)}
  `;

  placeScroll();
  router.updatePageLinks();

  //  attaching my event listeners
  attachModalListenersOnce();

  // auth handlers (need to reattach after each render)
  attachAuthHandlers();
  attachLogout();
  attachTopBar();
  attachCommentHandlers();
  attachScrollAwareNav();
  attachSearchHandlers();
  attachWatchlistHandler();
  attachInfoButtonHandler();
  attachCommentButtonHandler();
  attachMoviesFilterHandlers();
  attachGamesHandlers();
  attachGameModalHandler();
  attachGameAdaptationHandler();
  attachTheaterHandlers();
  attachTvHandlers();
  attachServicesHandler();
  attachPersonClickHandler();
  attachMyListTabs();
  attachDiaryHandlers();
  attachPostMakerHandlers();
  attachHotTakesTabs();
  attachDoomsdayCountdown();
  attachHeroSlideshows();
  attachHomeHero();
  attachRoadHandler();
  attachWireHandler();
  attachDatesHandler();
  attachPickOneHandler();
  fillPosterWall();
  syncBookmarkButtons();

  // Home's banner promises the road, so land on it rather than the hero above.
  if (jumpToRoad && st === state.Marvel) {
    jumpToRoad = false;
    document.querySelector("#mvRoadTitle")?.scrollIntoView();
  }
  // Same for Home's "See all dates".
  if (jumpToDates && st === state.Theaters) {
    jumpToDates = false;
    document.querySelector("#comingUp")?.scrollIntoView();
  }
}

// Crossfades every hero slideshow on the page — the Doomsday banner and each
// phase banner. Where a slide names a film, the banner's title and buttons
// follow it, so acting on the banner always acts on what's showing.
// Paused for reduced-motion users; cleared on each render so nothing ticks
// against a detached node.
let slideshowTimers = [];
function attachHeroSlideshows() {
  slideshowTimers.forEach(clearInterval);
  slideshowTimers = [];

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  document.querySelectorAll("[data-slideshow]").forEach((wrap, index) => {
    const slides = [...wrap.querySelectorAll(".doom-hero-slide")];
    if (slides.length < 2) return;

    const banner = wrap.closest("section");
    const titleEl = banner && banner.querySelector("[data-slide-title]");
    const targets = banner ? [...banner.querySelectorAll("[data-slide-target]")] : [];

    let i = 0;
    const advance = () => {
      slides[i].classList.remove("is-active");
      i = (i + 1) % slides.length;
      const slide = slides[i];
      slide.classList.add("is-active");

      if (titleEl && slide.dataset.title) titleEl.textContent = slide.dataset.title;
      if (slide.dataset.movieId) {
        targets.forEach(btn => {
          btn.dataset.id = slide.dataset.movieId;
          if (btn.dataset.infoId) btn.dataset.infoId = slide.dataset.movieId;
        });
      }
    };

    // Stagger each banner so the page doesn't flip every image in unison.
    const start = setTimeout(() => {
      advance();
      slideshowTimers.push(setInterval(advance, 5000));
    }, index * 900);
    slideshowTimers.push(start);
  });
}

// Home's featured films: tap a picture to choose, or it moves on every 8
// seconds. It stops for good once someone chooses, and never moves by itself
// for people who ask for less motion.
let heroTimer = null;
function attachHomeHero() {
  clearInterval(heroTimer);
  const hero = document.querySelector("#homeHero");
  if (!hero) return;
  const slides = [...hero.querySelectorAll("[data-hero-slide]")];
  const picks = [...hero.querySelectorAll("[data-hero-pick]")];
  let current = 0;

  const show = async i => {
    const img = slides[i].querySelector("img");
    img.loading = "eager";
    await img.decode().catch(() => {});
    slides.forEach((s, n) => (s.hidden = n !== i));
    picks.forEach((p, n) => {
      p.classList.toggle("is-on", n === i);
      p.setAttribute("aria-pressed", String(n === i));
    });
    current = i;
  };

  picks.forEach((p, i) =>
    p.addEventListener("click", () => {
      clearInterval(heroTimer);
      show(i);
    })
  );

  if (slides.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  heroTimer = setInterval(() => {
    if (document.hidden || hero.matches(":hover, :focus-within")) return;
    show((current + 1) % slides.length);
  }, 8000);
}

// News sections: reveal a covered headline, the spoiler switch, topics, more.
function attachWireHandler() {
  if (document.__wireBound) return;
  document.__wireBound = true;
  document.addEventListener("click", e => {
    if (handleWireClick(e.target, { setHidden: setSpoilersHidden })) e.preventDefault();
  });
}

// "Add date" saves a small calendar file; "Show more dates" unfolds the list.
let jumpToDates = false;
function attachDatesHandler() {
  if (document.__datesBound) return;
  document.__datesBound = true;

  document.addEventListener(
    "click",
    e => {
      const newTab = e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0;
      if (!newTab && e.target.closest("[data-to-dates]")) jumpToDates = true;
    },
    true
  );

  document.addEventListener("click", e => {
    const more = e.target.closest("[data-soon-more]");
    if (more) {
      const hidden = [...more.closest("section").querySelectorAll(".soon__row[hidden]")];
      hidden.forEach(row => (row.hidden = false));
      more.remove();
      hidden[0]?.querySelector("button")?.focus();
      return;
    }

    const btn = e.target.closest("[data-ics]");
    if (!btn) return;
    let item;
    try {
      item = JSON.parse(btn.dataset.ics);
    } catch {
      return;
    }
    saveFile(`${item.title.replace(/[^\p{L}\p{N} ]/gu, "").trim() || "release"}.ics`, toIcs([item]), "text/calendar");
    showToast(`Calendar file saved. Open it to add ${item.title}.`, "success", 4000);
  });
}

// My List: open a random title out of the ones showing.
function attachPickOneHandler() {
  if (document.__pickBound) return;
  document.__pickBound = true;
  let last = null;
  document.addEventListener("click", e => {
    if (!e.target.closest("[data-pick-one]")) return;
    const items = shownItems(state.MyList);
    const key = i => `${typeOf(i)}:${i.id}`;
    const choices = items.length > 1 ? items.filter(i => key(i) !== last) : items;
    if (!choices.length) return showToast("Nothing to pick from with those filters.", "info");
    const one = choices[Math.floor(Math.random() * choices.length)];
    last = key(one);
    openTitle(typeOf(one), one.id);
  });
}

// Pages without a film of their own open on this week's trending posters.
async function fillPosterWall() {
  const wall = document.querySelector("[data-wall]");
  if (!wall) return;
  if (!state.Home.trending.length) state.Home.trending = await fetchTrending();
  const posters = state.Home.trending.filter(m => m.poster_path).map(m => posterUrl(m.poster_path));
  wall.innerHTML = wallPictures(posters);
}

// Saved titles can outlive their poster's address on TMDB.
document.addEventListener("error", e => e.target.tagName === "IMG" && e.target.classList.add("is-gone"), true);

// The server sleeps between visits. Say so instead of leaving a blank wait.
window.addEventListener("api:slow", e => {
  let bar = document.querySelector("#wakeNote");
  if (!bar) {
    bar = document.createElement("p");
    bar.id = "wakeNote";
    bar.setAttribute("role", "status");
    document.body.appendChild(bar);
  }
  bar.textContent = e.detail ? "Waking up the server. The first visit can take up to a minute." : "";
  bar.hidden = !e.detail;
});

// Doomsday countdown — the view renders correct digits at paint, this just
// keeps them moving. The interval is cleared on the next render so navigating
// away doesn't leave it ticking against a detached node.
let countdownTimer = null;
function attachDoomsdayCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }

  const el = document.querySelector("[data-countdown]");
  if (!el) return;

  const target = new Date(`${el.dataset.countdown}T00:00:00`);
  const pad = n => String(n).padStart(2, "0");
  const slot = key => el.querySelector(`[data-cd="${key}"]`);

  const tick = () => {
    const diff = target - new Date();
    if (diff <= 0) {
      clearInterval(countdownTimer);
      countdownTimer = null;
      el.textContent = "Out now";
      return;
    }
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    if (slot("days")) slot("days").textContent = d;
    if (slot("hours")) slot("hours").textContent = pad(h);
    if (slot("mins")) slot("mins").textContent = pad(m);
    if (slot("secs")) slot("secs").textContent = pad(s);
  };

  tick();
  countdownTimer = setInterval(tick, 1000);
}

// The router's `before` hook awaits every fetch before it lets a view render,
// so a slow route (Marvel is the worst) used to leave #root
// completely empty — a blank white page, not a slow one. Paint the chrome plus
// a shimmer grid straight away so navigation always feels instant.
function paintRouteSkeleton(st) {
  const root = document.querySelector("#root");
  if (!root) return;

  root.innerHTML = `
    ${Header(st)}
    <main class="page" aria-busy="true">
      <div class="page-head"><div class="page-head__in"><div class="skeleton wait-title"></div><div class="skeleton wait-line"></div></div></div>
      <section class="band"><div class="tiles">${skeletonCards(12)}</div></section>
    </main>
    ${Footer(st)}
  `;

  // Only the chrome is interactive while loading — nav, menu, search.
  router.updatePageLinks();
  attachTopBar();
  attachScrollAwareNav();
  attachSearchHandlers();
}

// Views that fetch on navigation, mapped to the store the skeleton borrows its
// header/footer state from. Skipped once a store already holds data so
// revisiting a page doesn't flash a skeleton over content we can still show.
const SKELETON_ROUTES = {
  home: () => [state.Home, state.Home.trending],
  movies: () => [state.Movies, state.Movies.results],
  marvel: () => [state.Marvel, state.Marvel.marvel],
  tv: () => [state.Tv, state.Tv.popular],
  theaters: () => [state.Theaters, state.Theaters.results]
};

function maybePaintSkeleton(view) {
  const entry = SKELETON_ROUTES[view];
  if (!entry) return;
  const [store, data] = entry();
  if (!data || !data.length) paintRouteSkeleton(store);
}

// Render inline status text inside an auth form (#authMsg is the <p> in the view).
function setAuthMsg(text, kind = "error") {
  const el = document.querySelector("#authMsg");
  if (!el) return;
  el.textContent = text || "";
  el.classList.remove("auth-msg--error", "auth-msg--success");
  if (text) el.classList.add(`auth-msg--${kind}`);
}

function setAuthSubmitting(form, submitting, labelWhenIdle) {
  const btn = form?.querySelector("button[type='submit']");
  if (!btn) return;
  btn.disabled = submitting;
  btn.textContent = submitting ? "Please wait…" : labelWhenIdle;
}

// auth handlers
// signup
function attachSignupHandler() {
  const form = document.querySelector("#signupForm");
  if (!form) return;

  form.addEventListener("submit", async event => {
    event.preventDefault();
    setAuthMsg("");

    const username = document.querySelector("#username").value.trim();
    const email = document.querySelector("#email").value.trim();
    const password = document.querySelector("#password").value;

    if (!username || !email || !password) {
      setAuthMsg("All fields are required.");
      return;
    }
    if (password.length < 6) {
      setAuthMsg("Password must be at least 6 characters.");
      return;
    }

    setAuthSubmitting(form, true, "Sign Up");
    try {
      const res = await fetch(`${API_BASE}/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email, password })
      });

      const data = await res.json();

      if (!res.ok) {
        setAuthMsg(data.message || "Signup failed. Try a different username or email.");
        return;
      }

      // Auto-login right after signup instead of making someone type the
      // same password twice in a row — the extra manual login step was
      // confusing, unexplained friction for no real benefit.
      const loginRes = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loginId: username, password })
      });
      const loginData = await loginRes.json();
      if (loginRes.ok) {
        localStorage.setItem("token", loginData.token);
        setAuthMsg("Account created! Welcome to Cinemetrics.", "success");
        setTimeout(() => router.navigate("/"), 800);
      } else {
        setAuthMsg("Account created! Please log in.", "success");
        setTimeout(() => router.navigate("/login"), 900);
      }
    } catch (err) {
      console.error("SIGNUP ERROR:", err);
      setAuthMsg("Network error. Please try again.");
    } finally {
      setAuthSubmitting(form, false, "Sign Up");
    }
  });
}

// login
function attachLoginHandler() {
  const form = document.querySelector("#loginForm");
  if (!form) return;

  form.addEventListener("submit", async event => {
    event.preventDefault();
    setAuthMsg("");

    const loginId = document.querySelector("#loginId").value.trim();
    const password = document.querySelector("#password").value;

    if (!loginId || !password) {
      setAuthMsg("Enter your username/email and password.");
      return;
    }

    setAuthSubmitting(form, true, "Login");
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loginId, password })
      });

      const data = await res.json();

      if (!res.ok) {
        setAuthMsg(data.message || "Invalid credentials.");
        return;
      }

      localStorage.setItem("token", data.token);
      setAuthMsg("Welcome back! Redirecting…", "success");
      setTimeout(() => router.navigate("/"), 600);
    } catch (err) {
      console.error("LOGIN ERROR:", err);
      setAuthMsg("Network error. Please try again.");
    } finally {
      setAuthSubmitting(form, false, "Login");
    }
  });
}

// logout
function attachLogout() {
  const btn = document.querySelector("#logoutBtn");
  if (!btn) return;

  btn.addEventListener("click", () => {
    localStorage.removeItem("token");
    // navigate() alone doesn't re-render the header when the route doesn't
    // change (e.g. logging out while already on "/") — the nav kept
    // showing "Welcome, <user>! / Logout" until a manual refresh, making
    // logout look like it silently failed.
    router.navigate("/");
    render(state.Home);
  });
}

function attachAuthHandlers() {
  attachSignupHandler();
  attachLoginHandler();
}

// The top bar's menu and search panel. The bar is rebuilt on every page, so
// these listen on the document, once.
function setPanel(btnId, panelId, open) {
  const btn = document.querySelector(btnId);
  const panel = document.querySelector(panelId);
  if (!btn || !panel) return;
  panel.classList.toggle("open", open);
  btn.setAttribute("aria-expanded", String(open));
}

function attachTopBar() {
  if (document.__topBarBound) return;
  document.__topBarBound = true;
  const isOpen = id => Boolean(document.querySelector(`${id}.open`));

  document.addEventListener("click", e => {
    if (e.target.closest("#menu-icon")) {
      const open = !isOpen("#nav-links");
      setPanel("#searchToggle", "#navSearchBox", false);
      setPanel("#menu-icon", "#nav-links", open);
    } else if (e.target.closest("#searchToggle")) {
      const open = !isOpen("#navSearchBox");
      setPanel("#menu-icon", "#nav-links", false);
      setPanel("#searchToggle", "#navSearchBox", open);
      if (open) document.querySelector("#navSearch").focus();
    } else if (!e.target.closest("#nav-links") || e.target.closest("a")) {
      setPanel("#menu-icon", "#nav-links", false);
    }
    if (!e.target.closest(".nav-search")) closeSearch();
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && isOpen("#nav-links")) {
      setPanel("#menu-icon", "#nav-links", false);
      document.querySelector("#menu-icon").focus();
    }
    // "/" jumps to search from anywhere that isn't a text box.
    if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.target.closest?.("input, textarea, select")) {
      e.preventDefault();
      setPanel("#searchToggle", "#navSearchBox", true);
      document.querySelector("#navSearch")?.focus();
    }
  });
}

// Comments: submit + delete handlers (re-attached after each render).
function attachCommentHandlers() {
  const form = document.querySelector("#commentForm");
  const list = document.querySelector(".comment-list");
  const movieId = state.Comments?.movieId;

  // Posting requires login now (the server rejects it otherwise), so the
  // form only renders for a signed-in user — see components/Comments.js.
  if (form && movieId) {
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const msg = document.querySelector("#commentMsg");
      const text = document.querySelector("#text").value.trim();

      if (!text) {
        if (msg) {
          msg.textContent = "Comment can't be empty.";
          msg.classList.add("auth-msg--error");
        }
        return;
      }

      try {
        await postComment({ movieId: Number(movieId), text });
        state.Comments.comments = await fetchComments(movieId);
        render(state.Comments);
      } catch (err) {
        if (msg) {
          msg.textContent =
            err?.response?.status === 401
              ? "Your session expired — please log in again."
              : "Couldn't post comment. Please try again.";
          msg.classList.add("auth-msg--error");
        }
      }
    });
  }

  if (list && movieId) {
    list.addEventListener("click", async event => {
      const voteBtn = event.target.closest(".comment-vote");
      if (voteBtn) {
        if (voteBtn.disabled) return;
        const id = voteBtn.dataset.id;
        const type = voteBtn.dataset.vote;
        if (!id || !type) return;
        try {
          await voteComment(id, type);
          state.Comments.comments = await fetchComments(movieId);
          render(state.Comments);
        } catch {
          // Leave the button as-is on failure — nothing to roll back since
          // we never optimistically updated it.
        }
        return;
      }

      const btn = event.target.closest(".delete-comment");
      if (!btn) return;
      const id = btn.dataset.id;
      if (!id) return;

      btn.disabled = true;
      try {
        await deleteComment(id);
        state.Comments.comments = await fetchComments(movieId);
        render(state.Comments);
      } catch {
        btn.disabled = false;
      }
    });
  }
}

// Scroll-aware nav: adds .scrolled when page is scrolled past threshold.
// Also drives the top progress bar + back-to-top visibility.
function attachScrollAwareNav() {
  ensureChrome();
  const onScroll = () => {
    const y = window.scrollY;
    const h = document.documentElement.scrollHeight - window.innerHeight;
    document.querySelector("#scrollProgress").style.width = `${h > 0 ? Math.min(100, Math.max(0, (y / h) * 100)) : 0}%`;
    document.querySelector("#backToTop").classList.toggle("visible", y > 600);
  };
  onScroll();
  if (document.__scrollBound) return;
  document.__scrollBound = true;
  window.addEventListener("scroll", onScroll, { passive: true });
}

// Inject site-wide chrome (toast host, scroll progress bar, back-to-top,
// info modal) into <body> exactly once.
function ensureChrome() {
  if (document.querySelector("#scrollProgress")) return;

  const progress = document.createElement("div");
  progress.id = "scrollProgress";
  progress.setAttribute("aria-hidden", "true");
  document.body.appendChild(progress);

  const backToTop = document.createElement("button");
  backToTop.id = "backToTop";
  backToTop.type = "button";
  backToTop.setAttribute("aria-label", "Back to top");
  backToTop.innerHTML = '<i class="fa-solid fa-arrow-up"></i>';
  backToTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  document.body.appendChild(backToTop);

  const toastHost = document.createElement("div");
  toastHost.id = "toastHost";
  toastHost.setAttribute("aria-live", "polite");
  document.body.appendChild(toastHost);

  // Movie detail (Info) modal — lazy-populated on open.
  const infoModal = document.createElement("div");
  infoModal.id = "infoModal";
  infoModal.className = "info-modal hidden";
  infoModal.setAttribute("role", "dialog");
  infoModal.setAttribute("aria-modal", "true");
  infoModal.setAttribute("aria-label", "Movie details");
  infoModal.innerHTML = `
    <div class="info-modal-backdrop"></div>
    <div class="info-modal-sheet">
      <button class="info-modal-close" type="button" aria-label="Close" data-overlay-close>&times;</button>
      <div class="info-modal-body"><div class="info-modal-loading">Loading…</div></div>
    </div>
  `;
  document.body.appendChild(infoModal);

  infoModal.querySelector(".info-modal-backdrop").addEventListener("click", closeOverlay);
}

// -------- Toasts --------
function showToast(message, kind = "info", timeout = 2600) {
  ensureChrome();
  const host = document.querySelector("#toastHost");
  if (!host) return;
  const t = document.createElement("div");
  t.className = `toast toast--${kind}`;
  t.innerHTML = `
    <span class="toast-icon" aria-hidden="true">
      ${kind === "success" ? "✓" : kind === "error" ? "!" : "i"}
    </span>
    <span class="toast-msg"></span>
  `;
  t.querySelector(".toast-msg").textContent = message;
  host.appendChild(t);
  // Force reflow so the transition runs.
  requestAnimationFrame(() => t.classList.add("toast--show"));
  setTimeout(() => {
    t.classList.remove("toast--show");
    setTimeout(() => t.remove(), 300);
  }, timeout);
}

// -------- Watchlist bookmark delegation --------
function attachWatchlistHandler() {
  if (document.__watchlistBound) return;
  document.__watchlistBound = true;

  document.addEventListener("click", e => {
    const btn = e.target.closest(".card-bookmark");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();

    let movie;
    try {
      movie = JSON.parse(btn.dataset.movie || "null");
    } catch {
      movie = null;
    }
    if (!movie || movie.id == null) return;

    const result = toggleWatchlist(movie);
    if (result === "added") {
      btn.classList.add("card-bookmark--active");
      btn.querySelector("i").className = "fa-solid fa-bookmark";
      btn.setAttribute("aria-label", "Remove from My List");
      showToast(`"${movie.title}" added to My List`, "success");
    } else if (result === "removed") {
      btn.classList.remove("card-bookmark--active");
      btn.querySelector("i").className = "fa-regular fa-bookmark";
      btn.setAttribute("aria-label", "Add to My List");
      showToast("Removed from My List", "info");
    }
  });

  // When /my-list is showing and localStorage changes, re-render. With a title
  // open over it the address is the title's, so only the list is redrawn.
  window.addEventListener("watchlist:change", () => {
    if (location.pathname === "/my-list") render(state.MyList);
    else if (document.querySelector("#myListBody")) paintMyList();
    else return;
    loadWhereToWatch();
  });
}

// The diary: logging from a title, and the Diary and Stats tabs on My List.
function attachDiaryHandlers() {
  if (document.__diaryBound) return;
  document.__diaryBound = true;
  attachLog({ toast: showToast, repaint: () => document.querySelector("#myListBody") && paintMyList() });

  document.addEventListener("click", e => {
    const year = e.target.closest("[data-stats-year]");
    if (year) {
      state.MyList.year = year.dataset.statsYear;
      paintMyList();
      document.querySelector(`[data-stats-year="${state.MyList.year}"]`)?.focus();
    }
    if (e.target.closest("[data-diary-backup]")) {
      saveFile(`cinemetrics-backup-${isoDay(new Date())}.json`, toBackup(), "application/json");
      showToast("Backup saved. Keep it somewhere safe.", "success", 4000);
    }
    if (e.target.closest("[data-diary-letterboxd]")) {
      saveFile("cinemetrics-for-letterboxd.csv", toLetterboxd(listDiary()), "text/csv");
      showToast("File saved. Bring it in at letterboxd.com/import.", "success", 5000);
    }
  });

  document.addEventListener("change", async e => {
    const [file] = (e.target.matches("[data-diary-restore]") && e.target.files) || [];
    if (!file) return;
    const back = restoreBackup(await file.text());
    if (!back) return showToast("That isn't a Cinemetrics backup.", "error", 4000);
    const n = back.diary + back.list;
    showToast(n ? `Brought back ${back.diary} diary ${back.diary === 1 ? "entry" : "entries"} and ${back.list} saved ${back.list === 1 ? "title" : "titles"}.` : "Everything in that backup is already here.", "success", 5000);
  });
}

function attachPostMakerHandlers() {
  if (document.__postBound) return;
  document.__postBound = true;
  attachPostMaker(state.PostMaker, showToast);
}

// The facts behind This Week and the post maker, asked for once a visit.
async function loadThisWeek() {
  if (state.ThisWeek.saved) return;
  const saved = await fetchThisWeek();
  for (const page of [state.ThisWeek, state.PostMaker]) Object.assign(page, { saved, failed: !saved });
}

// -------- Road to Secret Wars --------
let jumpToRoad = false;

// Redraws only the tracker, so a tick doesn't rebuild the page. Phases stay as
// the visitor left them, except that finishing one unfolds the next.
function refreshRoad(focusSelector) {
  const el = document.querySelector("#roadTracker");
  if (!el) return;
  const road = readRoad();
  const { done, total, next } = roadProgress(road.route, road.seen);
  const nextPhase = next ? String(next.phase) : "";

  const phases = [...el.querySelectorAll(".rd-phase")];
  let open = null;
  if (phases.length) {
    open = phases.filter(d => d.open).map(d => d.dataset.phase);
    if (nextPhase && nextPhase !== el.dataset.nextPhase) open.push(nextPhase);
  }

  el.outerHTML = roadTracker(road, { region: viewerRegion(), open });
  document.querySelector(focusSelector)?.focus({ preventScroll: true });
  const live = document.querySelector("#roadLive");
  if (live) live.textContent = `${done} of ${total} watched.${next ? ` Next up: ${next.title}.` : ""}`;
}

function attachRoadHandler() {
  if (document.__roadBound) return;
  document.__roadBound = true;

  // Capture phase: Navigo stops link clicks from bubbling this far. Clicks that
  // open a new tab don't navigate this one, so they don't count.
  document.addEventListener(
    "click",
    e => {
      const newTab = e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0;
      if (!newTab && e.target.closest("[data-to-road]")) jumpToRoad = true;
    },
    true
  );

  document.addEventListener("click", e => {
    const btn = e.target.closest("#roadTracker button");
    if (!btn) return;
    const { roadKey, roadFrom, roadPhase, roadSet, roadRoute } = btn.dataset;

    if (roadKey) {
      toggleSeen(roadKey);
      refreshRoad(roadFrom === "next" ? ".rd-next-btn" : `.rd-stop [data-road-key="${roadKey}"]`);
    } else if (roadPhase) {
      const keys = roadTitles("all")
        .filter(t => String(t.phase) === roadPhase)
        .map(t => t.key);
      setSeen(keys, roadSet === "watched");
      refreshRoad(`[data-road-phase="${roadPhase}"]`);
    } else if (roadRoute) {
      setRoute(roadRoute);
      refreshRoad(`[data-road-route="${roadRoute}"]`);
    }
  });
}

// My List tabbed view — swap the visible panel without a route change.
function attachMyListTabs() {
  if (location.pathname !== "/my-list") return;
  const tabs = document.querySelectorAll(".mylist-tab");
  if (!tabs.length) return;
  tabs.forEach(btn => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.tab;
      const url = new URL(window.location.href);
      if (next === "list") url.searchParams.delete("tab");
      else url.searchParams.set("tab", next);
      window.history.replaceState({}, "", url.toString());
      render(state.MyList);
    });
  });
}

// null means the comment server didn't answer, which isn't the same as "nobody
// has commented yet".
async function loadThreads() {
  const threads = await fetchTopThreads(state.HotTakes.audience);
  state.HotTakes.failed = threads === null;
  state.HotTakes.threads = threads || [];
}

// Hot Takes / Character Chaos tab switch — same URL-query pattern as My
// List's tabs, so the two audiences are shareable/bookmarkable links
// (?audience=character) rather than only reachable by clicking.
function attachHotTakesTabs() {
  if (location.pathname !== "/hot-takes") return;
  const tabs = document.querySelectorAll(".hot-takes-tab");
  if (!tabs.length) return;
  tabs.forEach(btn => {
    btn.addEventListener("click", async () => {
      const next = btn.dataset.audience === "character" ? "character" : "human";
      if (state.HotTakes.audience === next) return;
      const url = new URL(window.location.href);
      if (next === "human") url.searchParams.delete("audience");
      else url.searchParams.set("audience", next);
      window.history.replaceState({}, "", url.toString());

      state.HotTakes.audience = next;
      state.HotTakes.loading = true;
      render(state.HotTakes);
      await loadThreads();
      state.HotTakes.loading = false;
      render(state.HotTakes);
    });
  });
}

// Reflect current watchlist state on any visible bookmark buttons.
function syncBookmarkButtons() {
  document.querySelectorAll(".card-bookmark").forEach(btn => {
    let movie;
    try {
      movie = JSON.parse(btn.dataset.movie || "null");
    } catch {
      movie = null;
    }
    if (!movie || movie.id == null) return;
    if (inWatchlist(movie.id, typeOf(movie))) {
      btn.classList.add("card-bookmark--active");
      const icon = btn.querySelector("i");
      if (icon) icon.className = "fa-solid fa-bookmark";
    }
  });
}

// -------- Movie detail (Info) modal --------
function openInfoModal(movieId) {
  ensureChrome();
  openOverlay({ kind: "movie", id: Number(movieId) });
}

const openTitle = (type, id) => {
  ensureChrome();
  openOverlay({ kind: type, id: Number(id) });
};

const infoSheet = {
  element: () => document.querySelector("#infoModal"),
  body: () => document.querySelector("#infoModal .info-modal-body"),
  // Whatever was asked for last wins, however slowly the first one loads.
  hide: () => {
    openGameKey = null;
    detailWanted.delete(infoSheet.body());
  }
};
const detailWanted = new WeakMap();

registerOverlay("movie", {
  element: infoSheet.element,
  hide: infoSheet.hide,
  url: view => `/movie/${view.id}`,
  show: view => showMovieDetails(infoSheet.body(), view.id)
});

registerOverlay("show", {
  element: infoSheet.element,
  hide: infoSheet.hide,
  url: view => `/show/${view.id}`,
  show: view => showTvDetails(infoSheet.body(), view.id)
});

const DETAIL_FAILED = `
  <div class="info-modal-loading">
    <p>Couldn't load this one. It may not exist, or the server may be waking up. Try again in a minute.</p>
  </div>`;

async function showTvDetails(body, id, { page = false } = {}) {
  const ask = Symbol(id);
  detailWanted.set(body, ask);
  body.innerHTML = `<div class="info-modal-loading">Loading…</div>`;
  const show = await fetchTvDetails(id);
  if (detailWanted.get(body) !== ask) return null;
  body.innerHTML = show ? showDetail(show, { heading: page ? "h1" : "h2" }) : DETAIL_FAILED;
  attachSaveButton(body);
  return show;
}

// "Add to My List" in a title's pop-up and on its own page.
function attachSaveButton(body) {
  const btn = body.querySelector(".info-save-btn");
  if (!btn) return;
  const item = JSON.parse(btn.dataset.movie);
  const paint = () => {
    const saved = inWatchlist(item.id, typeOf(item));
    btn.querySelector("i").className = `fa-${saved ? "solid" : "regular"} fa-bookmark`;
    btn.querySelector("span").textContent = saved ? "In My List" : "Add to My List";
    btn.classList.toggle("info-save-btn--saved", saved);
  };
  paint();
  // Logging a watch can take the title off the list, so follow the list itself.
  window.addEventListener("watchlist:change", function follow() {
    if (btn.isConnected) paint();
    else window.removeEventListener("watchlist:change", follow);
  });
  btn.addEventListener("click", () => {
    const added = toggleWatchlist(item) === "added";
    showToast(added ? `"${item.title}" added to My List` : "Removed from My List", added ? "success" : "info");
  });
}

// Fills the pop-up, or the movie's own page, with everything about one movie.
async function showMovieDetails(body, movieId, { page = false } = {}) {
  const ask = Symbol(movieId);
  detailWanted.set(body, ask);
  body.innerHTML = `<div class="info-modal-loading">Loading…</div>`;
  body.scrollTop = 0;

  const modalCurrentUser = getCurrentUser();
  // Cinemetrics' own rating and watched state is kept apart from TMDB's score.
  // Signed-out visitors just see the community number.
  const [data, modalComments, myMedia, communityRating] = await Promise.all([
    fetchMovieDetails(movieId),
    fetchComments(movieId),
    modalCurrentUser ? fetchUserMedia(movieId) : { rating: null, watched: false, watchlisted: false },
    fetchCommunityRating(movieId)
  ]);
  if (detailWanted.get(body) !== ask) return null;
  if (!data) {
    body.innerHTML = DETAIL_FAILED;
    return null;
  }

  const escapeHtml = v =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const runtime = data.runtime
    ? `${Math.floor(data.runtime / 60)}h ${data.runtime % 60}m`
    : "";
  const year = (data.release_date || "").slice(0, 4);
  const rating =
    typeof data.vote_average === "number" && data.vote_average > 0
      ? data.vote_average.toFixed(1)
      : null;

  const genres = (data.genres || [])
    .map(g => `<span class="info-chip">${escapeHtml(g)}</span>`)
    .join("");

  const cast = (data.cast || [])
    .map(
      c => `
    <button type="button" class="info-cast-card" data-person-id="${c.id}">
      ${
        c.profile_path
          ? `<img src="https://image.tmdb.org/t/p/w185${escapeHtml(c.profile_path)}" alt="" loading="lazy" />`
          : `<span class="info-cast-placeholder" aria-hidden="true"></span>`
      }
      <span class="info-cast-name">${escapeHtml(c.name)}</span>
      <span class="info-cast-character">${escapeHtml(c.character || "")}</span>
    </button>
  `
    )
    .join("");

  // Same card shape as the cast, so the two rows read as one system. Clicking
  // a crew member opens the person modal via the existing delegated handler.
  const crew = (data.crew || [])
    .map(
      c => `
    <button type="button" class="info-cast-card" data-person-id="${c.id}">
      ${
        c.profile_path
          ? `<img src="https://image.tmdb.org/t/p/w185${escapeHtml(c.profile_path)}" alt="" loading="lazy" />`
          : `<span class="info-cast-placeholder" aria-hidden="true"></span>`
      }
      <span class="info-cast-name">${escapeHtml(c.name)}</span>
      <span class="info-cast-character">${escapeHtml(c.job || "")}</span>
    </button>
  `
    )
    .join("");

  const providers = data.watchProviders || {};
  const renderProviders = (list, label) =>
    list && list.length
      ? `
        <div class="info-provider-row">
          <span class="info-provider-label">${label}</span>
          <div class="info-provider-logos">
            ${list
              .map(
                p => `
                  <span class="info-provider" title="${escapeHtml(p.name)}">
                    ${
                      p.logo
                        ? `<img src="${escapeHtml(p.logo)}" alt="${escapeHtml(p.name)}" />`
                        : escapeHtml(p.name)
                    }
                  </span>
                `
              )
              .join("")}
          </div>
        </div>
      `
      : "";

  const providersHtml =
    renderProviders(providers.stream, "Stream") +
    renderProviders(providers.rent, "Rent") +
    renderProviders(providers.buy, "Buy");

  // Written reviews, Metacritic-style: score chip, author, then the take.
  const reviewsHtml = (data.reviews || []).length
    ? `
      <div class="info-reviews">
        <h3>Reviews <span class="info-reviews-count">${data.review_count} total</span></h3>
        <div class="info-reviews-list">
          ${data.reviews
            .map(r => {
              const score = typeof r.rating === "number" ? r.rating : null;
              // Metacritic's banding: 0-4 negative, 5-6 mixed, 7-10 favourable.
              const band = score === null ? "none" : score >= 7 ? "good" : score >= 5 ? "mixed" : "bad";
              const when = r.created_at
                ? new Date(r.created_at).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric"
                  })
                : "";
              const text = String(r.content || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
              const clipped = text.length > 320 ? `${text.slice(0, 319)}…` : text;
              return `
                <article class="info-review">
                  <div class="info-review-head">
                    <span class="info-review-score" data-band="${band}">${
                      score === null ? "–" : score * 10
                    }</span>
                    <div>
                      <span class="info-review-author">${escapeHtml(r.author)}</span>
                      ${when ? `<span class="info-review-date">${when}</span>` : ""}
                    </div>
                  </div>
                  <p class="info-review-text">${escapeHtml(clipped)}</p>
                  ${
                    r.url
                      ? `<a class="info-review-link" href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">Read the full review</a>`
                      : ""
                  }
                </article>`;
            })
            .join("")}
        </div>
      </div>`
    : "";

  const similar = (data.similar || [])
    .map(m => {
      const sYear = (m.release_date || "").slice(0, 4);
      const sRating =
        typeof m.vote_average === "number" && m.vote_average > 0
          ? m.vote_average.toFixed(1)
          : null;
      const art = m.backdrop_path
        ? `https://image.tmdb.org/t/p/w500${escapeHtml(m.backdrop_path)}`
        : `https://image.tmdb.org/t/p/w500${escapeHtml(m.poster_path)}`;
      return `
    <button class="info-similar-card" data-movie-id="${m.id}" type="button" aria-label="More info on ${escapeHtml(m.title)}">
      <span class="info-similar-art">
        <img src="${art}" alt="${escapeHtml(m.title)}" loading="lazy" />
        <span class="info-similar-play"><i class="fa-solid fa-play"></i></span>
      </span>
      <span class="info-similar-body">
        <span class="info-similar-title">${escapeHtml(m.title)}</span>
        <span class="info-similar-meta">
          ${sYear ? `<span>${sYear}</span>` : ""}
          ${sRating ? `<b class="num">${sRating}</b>` : ""}
        </span>
      </span>
    </button>
  `;
    })
    .join("");

  const sub = page ? "h2" : "h3"; // section headings sit one level under the title
  body.innerHTML = `
    ${
      data.backdrop_path
        ? `<div class="info-backdrop" style="background-image: url('https://image.tmdb.org/t/p/w1280${escapeHtml(data.backdrop_path)}')"></div>`
        : `<div class="info-backdrop info-backdrop--placeholder"></div>`
    }
    <div class="info-content">
      <div class="info-poster">
        ${
          data.poster_path
            ? `<img src="https://image.tmdb.org/t/p/w500${escapeHtml(data.poster_path)}" alt="${escapeHtml(data.title)} Poster" />`
            : ""
        }
      </div>
      <div class="info-main">
        <${page ? "h1" : "h2"} class="info-title">${escapeHtml(data.title)}</${page ? "h1" : "h2"}>
        ${data.tagline ? `<p class="info-tagline">${escapeHtml(data.tagline)}</p>` : ""}
        <div class="info-meta">
          ${year ? `<span>${year}</span>` : ""}
          ${data.certification ? `<span class="info-cert">${escapeHtml(data.certification)}</span>` : ""}
          ${runtime ? `<span>${runtime}</span>` : ""}
          ${
            rating
              ? `<span><b class="num">${rating}</b>${
                  data.vote_count ? ` <span class="info-votes">(${formatVotes(data.vote_count)})</span>` : ""
                }</span>`
              : ""
          }
          ${data.director ? `<span>Directed by ${escapeHtml(data.director.name)}</span>` : ""}
          ${
            data.writers && data.writers.length
              ? `<span>Written by ${data.writers
                  .map(w => escapeHtml(w.name))
                  .join(", ")}</span>`
              : ""
          }
        </div>
        ${genres ? `<div class="info-chips">${genres}</div>` : ""}
        ${
          data.keywords && data.keywords.length
            ? `<div class="info-keywords">${data.keywords
                .map(k => `<span class="info-keyword">${escapeHtml(k)}</span>`)
                .join("")}</div>`
            : ""
        }
        ${data.overview ? `<p class="info-overview">${escapeHtml(data.overview)}</p>` : ""}

        <div class="info-cta">
          <button class="btn btn--main trailer-btn" type="button" data-id="${data.id}" data-title="${escapeHtml(data.title)}"><i class="fa-solid fa-play" aria-hidden="true"></i> Watch trailer</button>
          ${saveButton(data)}
          ${
            data.homepage || data.imdb_id
              ? `<a class="btn" href="${
                  data.imdb_id
                    ? `https://www.imdb.com/title/${escapeHtml(data.imdb_id)}`
                    : escapeHtml(data.homepage)
                }" target="_blank" rel="noopener noreferrer">
                  <i class="fa-brands fa-imdb" aria-hidden="true"></i> More on IMDb
                </a>`
              : ""
          }
          <button type="button" class="btn" data-share="/movie/${data.id}" data-share-title="${escapeHtml(data.title)}"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i> Share</button>
          ${logBox(data)}
        </div>

        <div class="info-providers">
          <${sub}>Where to watch</${sub}>
          ${providersHtml || `<p class="sec-note">Not on a US streaming or rental service yet.</p>`}
          ${providersHtml && providers.link ? `<a class="link info-providers-link" href="${escapeHtml(providers.link)}" target="_blank" rel="noopener noreferrer">See prices and links</a>` : ""}
        </div>

        <!-- Cinemetrics' own community score + a signed-in user's personal
             rating/watched state — deliberately separate from TMDB's score
             above, not blended with it. -->
        <div class="info-user-media">
          <p class="info-community-rating">
            ${
              communityRating.average != null
                ? `<span class="info-community-score">${communityRating.average}</span> <span class="info-community-count">Cinemetrics users (${communityRating.count})</span>`
                : communityRating.count > 0
                ? `<span class="info-community-empty">${communityRating.count} rating${communityRating.count === 1 ? "" : "s"} so far, not enough yet for an average</span>`
                : `<span class="info-community-empty">No ratings from Cinemetrics visitors yet</span>`
            }
          </p>
          ${
            modalCurrentUser
              ? `
            <div class="info-rate-row" data-movie-id="${data.id}">
              <span class="info-rate-label">Your rating</span>
              <div class="info-rate-stars" role="group" aria-label="Rate this movie">
                ${Array.from({ length: 10 }, (_, i) => i + 1)
                  .map(
                    n => `
                  <button
                    type="button"
                    class="info-rate-star${myMedia.rating && n <= myMedia.rating ? " info-rate-star--active" : ""}"
                    data-rate="${n}"
                    aria-label="Rate ${n} out of 10"
                  >${n}</button>`
                  )
                  .join("")}
              </div>
              <button
                type="button"
                class="btn btn--small info-watched-btn${myMedia.watched ? " info-watched-btn--active" : ""}"
                data-watched-toggle
              >
                <i class="fa-solid fa-eye"></i>
                <span>${myMedia.watched ? "Watched" : "Mark watched"}</span>
              </button>
            </div>
          `
              : `<p class="info-rate-login-hint">Log in to add your rating to the site's score.</p>`
          }
        </div>

        ${reviewsHtml}
      </div>
    </div>

    ${cast ? `<div class="info-section"><${sub}>Cast</${sub}><div class="info-cast">${cast}</div></div>` : ""}
    ${crew ? `<div class="info-section"><${sub}>Director, writers and producers</${sub}><div class="info-cast">${crew}</div></div>` : ""}
    ${similar ? `<div class="info-section"><${sub}>If you liked this</${sub}><div class="info-similar">${similar}</div></div>` : ""}

    <div class="info-section info-comments" data-movie-id="${data.id}">
      ${CommentsComponent({ comments: modalComments, currentUser: modalCurrentUser })}
    </div>
  `;

  attachModalCommentHandlers(body, data.id);

  attachSaveButton(body);

  // Clicking a similar card opens its own detail modal.
  body.querySelectorAll(".info-similar-card, .info-btn-inline").forEach(el => {
    el.addEventListener("click", e => {
      e.preventDefault();
      const id = el.dataset.id || el.dataset.movieId;
      if (id) openInfoModal(id);
    });
  });

  // Cinemetrics' own rating (1-10) and watched toggle — only rendered when
  // logged in, so these elements simply don't exist for a logged-out visitor.
  const rateRow = body.querySelector(".info-rate-row");
  if (rateRow) {
    rateRow.querySelectorAll(".info-rate-star").forEach(star => {
      star.addEventListener("click", async () => {
        const rating = Number(star.dataset.rate);
        rateRow.querySelectorAll(".info-rate-star").forEach(s => {
          s.classList.toggle("info-rate-star--active", Number(s.dataset.rate) <= rating);
        });
        const saved = await saveUserMedia(data.id, { rating });
        if (saved) showToast(`Rated ${rating}/10`, "success");
      });
    });

    const watchedBtn = rateRow.querySelector("[data-watched-toggle]");
    if (watchedBtn) {
      watchedBtn.addEventListener("click", async () => {
        const nextWatched = !watchedBtn.classList.contains("info-watched-btn--active");
        watchedBtn.classList.toggle("info-watched-btn--active", nextWatched);
        watchedBtn.querySelector("span").textContent = nextWatched ? "Watched" : "Mark watched";
        const saved = await saveUserMedia(data.id, { watched: nextWatched });
        if (saved) showToast(nextWatched ? "Marked as watched" : "Removed from watched", "info");
      });
    }
  }

  return data;
}

// Comments embedded in the info modal — separate from attachCommentHandlers
// (the standalone /comments/:id page), which calls the global render() on
// success. Doing that here would blow away the whole #root tree and close
// the modal out from under the user, so this re-renders only the modal's
// own comment section instead.
function attachModalCommentHandlers(body, movieId) {
  const container = body.querySelector(".info-comments");
  if (!container) return;

  const refresh = async () => {
    const comments = await fetchComments(movieId);
    container.innerHTML = CommentsComponent({ comments, currentUser: getCurrentUser() });
    attachModalCommentHandlers(body, movieId);
  };

  const form = container.querySelector("#commentForm");
  if (form) {
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const msg = form.querySelector("#commentMsg");
      const text = form.querySelector("#text").value.trim();
      if (!text) {
        if (msg) {
          msg.textContent = "Comment can't be empty.";
          msg.classList.add("auth-msg--error");
        }
        return;
      }
      try {
        await postComment({ movieId: Number(movieId), text });
        await refresh();
      } catch (err) {
        if (msg) {
          msg.textContent =
            err?.response?.status === 401
              ? "Your session expired — please log in again."
              : "Couldn't post comment. Please try again.";
          msg.classList.add("auth-msg--error");
        }
      }
    });
  }

  const list = container.querySelector(".comment-list");
  if (list) {
    list.addEventListener("click", async event => {
      const voteBtn = event.target.closest(".comment-vote");
      if (voteBtn) {
        if (voteBtn.disabled) return;
        const id = voteBtn.dataset.id;
        const type = voteBtn.dataset.vote;
        if (!id || !type) return;
        try {
          await voteComment(id, type);
          await refresh();
        } catch {
          // Nothing optimistic to roll back.
        }
        return;
      }

      const btn = event.target.closest(".delete-comment");
      if (!btn) return;
      const id = btn.dataset.id;
      if (!id) return;
      btn.disabled = true;
      try {
        await deleteComment(id);
        await refresh();
      } catch {
        btn.disabled = false;
      }
    });
  }
}

// Which game the modal is showing, so a slow news fetch can't draw over
// something opened since.
let openGameKey = null;

// Opens the same #infoModal shell with game content instead of movie content.
// Headlines come from state.Games.news, which /games has already loaded. Home
// hasn't, so the first game opened there fetches it.
function openGameModal(key) {
  ensureChrome();
  openOverlay({ kind: "game", key });
}

registerOverlay("game", {
  element: infoSheet.element,
  hide: infoSheet.hide,
  show: view => showGameDetails(view.key)
});

async function showGameDetails(key) {
  const modal = document.querySelector("#infoModal");
  const body = modal?.querySelector(".info-modal-body");
  if (!modal || !body) return;

  const games = state.Games;
  const needsNews = !games.news.length && !games.newsLoading;
  if (needsNews) games.newsLoading = true;
  openGameKey = key;
  body.innerHTML = gameModalContent(key, games);
  if (!needsNews) return;

  try {
    games.news = await fetchNewsTab("gaming");
    games.newsFetchedAt = Date.now();
  } catch {
    // Still empty, and the modal says so.
  } finally {
    games.newsLoading = false;
  }
  if (openGameKey) body.innerHTML = gameModalContent(openGameKey, games);
}

function openShowModal(id) {
  ensureChrome();
  openOverlay({ kind: "show", id: Number(id) });
}

// Phones get the share sheet. Everywhere else the link is copied.
async function shareLink(path, title) {
  const url = new URL(path, window.location.origin).href;
  if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
    navigator.share({ title: `${title} on Cinemetrics`, url }).catch(() => {});
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    showToast("Link copied", "success");
  } catch {
    showToast(url, "info", 8000);
  }
}

// A movie or show opened from a link, on a page of its own.
async function renderDetailPage(kind, id) {
  state.Detail.header = kind === "show" ? "Show" : "Movie";
  await render(state.Detail);
  const body = document.querySelector("#detailPage");
  const found = await (kind === "show" ? showTvDetails : showMovieDetails)(body, id, { page: true });
  if (!body.isConnected) return;
  if (!found) {
    setRobotsMeta(true);
    return;
  }
  const year = (found.release_date || found.first_air_date || "").slice(0, 4);
  document.title = `${found.title || found.name}${year ? ` (${year})` : ""} | Cinemetrics`;
}

function attachInfoButtonHandler() {
  if (document.__infoBound) return;
  document.__infoBound = true;
  document.addEventListener("click", e => {
    const btn = e.target.closest(".info-btn");
    const show = e.target.closest("[data-show-id]");
    if (btn || show) {
      // Posters are links, so a new tab still works the usual ways.
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      if (btn) openInfoModal(btn.dataset.id);
      else openShowModal(show.dataset.showId);
      return;
    }
    const share = e.target.closest("[data-share]");
    if (share) {
      shareLink(share.dataset.share, share.dataset.shareTitle);
      return;
    }
    const posterHit = e.target.closest("[data-info-id]");
    if (posterHit && !e.target.closest(".card-bookmark, .trailer-btn, .info-btn, .comment-btn")) {
      e.preventDefault();
      e.stopPropagation();
      const id = posterHit.dataset.infoId;
      if (id) openInfoModal(id);
    }
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const el = e.target.closest("[data-info-id]");
    if (!el || el.tagName === "BUTTON") return;
    e.preventDefault();
    const id = el.dataset.infoId;
    if (id) openInfoModal(id);
  });
}

// Comment button on movie cards — opens that movie's comments page. Was
// pure dead markup before: nothing in the codebase ever listened for it.
function attachCommentButtonHandler() {
  if (document.__commentBtnBound) return;
  document.__commentBtnBound = true;
  document.addEventListener("click", e => {
    const btn = e.target.closest(".comment-btn");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const id = btn.dataset.movieid;
    if (id) router.navigate(`/comments/${id}`);
  });
}

// -------- Search (debounced live dropdown) --------
let searchDebounceId = null;
let searchActiveIndex = -1;

function closeSearch() {
  const input = document.querySelector("#navSearch");
  const list = document.querySelector("#navSearchResults");
  if (!input || !list) return;
  clearTimeout(searchDebounceId);
  list.classList.remove("open");
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
  searchActiveIndex = -1;
}

function searchOptions(items) {
  if (items === null) return `<p class="search-empty">Search isn't answering right now. Try again in a minute.</p>`;
  if (!items.length) return `<p class="search-empty">Nothing matches that. Check the spelling.</p>`;
  return items
    .map(
      (m, i) => `
      <a class="search-item" role="option" aria-selected="false" id="search-option-${i}" tabindex="-1" href="/${typeOf(m)}/${Number(m.id)}" data-id="${Number(m.id)}" data-type="${typeOf(m)}">
        ${
          m.poster_path
            ? `<img src="https://image.tmdb.org/t/p/w92${esc(m.poster_path)}" alt="" loading="lazy" />`
            : `<span class="search-thumb is-missing"></span>`
        }
        <span class="search-item-body">
          <span class="search-item-title">${esc(m.title)}</span>
          <span class="search-item-meta">${typeOf(m) === "show" ? "TV show " : ""}${esc((m.release_date || "").slice(0, 4))} ${
            typeof m.vote_average === "number" && m.vote_average > 0 ? `<b class="num">${m.vote_average.toFixed(1)}</b>` : ""
          }</span>
        </span>
      </a>`
    )
    .join("");
}

function attachSearchHandlers() {
  const input = document.querySelector("#navSearch");
  const dropdown = document.querySelector("#navSearchResults");
  if (!input || !dropdown || input.__searchBound) return;
  input.__searchBound = true;

  const pick = option => {
    closeSearch();
    input.value = "";
    setPanel("#searchToggle", "#navSearchBox", false);
    openTitle(option.dataset.type, option.dataset.id);
  };

  input.addEventListener("input", () => {
    const q = input.value.trim();
    clearTimeout(searchDebounceId);
    if (q.length < 2) {
      closeSearch();
      return;
    }
    dropdown.innerHTML = `<p class="search-empty">Searching…</p>`;
    dropdown.classList.add("open");
    input.setAttribute("aria-expanded", "true");
    searchDebounceId = setTimeout(async () => {
      const found = await searchTitles(q);
      if (input.value.trim() !== q) return; // a newer search is on its way
      searchActiveIndex = -1;
      dropdown.innerHTML = searchOptions(found);
    }, 260);
  });

  input.addEventListener("keydown", e => {
    if (!dropdown.classList.contains("open")) return;
    const items = [...dropdown.querySelectorAll(".search-item")];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      searchActiveIndex = Math.max(0, Math.min(items.length - 1, searchActiveIndex + step));
      items.forEach((el, i) => {
        el.classList.toggle("active", i === searchActiveIndex);
        el.setAttribute("aria-selected", String(i === searchActiveIndex));
      });
      const active = items[searchActiveIndex];
      if (!active) return;
      input.setAttribute("aria-activedescendant", active.id);
      active.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      const option = items[Math.max(0, searchActiveIndex)];
      if (option) pick(option);
    } else if (e.key === "Escape") {
      closeSearch();
    }
  });

  dropdown.addEventListener("click", e => {
    const option = e.target.closest(".search-item");
    if (!option || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    pick(option);
  });
}

// -------- Movies filters (live, debounced) --------
let moviesDebounceId = null;

// "Trending now" reuses Home's already-fetched trending list instead of a
// discover call — it's a fixed TMDB feed, not something genre/year/rating
// filters apply to, so picking it just swaps the grid to that list.
// Bulk-fetches comment counts for a page's worth of cards in one request
// and writes `.commentCount` onto each item in place, so card templates can
// read it the same way they read vote_average/poster_path. Items without a
// numeric `.id` (shouldn't happen, but a bad API response could) are skipped
// rather than sent to the server as NaN.
async function attachCommentCounts(items) {
  if (!Array.isArray(items) || !items.length) return;
  const ids = items.map(m => m?.id).filter(id => typeof id === "number" && !Number.isNaN(id));
  if (!ids.length) return;
  const counts = await fetchCommentCounts(ids);
  items.forEach(m => {
    if (m && typeof m.id === "number") m.commentCount = counts[m.id] || 0;
  });
}

// Same batching pattern as attachCommentCounts, for the "where to watch"
// badge — writes `.availability` onto each item (same shape the hero badge
// already reads: {type, label, provider?, logo?}), left untouched when
// nothing is known rather than set to a falsy placeholder.
async function attachAvailability(items) {
  if (!Array.isArray(items) || !items.length) return;
  const ids = items.map(m => m?.id).filter(id => typeof id === "number" && !Number.isNaN(id));
  if (!ids.length) return;
  const availability = await fetchAvailability(ids);
  items.forEach(m => {
    if (m && typeof m.id === "number" && availability[m.id]) m.availability = asSeenBy(availability[m.id], myServices());
  });
}

// Same pattern, TV's own endpoint/namespace.
async function attachTvAvailability(items) {
  if (!Array.isArray(items) || !items.length) return;
  const ids = items.map(m => m?.id).filter(id => typeof id === "number" && !Number.isNaN(id));
  if (!ids.length) return;
  const availability = await fetchTvAvailability(ids);
  items.forEach(m => {
    if (m && typeof m.id === "number" && availability[m.id]) m.availability = asSeenBy(availability[m.id], myServices());
  });
}

async function loadMoviesResults(page = 1) {
  const m = state.Movies;
  const filtered = Boolean(m.selectedGenres.length || m.year || m.minRating || m.mine);
  const services = m.mine ? providerIds(myServices()) : [];
  let found;
  if (m.mine && !services.length) {
    found = { results: [], total_pages: 1 }; // the page asks them to pick one
  } else if (m.sort === "trending" && !filtered) {
    const trending = state.Home.trending || [];
    found = { results: trending, total_pages: 1, failed: !trending.length };
  } else {
    // The trending list can't be filtered, so filters search every movie,
    // most popular first.
    found = await discoverMovies({
      genres: m.selectedGenres,
      year: m.year,
      minRating: m.minRating,
      sort: m.sort === "trending" ? "popularity.desc" : m.sort,
      page,
      services
    });
  }
  // The answer repeats the services it was limited to. Without that, the list
  // is every movie, and showing it as "on your services" would be wrong.
  m.failed = Boolean(found.failed);
  m.mineBroken = services.length > 0 && !m.failed && found.services !== services.join("|");
  const results = m.mineBroken ? [] : found.results || [];
  await Promise.all([attachCommentCounts(results), attachAvailability(results)]);
  // The same movie can turn up on two pages when rankings shift in between.
  const have = new Set(page > 1 ? m.results.map(r => r.id) : []);
  m.results = page > 1 ? [...m.results, ...results.filter(r => !have.has(r.id))] : results;
  m.total_results = m.mineBroken ? 0 : found.total_results || m.results.length;
  m.page = page;
  m.total_pages = m.mineBroken ? 1 : found.total_pages || 1;
}

async function refreshMovies() {
  state.Movies.loading = true;
  renderMoviesResults(state.Movies);
  await loadMoviesResults();
  state.Movies.loading = false;
  renderMoviesResults(state.Movies);
  syncBookmarkButtons();
}

function debounceMovies() {
  clearTimeout(moviesDebounceId);
  moviesDebounceId = setTimeout(refreshMovies, 220);
}

function attachMoviesFilterHandlers() {
  const filters = document.querySelector("#moviesFilters");
  if (!filters || filters.__bound) return;
  filters.__bound = true;

  // Genre chip toggle
  filters.addEventListener("click", e => {
    const chip = e.target.closest(".discover-chip");
    if (chip) {
      const id = Number(chip.dataset.genreId);
      const set = new Set(state.Movies.selectedGenres);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      state.Movies.selectedGenres = Array.from(set);
      chip.setAttribute("aria-pressed", String(chip.classList.toggle("is-on")));
      debounceMovies();
      return;
    }
    if (e.target.id === "moviesReset") {
      clearTimeout(moviesDebounceId);
      state.Movies.selectedGenres = [];
      state.Movies.year = "";
      state.Movies.minRating = 0;
      state.Movies.mine = false;
      state.Movies.sort = "trending";
      state.Movies.loading = true;
      // Re-render Home (the "Browse All" grid now lives there, not on its
      // own page) so chip UI resets cleanly, THEN refetch — render() only
      // replays `state.Movies.results`, which still holds the old filtered
      // list, so without this the grid never actually resets.
      render(state.Home).then(refreshMovies);
    }
  });

  document.querySelector("#moviesMore")?.addEventListener("click", async e => {
    const btn = e.currentTarget;
    const shown = state.Movies.results.length;
    btn.disabled = true;
    btn.textContent = "Loading…";
    await loadMoviesResults(state.Movies.page + 1);
    btn.disabled = false;
    renderMoviesResults(state.Movies);
    syncBookmarkButtons();
    document.querySelectorAll("#moviesResults .tile__open")[shown]?.focus({ preventScroll: true });
  });

  const year = filters.querySelector("#moviesYear");
  if (year) {
    year.addEventListener("change", () => {
      state.Movies.year = year.value;
      debounceMovies();
    });
  }
  const rating = filters.querySelector("#moviesRating");
  const ratingOut = filters.querySelector("#moviesRatingValue");
  if (rating) {
    rating.addEventListener("input", () => {
      state.Movies.minRating = Number(rating.value);
      if (ratingOut) ratingOut.textContent = rating.value;
      debounceMovies();
    });
  }
  const sort = filters.querySelector("#moviesSort");
  if (sort) {
    sort.addEventListener("change", () => {
      state.Movies.sort = sort.value;
      debounceMovies();
    });
  }
}

// -------- TV & Streaming (service filter) --------
function attachTvHandlers() {
  const chips = document.querySelector("#tvProviders");
  if (!chips || chips.__bound) return;
  chips.__bound = true;

  chips.addEventListener("click", async e => {
    const chip = e.target.closest("[data-tv-provider]");
    if (!chip) return;
    const provider = chip.dataset.tvProvider;
    if (state.Tv.provider === provider) return;
    setPicking(false);

    state.Tv.provider = provider;
    chips
      .querySelectorAll(".tv-chip")
      .forEach(c => {
        c.classList.toggle("is-on", c === chip);
        c.setAttribute("aria-pressed", String(c === chip));
      });

    if (provider === "mine") return loadMyShows();
    if (provider === "all") {
      state.Tv.loading = false;
      state.Tv.failed = !state.Tv.popular.length;
      paintTv();
      return;
    }

    state.Tv.loading = true;
    renderTvShows(state.Tv);
    const data = await fetchTvByProvider(provider);
    state.Tv.loading = false;
    if (state.Tv.provider !== provider) return; // another service was picked since
    state.Tv.results = data.results || [];
    state.Tv.measuredCount = data.measuredCount || 0;
    state.Tv.failed = Boolean(data.failed);
    state.Tv.totalResults = data.total_results || 0;
    paintTv();
  });
}

function paintTv() {
  renderTvShows(state.Tv);
  syncBookmarkButtons();
}

// "My services" on the TV page: each service's list, dealt out in turn.
async function loadMyShows() {
  const mine = myServices();
  state.Tv.loading = mine.length > 0;
  state.Tv.failed = false;
  paintTv();
  if (!mine.length) return;
  const lists = await Promise.all(SERVICES.filter(s => mine.includes(s.key)).map(s => fetchTvByProvider(s.ids[0])));
  if (state.Tv.provider !== "mine" || String(mine) !== String(myServices())) return; // changed since
  state.Tv.loading = false;
  state.Tv.failed = lists.every(l => l.failed);
  // A "#1 this week" is a rank on one service, so it says nothing in a mix.
  state.Tv.results = mixed(lists.map(l => l.results || [])).slice(0, 40).map(show => ({ ...show, measured: false }));
  paintTv();
  await attachTvAvailability(state.Tv.results);
  if (state.Tv.provider === "mine") paintTv();
}

// -------- "Only my services" (Home, TV and My List) --------
function attachServicesHandler() {
  if (document.__servicesBound) return;
  document.__servicesBound = true;

  const repaint = {
    movies: () => {
      const el = document.querySelector("#moviesServices");
      if (el) el.innerHTML = state.Movies.mine ? servicePicker("movies") : "";
      debounceMovies();
    },
    list: () => paintMyList(),
    tv: () => loadMyShows()
  };

  document.addEventListener("click", e => {
    const service = e.target.closest("[data-my-service]");
    const flip = e.target.closest("[data-mine-switch]");
    const kind = e.target.closest("[data-list-kind]");
    let again;
    if (service) {
      setPicking(true);
      toggleService(service.dataset.myService);
      repaint[service.dataset.mineFor]();
      again = `[data-my-service="${service.dataset.myService}"]`;
    } else if (flip) {
      const where = flip.dataset.mineSwitch;
      const page = where === "movies" ? state.Movies : state.MyList;
      page.mine = !page.mine;
      setPicking(false);
      flip.setAttribute("aria-checked", String(page.mine));
      repaint[where]();
      again = `[data-mine-switch="${where}"]`;
    } else if (kind) {
      state.MyList.kind = kind.dataset.listKind;
      paintMyList();
      again = `[data-list-kind="${kind.dataset.listKind}"]`;
    }
    // The button that was pressed has been drawn again; keep the keyboard on it.
    if (again) document.querySelector(again)?.focus({ preventScroll: true });
  });
}

function paintMyList() {
  renderMyList(state.MyList);
  syncBookmarkButtons();
}

// Which service each saved title is on. Shown on the posters, and what "Only my
// services" goes by. Asked again whenever the list has something new.
async function loadWhereToWatch() {
  const items = listWatchlist();
  const known = state.MyList.where;
  const key = i => `${typeOf(i)}:${i.id}`;
  if (!items.length || (known && items.every(i => key(i) in known))) return;
  const found = await fetchWhereToWatch(items);
  state.MyList.whereFailed = !found;
  if (found) state.MyList.where = Object.fromEntries(items.map(i => [key(i), found[key(i)] || null]));
  if (location.pathname === "/my-list") paintMyList();
}

// -------- In Theaters (ZIP lookup) --------
const ZIP_STORAGE_KEY = "cinemetrics:zip";

// TMDB lists films with preview nights as playing now, days before they open.
// Those belong under "Coming up", not in both places at once.
function alreadyOut(films) {
  return (films || []).filter(m => m.poster_path && !(daysUntil(m.release_date) > 0));
}

function paintTheaters() {
  renderTheaterResults(state.Theaters);
  syncBookmarkButtons();
}

async function loadTheaters(zip) {
  state.Theaters.zip = zip;
  state.Theaters.loading = true;
  state.Theaters.error = "";
  paintTheaters();

  const data = await fetchInTheaters(zip);
  state.Theaters.loading = false;
  if (data.error) {
    // The films stay on screen: a mistyped ZIP says nothing about them.
    state.Theaters.error = `${data.error}.`;
    paintTheaters();
    return;
  }

  state.Theaters.error = "";
  state.Theaters.location = data.location;
  state.Theaters.results = alreadyOut(data.results);
  state.Theaters.radius = data.radius || 25;
  try {
    localStorage.setItem(ZIP_STORAGE_KEY, zip);
  } catch {
    /* private mode — the lookup still works, it just won't be remembered */
  }
  // Movies first…
  state.Theaters.theaters = [];
  state.Theaters.nearbyFailed = false;
  paintTheaters();

  // …then the theater rail fills in when OpenStreetMap answers.
  const near = await fetchTheatersNear(zip);
  if (state.Theaters.zip !== zip) return;
  state.Theaters.theaters = near.theaters || [];
  state.Theaters.nearbyFailed = Boolean(near.failed);
  paintTheaters();
}

function attachTheaterHandlers() {
  const form = document.querySelector("#theaterZipForm");
  if (!form || form.__bound) return;
  form.__bound = true;

  form.addEventListener("submit", e => {
    e.preventDefault();
    const zip = (form.querySelector("#theaterZip")?.value || "").trim();
    if (!/^\d{5}$/.test(zip)) {
      state.Theaters.error = "Enter a 5-digit US ZIP code.";
      paintTheaters();
      return;
    }
    loadTheaters(zip);
  });

  if (document.__theaterSortBound) return;
  document.__theaterSortBound = true;
  document.addEventListener("click", e => {
    const chip = e.target.closest("[data-theater-sort]");
    if (!chip) return;
    state.Theaters.sort = chip.dataset.theaterSort;
    paintTheaters();
    document.querySelector(`[data-theater-sort="${state.Theaters.sort}"]`)?.focus();
  });
}

// 5256 -> "5.3K", matching how IMDb/Metacritic abbreviate vote counts.
function formatVotes(n) {
  if (!n) return "";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

// -------- Games library (platform chips + search) --------
function attachGamesHandlers() {
  const filters = document.querySelector("#gamesFilters");
  if (!filters || filters.__bound) return;
  filters.__bound = true;

  // Delegated on document so the rig cards' "See all" buttons work too — they
  // live outside #gamesFilters. Bound once for the life of the page, since
  // #gamesFilters is recreated on every render.
  if (!document.__gamesChipsBound) {
    document.__gamesChipsBound = true;
    document.addEventListener("click", e => {
    const chip = e.target.closest("[data-game-platform]");
    if (!chip || !document.querySelector("#gamesGrid")) return;
    state.Games.platform = chip.dataset.gamePlatform;
    document
      .querySelectorAll(".game-chip")
      .forEach(c => {
        const on = c.dataset.gamePlatform === state.Games.platform;
        c.classList.toggle("is-on", on);
        c.setAttribute("aria-pressed", String(on));
      });
      renderGamesResults(state.Games);
      document.querySelector("#gamesGrid")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  // The library renders a capped preview so the page leads with news and
  // upcoming releases; this expands it to the full shelf. Delegated for the
  // same reason as the chips — the button is re-rendered with the grid.
  if (!document.__gamesShowAllBound) {
    document.__gamesShowAllBound = true;
    document.addEventListener("click", e => {
      if (!e.target.closest("[data-games-show-all]")) return;
      state.Games.showAllGames = true;
      renderGamesResults(state.Games);
    });
  }

  const search = filters.querySelector("#gamesSearch");
  if (search) {
    search.addEventListener("input", () => {
      state.Games.search = search.value;
      renderGamesResults(state.Games);
    });
  }
}

// Click/Enter on a library or radar card opens its reviews-and-release modal —
// but not when the click actually landed on the adapt button or a headline link
// inside the card, which already have their own destination. Separate from the
// filters above because Home shows game cards without them.
function attachGameModalHandler() {
  if (document.__gameModalBound) return;
  document.__gameModalBound = true;
  document.addEventListener("click", e => {
    if (e.target.closest(".game-adapt, a, .card-bookmark")) return;
    const card = e.target.closest("[data-game-key]");
    if (card) openGameModal(card.dataset.gameKey);
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest("[data-game-key]");
    if (!card || card.tagName === "BUTTON") return;
    e.preventDefault();
    openGameModal(card.dataset.gameKey);
  });
}

// "Watch the adaptation" — reuse the existing search + info modal rather than
// building a second lookup path.
function attachGameAdaptationHandler() {
  if (document.__gameAdaptBound) return;
  document.__gameAdaptBound = true;

  document.addEventListener("click", async e => {
    const btn = e.target.closest("[data-adaptation]");
    if (!btn) return;
    e.preventDefault();
    const original = btn.textContent;
    btn.textContent = "Finding…";
    btn.disabled = true;
    try {
      const results = await searchTitles(btn.dataset.adaptation, { tv: false });
      if (results?.length) openInfoModal(results[0].id);
      else btn.textContent = "No adaptation found";
    } catch {
      btn.textContent = "Lookup failed";
    } finally {
      if (btn.textContent === "Finding…") btn.textContent = original;
      btn.disabled = false;
    }
  });
}

// -------- Person (cast) modal --------
function ensurePersonModal() {
  if (document.querySelector("#personModal")) return;
  const modal = document.createElement("div");
  modal.id = "personModal";
  modal.className = "info-modal hidden";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", "Person details");
  modal.innerHTML = `
    <div class="info-modal-backdrop"></div>
    <div class="info-modal-sheet person-modal-sheet">
      <button class="info-modal-close" type="button" aria-label="Close" data-overlay-close>&times;</button>
      <div class="info-modal-body person-modal-body">
        <div class="info-modal-loading">Loading…</div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  modal.querySelector(".info-modal-backdrop").addEventListener("click", closeOverlay);
}

function openPersonModal(personId) {
  ensurePersonModal();
  openOverlay({ kind: "person", id: personId });
}

registerOverlay("person", {
  element: () => document.querySelector("#personModal"),
  show: view => showPersonDetails(view.id)
});

async function showPersonDetails(personId) {
  const modal = document.querySelector("#personModal");
  const body = modal.querySelector(".person-modal-body");
  body.innerHTML = `<div class="info-modal-loading">Loading…</div>`;

  const data = await fetchPersonDetails(personId);
  if (!data) {
    body.innerHTML = `<div class="info-modal-loading">Could not load person details.</div>`;
    return;
  }

  const escapeHtml = v =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const age = (() => {
    if (!data.birthday) return "";
    const birth = new Date(data.birthday);
    const end = data.deathday ? new Date(data.deathday) : new Date();
    const years = Math.floor((end - birth) / (365.25 * 24 * 3600 * 1000));
    return `${years}${data.deathday ? " at death" : ""}`;
  })();

  const fmtDate = iso => {
    if (!iso) return "";
    try {
      // A plain date is that day everywhere. Without a time, browsers read it
      // as London midnight, which is the day before in the US.
      return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric"
      });
    } catch {
      return "";
    }
  };

  const cast = (data.cast || [])
    .map(c => {
      const year = (c.release_date || "").slice(0, 4);
      const rating =
        typeof c.vote_average === "number" && c.vote_average > 0
          ? c.vote_average.toFixed(1)
          : null;
      return `
        <div class="person-credit-card" data-movie-id="${c.id}" role="button" tabindex="0">
          <img src="https://image.tmdb.org/t/p/w300${escapeHtml(c.poster_path)}" alt="${escapeHtml(c.title)}" loading="lazy" />
          <div class="person-credit-body">
            <span class="person-credit-title">${escapeHtml(c.title)}</span>
            ${c.character ? `<span class="person-credit-character">as ${escapeHtml(c.character)}</span>` : ""}
            <span class="person-credit-meta">
              ${year ? year : ""}${rating ? ` <b class="num">${rating}</b>` : ""}
            </span>
          </div>
        </div>
      `;
    })
    .join("");

  body.innerHTML = `
    <div class="person-header">
      ${
        data.profile_path
          ? `<img class="person-photo" src="https://image.tmdb.org/t/p/w342${escapeHtml(data.profile_path)}" alt="${escapeHtml(data.name)}" />`
          : `<div class="person-photo" aria-hidden="true"></div>`
      }
      <div class="person-meta-block">
        <h2 class="person-name">${escapeHtml(data.name)}</h2>
        <p class="sec-note">${escapeHtml(data.known_for_department || "Artist")}</p>
        <dl class="person-meta">
          ${
            data.birthday
              ? `<div><dt>Born</dt><dd>${escapeHtml(fmtDate(data.birthday))}${age ? ` (${escapeHtml(age)})` : ""}</dd></div>`
              : ""
          }
          ${data.deathday ? `<div><dt>Died</dt><dd>${escapeHtml(fmtDate(data.deathday))}</dd></div>` : ""}
          ${data.place_of_birth ? `<div><dt>From</dt><dd>${escapeHtml(data.place_of_birth)}</dd></div>` : ""}
        </dl>
        ${
          data.imdb_id
            ? `<a class="btn btn--small" href="https://www.imdb.com/name/${escapeHtml(data.imdb_id)}" target="_blank" rel="noopener noreferrer">
                <i class="fa-brands fa-imdb"></i> IMDb profile
              </a>`
            : ""
        }
      </div>
    </div>
    ${
      data.biography
        ? `<div class="person-section">
             <h3>Biography</h3>
             <p class="person-bio">${escapeHtml(data.biography)}</p>
           </div>`
        : ""
    }
    ${
      cast
        ? `<div class="person-section">
             <h3>Filmography</h3>
             <div class="person-credits">${cast}</div>
           </div>`
        : ""
    }
  `;

  // Clicking any credit card opens the movie info modal.
  body.querySelectorAll(".person-credit-card").forEach(el => {
    const open = () => {
      const id = el.dataset.movieId;
      if (id) openInfoModal(id);
    };
    el.addEventListener("click", open);
    el.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open();
      }
    });
  });
}

// Cast cards inside the info modal are clickable — open the person modal.
function attachPersonClickHandler() {
  if (document.__personBound) return;
  document.__personBound = true;
  document.addEventListener("click", e => {
    const card = e.target.closest("[data-person-id]");
    if (card) openPersonModal(card.dataset.personId);
  });
}

// Dates for the "Coming up" list on Home and Theaters.
async function loadReleases() {
  if (state.Releases.movies2027.length || state.Releases.popular.length) return;
  try {
    const curated = await fetchUpcomingCurated();
    state.Releases.movies2026 = curated["2026"] || [];
    state.Releases.movies2027 = curated["2027"] || [];
    state.Releases.popular = curated.popular || [];
  } catch {
    /* the list still shows game dates */
  }
}

// The parts of Home below the first screen. Each fills its own section as it
// arrives, so a slow one doesn't hold up the others.
async function loadHomeRest() {
  const onHome = () => window.location.pathname === "/" || document.querySelector("#homeHero");
  const fill = (id, markup) => {
    const el = document.querySelector(id);
    if (el && onHome()) el.innerHTML = markup;
  };

  const browse = (async () => {
    if (!state.Movies.genres.length) state.Movies.genres = await fetchGenres();
    if (!state.Movies.results.length) await loadMoviesResults();
    state.Movies.loading = false;
    fill("#browse-all", browseAllSection(state.Movies));
    attachMoviesFilterHandlers();
    syncBookmarkButtons();
  })();

  const dates = loadReleases().then(() => {
    fill("#homeDates", homeDates(state.Home));
    syncBookmarkButtons();
  });

  const news = (async () => {
    if (!state.News.cache.movies?.length) {
      try {
        state.News.cache.movies = await fetchNewsTab("movies");
        state.News.failed = false;
      } catch {
        state.News.failed = true;
      }
    }
    state.News.articles = state.News.cache.movies || [];
    state.News.loading = false;
    fill("#movie-news", homeNews(state.News));
  })();

  await Promise.allSettled([browse, dates, news]);
}

// where my router hooks happen
router.hooks({
  before: async (done, match) => {
    dismissOverlays();
    if (shownPath) scrollOf.set(shownPath, window.scrollY);
    const path = match?.url || "/";
    // Only the first segment names the view: "/comments/969681" is "comments".
    const firstSegment = path.split("/").filter(Boolean)[0] || "";
    const view = path === "/" || path === "" ? "home" : firstSegment.replace(/-(\w)/g, (_, c) => c.toUpperCase());

    console.log("Router resolved view:", view);

    // Paint chrome + shimmer before we start awaiting data.
    maybePaintSkeleton(view);

    switch (view) {
      case "home": {
        // Only what the first screen shows. loadHomeRest fills in the rest.
        if (!state.Home.trending.length || !state.Home.nowPlaying.length) {
          const home = await fetchHomeData();
          state.Home.trending = home.trending;
          state.Home.nowPlaying = alreadyOut(home.nowPlaying);
        }
        if (!state.Movies.results.length) state.Movies.loading = true;
        break;
      }

      case "marvel": {
        // allSettled, not all: fetchNewsTab now rejects on a real failure
        // (fixed below), and Promise.all would let that one rejection wipe
        // the timeline and Doomsday hero too — the opposite of the comment
        // this block already had. Each piece now fails on its own.
        const [movies, doomsday, marvelNews] = await Promise.allSettled([
          fetchMarvelMovies(),
          fetchDoomsday(),
          fetchNewsTab("marvel")
        ]);
        state.Marvel.marvel = movies.status === "fulfilled" && Array.isArray(movies.value) ? movies.value : [];
        state.Marvel.doomsday = doomsday.status === "fulfilled" ? doomsday.value || null : null;
        state.Marvel.news = marvelNews.status === "fulfilled" && Array.isArray(marvelNews.value) ? marvelNews.value : [];
        break;
      }

      case "comments": {
        const movieId = match.data.movieId;
        state.Comments.movieId = movieId;
        const [comments, details] = await Promise.all([
          fetchComments(movieId),
          fetchMovieDetails(movieId)
        ]);
        state.Comments.comments = comments;
        state.Comments.movieTitle = details?.title || null;
        state.Comments.moviePoster = details?.poster_path || null;
        state.Comments.movieBackdrop = details?.backdrop_path || null;
        state.Comments.currentUser = getCurrentUser();
        // A syntactically valid movieId that TMDB doesn't recognize — a real
        // 404, just one Netlify's rewrite can't express as an HTTP status.
        state.Comments._entityNotFound = !details;
        break;
      }

      case "login":
      case "signup":
      case "profile":
        break;

      case "hotTakes": {
        const requestedAudience = new URLSearchParams(window.location.search).get("audience");
        state.HotTakes.audience = requestedAudience === "character" ? "character" : "human";
        state.HotTakes.loading = true;
        await loadThreads();
        state.HotTakes.loading = false;
        break;
      }

      case "myList": {
        // Pure-local watchlist data; render() reads it from localStorage.
        // The admin user directory is the one exception — only fetched (and
        // only shown) for the site owner's own account.
        const current = getCurrentUser();
        state.MyList.adminUsers = current?.username === "aznjames704" ? await fetchAllUsers() : [];
        break;
      }

      case "games": {
        // The library is static; only the news rail needs fetching. Refetch
        // once the wire is older than the API's own cache window — keying off
        // `.length` alone meant a tab left open all day kept the headlines it
        // loaded on arrival, however stale the "9m ago" stamps had gone.
        const wireAge = Date.now() - (state.Games.newsFetchedAt || 0);
        if (!state.Games.news.length || wireAge > NEWS_MAX_AGE_MS) {
          try {
            state.Games.news = await fetchNewsTab("gaming");
            state.Games.newsFetchedAt = Date.now();
          } catch {
            state.Games.news = [];
          }
          // A game opened on Home may still be fetching the same wire.
          state.Games.newsLoading = false;
        }
        break;
      }

      case "tv": {
        // allSettled: nothing wraps this switch, so a rejection here (the
        // news wire can now reject on a real failure) would otherwise escape
        // uncaught and leave the route hung on its skeleton forever — Navigo
        // never gets its done() call.
        const [shows, news] = await Promise.allSettled([
          state.Tv.popular.length ? null : fetchTvShows(),
          state.Tv.news.length ? null : fetchNewsTab("tv-streaming")
        ]);
        if (shows.status === "fulfilled" && shows.value) {
          state.Tv.providers = shows.value.providers || [];
          state.Tv.popular = shows.value.popular || [];
          state.Tv.topRated = shows.value.topRated || [];
          state.Tv.onTheAir = shows.value.onTheAir || [];
          state.Tv.failed = Boolean(shows.value.failed);
          // The service logos arrive after the page does.
          attachTvAvailability(state.Tv.popular).then(() => {
            if (state.Tv.provider === "all") paintTv();
          });
        }
        if (news.status === "fulfilled" && news.value) state.Tv.news = news.value;
        break;
      }

      case "theaters": {
        // Use the ZIP this visitor typed before. Without one, show what's in
        // theaters nationwide; no location is looked up until they enter it.
        try {
          state.Theaters.zip = localStorage.getItem(ZIP_STORAGE_KEY) || "";
        } catch {
          state.Theaters.zip = "";
        }
        if (!state.Theaters.results.length) {
          if (state.Theaters.zip) {
            const data = await fetchInTheaters(state.Theaters.zip);
            state.Theaters.error = data.error ? `${data.error}.` : "";
            state.Theaters.location = data.location;
            state.Theaters.results = alreadyOut(data.results);
            // Fetched after paint so a slow lookup can't stall the page.
            fetchTheatersNear(state.Theaters.zip).then(near => {
              state.Theaters.theaters = near.theaters || [];
              state.Theaters.nearbyFailed = Boolean(near.failed);
              paintTheaters();
            });
          } else {
            state.Theaters.results = alreadyOut(await fetchNowPlaying());
          }
          await attachCommentCounts(state.Theaters.results);
        }

        await loadReleases();
        break;
      }

    }

    done();
  }
});

// Routes
router
  .on({
    "/": () => {
      render(state.Home);
      loadHomeRest();
    },
    "/marvel": () => render(state.Marvel),
    "/about": () => render(state.AboutMe),
    "/comments/:movieId": () => render(state.Comments),
    "/login": () => render(state.Login),
    "/signup": () => render(state.Signup),
    "/profile": () => render(state.Profile),
    // About used to be a tab here.
    "/my-list": () => {
      if (new URLSearchParams(window.location.search).get("tab") === "about") return router.navigate("/about");
      render(state.MyList);
      loadWhereToWatch();
    },
    "/this-week": async () => {
      const waiting = !state.ThisWeek.saved;
      render(state.ThisWeek);
      await loadThisWeek();
      if (waiting && location.pathname === "/this-week") render(state.ThisWeek);
    },
    // Not in the menu: for making a post to put up by hand.
    "/post-maker": async () => {
      render(state.PostMaker);
      await loadThisWeek();
      renderPostMaker(state.PostMaker);
    },
    "/privacy": () => render(state.Privacy),
    "/movie/:id": ({ data }) => renderDetailPage("movie", data.id),
    "/show/:id": ({ data }) => renderDetailPage("show", data.id),
    "/games": () => render(state.Games),
    "/theaters": () => render(state.Theaters),
    "/tv": () => render(state.Tv),
    "/hot-takes": () => render(state.HotTakes),
    // Big Screen — 10-foot TV mode. Its own lazy chunk (bigscreen/), so the
    // regular site's bundle doesn't carry it; it takes over #root without
    // Header/Footer and hands the page back on leave. `already` keeps a
    // popstate on the same URL (closing one of its overlays) from remounting.
    "/big-screen": {
      as: "bigScreen",
      uses: () => import("./bigscreen").then(m => m.mountBigScreen({ navigate: path => router.navigate(path) })),
      hooks: {
        already: () => {},
        leave: done => {
          import("./bigscreen").then(m => m.unmountBigScreen()).finally(() => done());
        }
      }
    },
    // Movies folded into Home's "Browse All" section — both old routes just
    // bounce home now instead of 404ing for anyone with an old link saved.
    "/discover": () => router.navigate("/"),
    "/movies": () => router.navigate("/"),
    // Upcoming folded into Theaters as a curated-releases section — bounce
    // old links there instead of 404ing.
    "/releases": () => {
      jumpToDates = true;
      router.navigate("/theaters");
    },
    // Movie News folded into Home as its own section — bounce old links
    // there instead of 404ing.
    "/news": () => router.navigate("/")
  })
  .notFound(() => render(state.ViewNotFound))
  .resolve();

// Accounts need the database, and the rest of the site doesn't. While it's off,
// log-in and sign-up are put away instead of failing after someone fills them in.
accountsAreOn().then(on => {
  if (on) return;
  document.documentElement.dataset.accounts = "off";
  if (location.pathname === "/login") render(state.Login);
  if (location.pathname === "/signup") render(state.Signup);
});
