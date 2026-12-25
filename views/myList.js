// File: views/myList.js
// Purpose: My List: movies and shows saved on this device, the diary of what was
//          watched (?tab=diary) and its numbers (?tab=stats), plus the owner-only
//          account panels (?tab=users, ?tab=bots).
// Notes:   Saved titles live in localStorage (services/watchlist.js). Where each
//          one streams arrives after the page does (index.js, loadWhereToWatch).
//          About has its own page now; index.js sends old ?tab=about links there.

import html from "html-literal";
import { listWatchlist, typeOf } from "../services/watchlist.js";
import { asSeenBy, myServices, onMyServices } from "../services/myServices.js";
import { movieCard, showCard } from "./_cards";
import { diaryBody, statsBody } from "./_diary";
import { PICK_FIRST, servicePicker, serviceSwitch } from "./_services";
import { esc, pageHead, posterUrl } from "./_ui";

export const listKey = item => `${typeOf(item)}:${item.id}`;

// Saved items are a compact copy (id, type, title, poster_path, year,
// vote_average). Reshape to the field names the cards read.
export function savedCard(item, where) {
  const saved = { ...item, availability: asSeenBy(where?.[listKey(item)], myServices()) };
  return typeOf(item) === "show"
    ? showCard({ ...saved, name: item.title, first_air_date: item.year ? `${item.year}-01-01` : "" }, { meta: `${item.year ? `${item.year}, ` : ""}TV show` })
    : movieCard({ ...saved, release_date: item.year ? `${item.year}-01-01` : "" });
}

// Movies and TV are only worth telling apart when the list has both.
const hasBoth = items => new Set(items.map(typeOf)).size > 1;

// What the page is showing once its filters are applied. "Pick one for me"
// picks from this too.
export function shownItems(state) {
  const items = listWatchlist();
  const mine = myServices();
  const kind = hasBoth(items) ? state.kind : "all";
  return items.filter(i => (kind === "all" || typeOf(i) === kind) && (!state.mine || onMyServices(state.where?.[listKey(i)], mine)));
}

function filters(state, items) {
  const n = kind => items.filter(i => typeOf(i) === kind).length;
  const chip = (kind, label, count) =>
    `<button type="button" class="chip${state.kind === kind ? " is-on" : ""}" aria-pressed="${state.kind === kind}" data-list-kind="${kind}">${label} <span class="chip__n">${count}</span></button>`;
  return `
    <div class="filters">
      ${hasBoth(items) ? `<div class="chips" role="group" aria-label="Show">${chip("all", "Everything", items.length)}${chip("movie", "Movies", n("movie"))}${chip("show", "TV shows", n("show"))}</div>` : ""}
      ${serviceSwitch("list", state.mine)}
      ${state.mine ? servicePicker("list") : ""}
    </div>`;
}

function listBody(state) {
  const items = listWatchlist();
  if (!items.length) {
    return `
        <div class="panel panel--center">
          <h2 class="sec-title">Nothing saved yet</h2>
          <p>Tap the bookmark on any movie or show to save it.</p>
          <a class="btn btn--main" href="/" data-navigo>Browse movies</a>
          <a class="btn" href="/tv" data-navigo>Browse TV</a>
        </div>`;
  }
  let grid;
  if (state.mine && !myServices().length) grid = PICK_FIRST;
  else if (state.mine && !state.where) {
    grid = state.whereFailed
      ? `<p class="empty">Couldn't check where these are streaming. Refresh in a minute to try again.</p>`
      : `<p class="empty">Checking where these are streaming…</p>`;
  } else {
    const shown = shownItems(state);
    grid = shown.length
      ? `<div class="tiles">${shown.map(i => savedCard(i, state.where)).join("")}</div>`
      : `<p class="empty">Nothing on your list is on those services right now.</p>`;
  }
  return filters(state, items) + grid;
}

const TABS = { list: listBody, diary: diaryBody, stats: statsBody };

// Repaints the tab in place, so the page doesn't jump when a filter changes.
export function renderMyList(state) {
  const el = document.querySelector("#myListBody");
  if (el) el.innerHTML = TABS[el.dataset.shows](state);
}

function activeTab(showAdmin) {
  const tab = new URLSearchParams(window.location.search).get("tab");
  return tab in TABS || (showAdmin && (tab === "users" || tab === "bots")) ? tab : "list";
}

function tabBar(active, showAdmin) {
  const tab = (key, label) =>
    `<button role="tab" type="button" class="chip mylist-tab${active === key ? " is-on" : ""}" data-tab="${key}" aria-selected="${active === key}">${label}</button>`;
  return `<div class="chips" role="tablist" aria-label="My List sections">${tab("list", "Saved")}${tab("diary", "Diary")}${tab("stats", "Stats")}${showAdmin ? tab("users", "Visitors") + tab("bots", "Character accounts") : ""}</div>`;
}

function accounts(users) {
  if (!users.length) return `<p class="empty">No accounts yet.</p>`;
  return `
    <ul class="admin-user-list">
      ${users
        .map(
          u => `
        <li class="admin-user-row">
          ${
            u.avatar
              ? `<img src="${esc(u.avatar)}" alt="" loading="lazy" />`
              : `<span class="admin-user-avatar-fallback" aria-hidden="true">${esc(u.username.charAt(0).toUpperCase())}</span>`
          }
          <span class="admin-user-name">${esc(u.username)}</span>
          <span class="admin-user-moviecount">${u.movieCount || 0} movies</span>
          <span class="admin-user-date">Joined ${new Date(u.createdAt).toLocaleDateString()}</span>
        </li>`
        )
        .join("")}
    </ul>`;
}

export default state => {
  const everyone = Array.isArray(state.adminUsers) ? state.adminUsers : [];
  const showAdmin = everyone.length > 0;
  const active = activeTab(showAdmin);
  const items = listWatchlist();

  const people = active === "users" ? everyone.filter(u => !u.isCharacter) : active === "bots" ? everyone.filter(u => u.isCharacter) : null;
  const note = people
    ? `${people.length} account${people.length === 1 ? "" : "s"}. Only you can see this.`
    : active !== "list"
      ? "What you've watched and what you thought of it. Kept on this device, no account needed."
    : items.length
      ? `${items.length} saved ${items.length === 1 ? "title" : "titles"}, kept on this device. No account needed.`
      : "Movies and shows you save show up here. They stay on this device, no account needed.";

  const pick = active === "list" && items.length > 1 ? `<button type="button" class="btn btn--main" data-pick-one><i class="fa-solid fa-shuffle" aria-hidden="true"></i> Pick one for me</button>` : "";

  const posters = items.filter(i => i.poster_path).map(i => posterUrl(i.poster_path));

  return html`
    <main class="page" id="main" tabindex="-1">
      ${pageHead({ title: "My List", note, wall: posters.length > 4 ? posters : true, tools: `${tabBar(active, showAdmin)}${pick ? `<div class="btn-row">${pick}</div>` : ""}` })}
      <section class="band"${people ? "" : ` id="myListBody" data-shows="${active}"`}>${people ? accounts(people) : TABS[active](state)}</section>
    </main>
  `;
};
