// File: components/footer.js
// Purpose: Site footer: pages, the two pages that aren't in the menu, credits.
import html from "html-literal";
import { navItemsData } from "./navItems.js";

export default () => html`
  <footer class="site-footer">
    <div class="site-footer__in">
      <nav class="site-footer__nav" aria-label="Footer">
        <a href="/" data-navigo>Movies</a>
        ${navItemsData.map(i => `<a href="${i.url}" data-navigo${i.accounts ? " data-needs-accounts" : ""}>${i.text}</a>`).join("")}
        <a href="/big-screen" data-navigo>Big Screen for TV</a>
        <a href="/privacy" data-navigo>Privacy</a>
      </nav>
      <p>
        This product uses the TMDB API but is not endorsed or certified by
        <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">TMDB</a>.
        Streaming availability from JustWatch.
      </p>
      <p>&copy; ${new Date().getFullYear()} Cinemetrics, built by James Nguyen.</p>
    </div>
  </footer>
`;
