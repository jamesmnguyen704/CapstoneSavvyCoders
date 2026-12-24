// File: views/myList.js
// Purpose: My List: movies saved on this device, plus the owner-only account
//          panels (?tab=users, ?tab=bots).
// Notes:   Saved movies live in localStorage (services/watchlist.js). About has
//          its own page now; index.js sends old ?tab=about links there.

import html from "html-literal";
import { listWatchlist } from "../services/watchlist.js";
import { movieCard } from "./_cards";
import { esc, pageHead, posterUrl } from "./_ui";

// Saved items are a compact copy (id, title, poster_path, year, vote_average).
// Reshape to the field names movieCard() reads.
function toCardMovie(item) {
  return { ...item, release_date: item.year ? `${item.year}-01-01` : "" };
}

function activeTab(showAdmin) {
  const tab = new URLSearchParams(window.location.search).get("tab");
  return showAdmin && (tab === "users" || tab === "bots") ? tab : "list";
}

function tabBar(active) {
  const tab = (key, label) =>
    `<button role="tab" type="button" class="chip mylist-tab${active === key ? " is-on" : ""}" data-tab="${key}" aria-selected="${active === key}">${label}</button>`;
  return `<div class="chips" role="tablist" aria-label="My List sections">${tab("list", "My List")}${tab("users", "Visitors")}${tab("bots", "Character accounts")}</div>`;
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
    : items.length
      ? `${items.length} saved ${items.length === 1 ? "movie" : "movies"}, kept on this device. No account needed.`
      : "Movies you save show up here. They stay on this device, no account needed.";

  const pick = !people && items.length > 1 ? `<button type="button" class="btn btn--main" data-pick-one><i class="fa-solid fa-shuffle" aria-hidden="true"></i> Pick one for me</button>` : "";

  const posters = items.filter(i => i.poster_path).map(i => posterUrl(i.poster_path));

  const body = people
    ? accounts(people)
    : items.length
      ? `<div class="tiles">${items.map(i => movieCard(toCardMovie(i))).join("")}</div>`
      : `
        <div class="panel panel--center">
          <h2 class="sec-title">Nothing saved yet</h2>
          <p>Tap the bookmark on any movie poster to save it.</p>
          <a class="btn btn--main" href="/" data-navigo>Browse movies</a>
        </div>`;

  return html`
    <main class="page" id="main" tabindex="-1">
      ${pageHead({ title: "My List", note, wall: posters.length > 4 ? posters : true, tools: `${showAdmin ? tabBar(active) : ""}${pick ? `<div class="btn-row">${pick}</div>` : ""}` })}
      <section class="band">${body}</section>
    </main>
  `;
};
