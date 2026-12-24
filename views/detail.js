// File: views/detail.js
// Purpose: A movie or show on its own page (/movie/872585, /show/1396), for
//          shared links and search engines. index.js fills #detailPage with the
//          same content the pop-up shows.
import html from "html-literal";

export default () => html`
  <main class="page" id="main" tabindex="-1">
    <div class="detail" id="detailPage" aria-live="polite"><p class="info-modal-loading">Loading…</p></div>
  </main>
`;
