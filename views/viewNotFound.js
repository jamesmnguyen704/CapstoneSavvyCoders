// File: views/viewNotFound.js
// Purpose: The not-found page, shown for typos and dead links.
import html from "html-literal";
import { pageHead } from "./_ui";

export default () => html`
  <main class="page" id="main" tabindex="-1">
    ${pageHead({
      wall: true,
      title: "This page isn't playing",
      note: "The link is broken or the page has moved. Search for a movie above, or start from one of these.",
      tools: `
        <div class="btn-row">
          <a class="btn btn--main" href="/" data-navigo>Movies</a>
          <a class="btn" href="/tv" data-navigo>TV</a>
          <a class="btn" href="/theaters" data-navigo>In Theaters</a>
          <a class="btn" href="/marvel" data-navigo>Marvel</a>
          <a class="btn" href="/games" data-navigo>Games</a>
        </div>`
    })}
  </main>
`;
