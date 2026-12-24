// File: views/games.js
// Purpose: "The Library" — James's game collection, filterable by platform,
//          with local cover art and cross-links to screen adaptations.
// Notes:
//   - Library data is static (views/_gamesData.js); this view only reads it.
//   - Titles with a film/TV adaptation get a "Watch the adaptation" chip that
//     opens the existing movie search, tying the page into the rest of the app.
import html from "html-literal";
import { GAMES, GENERATIONS, PLATFORMS, RIGS, UPCOMING } from "./_gamesData";
import { releaseState, shelfFor } from "./_releaseState";
import { gameCoverUrl, assetUrl } from "../services/api";
import { escapeAttr } from "./_cards";
import { calendarButton } from "./_comingUp";
import { pageHead, relativeTime, sectionHead } from "./_ui";
import { wire } from "./_wire";

// Games in the library that have a film or TV adaptation on TMDB. The value is
// the search term the adaptation is most findable under.
const ADAPTATIONS = {
  "The Last of Us Part I": "The Last of Us",
  "The Last of Us Part II Remastered": "The Last of Us",
  "Ghost of Tsushima": "Ghost of Tsushima",
  "Cyberpunk 2077 (Ultimate Edition)": "Cyberpunk Edgerunners",
  "The Witcher 3: Wild Hunt": "The Witcher",
  "Resident Evil Biohazard (Gold Edition)": "Resident Evil",
  "Resident Evil 2": "Resident Evil",
  "Resident Evil Village": "Resident Evil",
  "Resident Evil Requiem": "Resident Evil",
  "God of War (2018)": "God of War",
  "Marvel's Spider-Man 2": "Spider-Man",
  "Marvel's Spider-Man: Miles Morales": "Spider-Man: Into the Spider-Verse",
  "Marvel Rivals": "Avengers",
  "Fortnite": "Fortnite",
  "Red Dead Redemption": "Red Dead Redemption",
  "Batman: Arkham Asylum": "Batman",
  "Mortal Kombat 1": "Mortal Kombat",
  "It Takes Two": "It Takes Two"
};

// `gen` (optional) maps a platform tag to the console generation a source
// named, e.g. { psn: "ps5" }. Without it the generic PLATFORMS label is shown;
// a generation is never guessed.
function platformNames(platforms, gen) {
  return platforms.map(p => GENERATIONS[gen?.[p]] || PLATFORMS[p] || p).join(", ");
}

// `compact` keeps every tile the same height, for rows on other pages.
export function gameCard(game, { compact = false } = {}) {
  const cover = gameCoverUrl(game.cover);
  const adaptation = compact ? null : ADAPTATIONS[game.title];
  const title = escapeAttr(game.title);

  return `
    <article class="tile">
      <div class="tile__art">
        ${
          cover
            ? `<img src="${escapeAttr(cover)}" alt="" loading="lazy" />`
            : `<span class="tile__blank" aria-hidden="true">${title}</span>`
        }
        <button class="tile__open" type="button" data-game-key="${escapeAttr(gameKey(game.title))}" aria-label="Details for ${title}"></button>
      </div>
      <h3 class="tile__title">${title}</h3>
      <p class="tile__meta">${escapeAttr(platformNames(game.platforms, game.gen))}</p>
      ${adaptation ? `<button class="tile__talk game-adapt" type="button" data-adaptation="${escapeAttr(adaptation)}">Watch the adaptation</button>` : ""}
    </article>
  `;
}

// A mix for Home's games row. The library is grouped by console, so the first
// dozen would otherwise all be Switch games.
export function shelfGames(count = 14) {
  const byPlatform = new Map();
  GAMES.filter(g => g.featured && g.cover && !g.coverWide).forEach(g => {
    const platform = g.platforms[0];
    byPlatform.set(platform, [...(byPlatform.get(platform) || []), g]);
  });
  const queues = [...byPlatform.values()];
  const picks = [];
  while (picks.length < count && queues.some(q => q.length)) {
    queues.forEach(q => {
      if (q.length && picks.length < count) picks.push(q.shift());
    });
  }
  return picks;
}

