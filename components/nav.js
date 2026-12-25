// File: components/nav.js
// Purpose: The top bar: logo, pages, movie search, account links.
// Notes:   Under 1180px the pages, account links and intro move into the menu,
//          and search opens from its own button. Handlers are in index.js.
import html from "html-literal";
import navItem, { navItemsData, mobileMenu } from "./navItems.js";
import { esc } from "../views/_ui.js";

function accountName() {
  const token = localStorage.getItem("token");
  if (!token) return null;
  try {
    return JSON.parse(atob(token.split(".")[1])).username || "Profile";
  } catch (err) {
    console.error("Token decode failed:", err);
    return "Profile";
  }
}

export default () => {
  const path = window.location.pathname;
  const name = accountName();
  const here = url => (path === url ? ' aria-current="page"' : "");

  return html`
    <nav class="navbar" aria-label="Main">
      <button
        class="nav-icon nav-icon--menu"
        id="${mobileMenu.menuId}"
        type="button"
        aria-label="Menu"
        aria-expanded="false"
        aria-controls="${mobileMenu.navLinksId}"
      >
        <i class="fa-solid fa-bars" aria-hidden="true"></i>
      </button>
      <a href="/" data-navigo class="logo"${here("/")}>Cinemetrics</a>

      <div class="nav-drawer" id="${mobileMenu.navLinksId}">
        <ul class="nav-links">
          ${navItemsData.map(item => navItem(item, path)).join("")}
        </ul>
        <div class="nav-more">
          <button id="playIntroNavBtn" type="button" class="nav-text">Play intro</button>
          ${
            name
              ? `<a href="/profile" data-navigo class="nav-text"${here("/profile")}>${esc(name)}</a>`
              : `<a href="/login" data-navigo class="nav-text" data-needs-accounts${here("/login")}>Log in</a>
                 <a href="/signup" data-navigo class="btn btn--main btn--small" data-needs-accounts>Sign up</a>`
          }
        </div>
      </div>

      <div class="nav-search" id="navSearchBox">
        <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
        <input id="navSearch" type="search" autocomplete="off" placeholder="Search movies, TV" aria-label="Search movies and shows"
          role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="navSearchResults" />
        <div id="navSearchResults" class="nav-search-results" role="listbox" aria-label="Movies and shows found"></div>
      </div>
      <button class="nav-icon nav-icon--search" id="searchToggle" type="button" aria-label="Search movies and shows" aria-expanded="false" aria-controls="navSearchBox">
        <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
      </button>
    </nav>
  `;
};
