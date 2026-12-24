// File: components/navItems.js
// Purpose: The site's pages, once, for the top menu and the footer.
import html from "html-literal";

export default function navItem(item, path) {
  const here = path === item.url;
  return html`
    <li>
      <a data-navigo href="${item.url}"${here ? ' aria-current="page"' : ""}>${item.text}</a>
    </li>
  `;
}

export const navItemsData = [
  { url: "/tv", text: "TV" },
  { url: "/theaters", text: "Theaters" },
  { url: "/marvel", text: "Marvel" },
  { url: "/games", text: "Games" },
  { url: "/hot-takes", text: "Hot Takes" },
  { url: "/my-list", text: "My List" },
  { url: "/about", text: "About" }
];

export const mobileMenu = {
  menuId: "menu-icon",
  navLinksId: "nav-links"
};