export const LIBRARY_SIZE = GAMES.length;

function filterChips(active) {
  const counts = { all: GAMES.length };
  for (const key of Object.keys(PLATFORMS)) {
    counts[key] = GAMES.filter(g => g.platforms.includes(key)).length;
  }

  const chips = [{ key: "all", label: "All" }].concat(
    Object.entries(PLATFORMS).map(([key, label]) => ({ key, label }))
  );

  return chips
    .map(
      c => `
      <button
        type="button"
        class="chip game-chip${c.key === active ? " is-on" : ""}"
        aria-pressed="${c.key === active}"
        data-game-platform="${c.key}"
      >${escapeAttr(c.label)} <span class="chip__n">${counts[c.key] || 0}</span></button>`
    )
    .join("");
}

const STATUS_LABELS = {
  dated: "Date set",
  window: "Date to come",
  rumored: "Rumored"
};

// Pull headlines off the gaming wire that mention a given upcoming title, so
// each radar card carries its own live news instead of just a static blurb.
// Radar entries carry a hand-picked `match` list (generic titles like "Call
// of Duty" need it to avoid false hits). Library games don't — this derives
// a reasonable term from the title alone by dropping edition/version
// qualifiers that would never appear in a headline about the game.
function deriveMatchTerm(title) {
  return String(title || "")
    .replace(/\s*\([^)]*\)\s*$/, "") // trailing "(Ultimate Edition)", "(2018)"
    .replace(/\s*[:\-]\s*(remastered|definitive edition|goty)\b.*$/i, "")
    .trim()
    .toLowerCase();
}

export function matchTerms(game) {
  if (game.match?.length) return game.match;
  const term = deriveMatchTerm(game.title);
  return term ? [term] : [];
}

export function newsForUpcoming(game, articles, limit = 2) {
  const terms = matchTerms(game);
  if (!terms.length) return [];
  return (articles || [])
    .filter(a => {
      const title = String(a.title || "").toLowerCase();
      return terms.some(t => title.includes(t));
    })
    .slice(0, limit);
}

// Every library game and radar entry gets a stable, URL-safe key so a card
// can be looked back up by it (for the detail modal) without re-encoding the
// whole object into a data attribute like the bookmark button does.
export function gameKey(title) {
  return encodeURIComponent(title);
}

export function findGameByKey(key) {
  return (
    GAMES.find(g => gameKey(g.title) === key) ||
    UPCOMING.find(g => gameKey(g.title) === key) ||
    null
  );
}

function reviewsList(articles) {
  if (!articles.length) {
    return `<p class="game-modal-empty">No headlines about this one right now.</p>`;
  }
  return `
    <ul class="game-modal-news">
      ${articles
        .map(
          a => `
        <li>
          <a href="${escapeAttr(a.url)}" target="_blank" rel="noopener noreferrer">
            <span class="game-modal-news-title">${escapeAttr(a.title)}</span>
            <span class="game-modal-news-meta">${escapeAttr(a.source)}${
              a.publishedAt ? `, ${relativeTime(a.publishedAt)}` : ""
            }</span>
          </a>
        </li>
      `
        )
        .join("")}
    </ul>
  `;
}

// Modal body for a clicked game card — radar (unreleased) and library
// (owned) entries share this, since both just need "what's being said about
// it" plus whatever release info is on hand. No network round trip: every
// game's news is matched client-side against the wire already in state.
export function gameModalContent(key, state) {
  const game = findGameByKey(key);
  if (!game) return `<p class="game-modal-empty">That game isn't in the list any more.</p>`;

  const isUpcoming = UPCOMING.includes(game);
  const release = isUpcoming ? releaseState(game) : null;
  const articles = newsForUpcoming(game, state?.news, 8);
  const cover = game.cover ? gameCoverUrl(game.cover) : game.art ? gameCoverUrl(game.art) : null;
  const adaptation = ADAPTATIONS[game.title];

  return `
    <div class="game-modal">
      <div class="game-modal-head">
        ${
          cover
            ? `<img class="game-modal-cover" src="${escapeAttr(cover)}" alt="" />`
            : `<div class="game-modal-cover tile__blank" aria-hidden="true">${escapeAttr(game.title)}</div>`
        }
        <div class="game-modal-head-body">
          <h2 class="game-modal-title">${escapeAttr(game.title)}</h2>
          <p class="game-modal-note">${escapeAttr(platformNames(game.platforms, game.gen))}</p>
          ${
            isUpcoming
              ? `<p class="game-modal-release">
                   <strong>${escapeAttr(release.status || STATUS_LABELS[game.status] || game.status)}</strong>
                   ${escapeAttr(whenText(release))}
                 </p>
                 <p class="game-modal-note">${escapeAttr(game.note)}</p>`
              : `<p class="game-modal-release"><strong>In the library</strong></p>
                 ${game.notes ? `<p class="game-modal-note">${Object.values(game.notes).map(escapeAttr).join(". ")}</p>` : ""}
                 ${game.recalled ? `<p class="game-modal-note">Listed from memory</p>` : ""}`
          }
          ${
            adaptation
              ? `<button class="btn btn--small game-adapt" type="button" data-adaptation="${escapeAttr(adaptation)}">Watch the adaptation</button>`
              : ""
          }
        </div>
      </div>
      <h3 class="game-modal-section-head">Reviews &amp; news</h3>
      ${state?.newsLoading ? `<p class="game-modal-empty">Loading headlines…</p>` : reviewsList(articles)}
    </div>
  `;
}

// releaseState writes "Feb 23, 2027 · in 61 days"; read as a sentence here.
const whenText = release => String(release.when || "").replace(" · ", ", ");

// Cards for what's still ahead. A game whose date has passed leaves the shelf on
// its own (see _releaseState.js); if nothing is left, say so rather than show an
// empty box.
function upcomingCards(articles) {
  const shelf = shelfFor(UPCOMING);
  return shelf.length
    ? shelf.map(g => upcomingCard(g, articles)).join("")
    : `<p class="empty">Everything on the list is out. New games get added when they have a date.</p>`;
}

function upcomingCard(game, articles) {
  const release = releaseState(game);
  const headlines = newsForUpcoming(game, articles, 9).length;
  const title = escapeAttr(game.title);
  return `
    <article class="panel next-game">
      <p class="next-game__days">${
        release.days === null || release.days === undefined
          ? `<b class="num">${escapeAttr(release.when)}</b>`
          : release.days === 0
            ? `<b class="num">Out</b> today`
            : `<b class="num">${release.days}</b> ${release.days === 1 ? "day" : "days"}`
      }</p>
      <h3 class="panel__title">${title}</h3>
      <p class="tile__meta">${escapeAttr(platformNames(game.platforms, game.gen))}${game.date ? `, ${escapeAttr(game.window)}` : ""}</p>
      <p class="next-game__note">${escapeAttr(game.note)}</p>
      <div class="btn-row">
        <button type="button" class="btn btn--small" data-game-key="${escapeAttr(gameKey(game.title))}">${headlines ? `${headlines} headline${headlines === 1 ? "" : "s"}` : "Details"}</button>
        ${game.date ? calendarButton({ id: game.title, title: game.title, date: game.date, kind: "Game" }) : ""}
      </div>
    </article>`;
}

// One card per machine, with what's played on it.
function rigCard(rig) {
  const owned = GAMES.filter(g => g.platforms.some(p => rig.platforms.includes(p)));
  const art = owned.filter(g => g.cover).slice(0, 6);
  return `
    <article class="panel rig">
      <div class="rig__logo${rig.darkLogo ? " rig__logo--flip" : ""}"><img src="${escapeAttr(assetUrl(`console-logos/${rig.logo}`))}" alt="" loading="lazy" /></div>
      <h3 class="panel__title">${escapeAttr(rig.name)}</h3>
      <p class="tile__meta">${rig.services.map(escapeAttr).join(", ")}</p>
      <div class="rig__covers" aria-hidden="true">
        ${art.map(g => `<img src="${escapeAttr(gameCoverUrl(g.cover))}" alt="" loading="lazy" />`).join("")}
      </div>
      <button class="btn btn--small" type="button" data-game-platform="${escapeAttr(rig.platforms[0])}">Show its games</button>
    </article>`;
}

export function filterGames({ platform = "all", search = "" } = {}) {
  const q = String(search).trim().toLowerCase();
  return GAMES.filter(g => {
    if (platform !== "all" && !g.platforms.includes(platform)) return false;
    if (q && !g.title.toLowerCase().includes(q)) return false;
    return true;
  });
}

// The library is the archive, not the headline — show a slice of it by default
// so the page leads with upcoming releases and news. Filtering or searching
// opts out of the cap, since by then the visitor is deliberately digging.
const LIBRARY_PREVIEW = 12;

function visibleGames(state) {
  const list = filterGames(state);
  const browsing =
    (state.platform && state.platform !== "all") || String(state.search || "").trim();

  if (state.showAllGames || browsing) {
    return { shown: list, total: list.length, hidden: 0 };
  }
  return {
    shown: list.slice(0, LIBRARY_PREVIEW),
    total: list.length,
    hidden: Math.max(list.length - LIBRARY_PREVIEW, 0)
  };
}

function showAllButton(hidden) {
  if (!hidden) return "";
  return `<button class="btn" type="button" data-games-show-all>Show all ${GAMES.length} games</button>`;
}

// Re-renders just the grid + count, so typing in the search box doesn't
// rebuild the whole page (and lose focus) on every keystroke.
export function renderGamesResults(state) {
  const grid = document.querySelector("#gamesGrid");
  const count = document.querySelector("#gamesCount");
  const more = document.querySelector("#gamesMore");
  if (!grid) return;

  const { shown, total, hidden } = visibleGames(state);
  grid.innerHTML = shown.length
    ? shown.map(g => gameCard(g)).join("")
    : `<p class="empty">No games match. Clear the search or pick another console.</p>`;
  if (count) count.textContent = `${shown.length} of ${GAMES.length}`;
  if (more) more.innerHTML = showAllButton(hidden);

  return { total, hidden };
}

export default state => {
  const platform = state.platform || "all";
  const { shown, hidden } = visibleGames(state);

  return html`
    <main class="page" id="main" tabindex="-1">
      ${pageHead({
        title: "Games",
        note: `What's coming, what's being written about it, and the ${GAMES.length} games on James's own shelf.`,
        wall: shelfGames(9).map(g => gameCoverUrl(g.cover))
      })}

      <section class="band">
        ${sectionHead({ title: "Coming next", note: "Dates move. These are the latest announced." })}
        <div class="trio">${upcomingCards(state.news)}</div>
      </section>

      <div class="band">
        ${wire(state.news, { id: "gamesNews", title: "Gaming news", loading: state.newsLoading })}
      </div>

      <section class="band">
        ${sectionHead({ title: "The library", note: `${GAMES.length} games across ${RIGS.length} machines.`, aside: `<span class="sec-count" id="gamesCount" aria-live="polite">${shown.length} of ${GAMES.length}</span>` })}
        <div class="trio">${RIGS.map(rigCard).join("")}</div>

        <div class="filters filters--line" id="gamesFilters">
          <div class="chips" role="group" aria-label="Console">${filterChips(platform)}</div>
          <label class="field field--search">
            <span class="sr-only">Search games</span>
            <input id="gamesSearch" type="search" placeholder="Search the library" value="${escapeAttr(state.search || "")}" />
          </label>
        </div>

        <div class="tiles" id="gamesGrid">
          ${shown.length ? shown.map(g => gameCard(g)).join("") : `<p class="empty">No games match. Clear the search or pick another console.</p>`}
        </div>
        <div class="more" id="gamesMore">${showAllButton(hidden)}</div>
      </section>
    </main>
  `;
};
