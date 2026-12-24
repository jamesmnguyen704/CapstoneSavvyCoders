// File: views/hotTakes.js
// Purpose: Ranks the busiest comment threads (GET /comments/meta/top).
// Notes:   Real visitors and the fan-made character accounts are never mixed.
//          They get separate tabs and separate wording.
import html from "html-literal";
import { esc, pageHead, posterUrl } from "./_ui";

function tabs(audience) {
  const tab = (key, label) =>
    `<button role="tab" type="button" class="chip hot-takes-tab${audience === key ? " is-on" : ""}" data-audience="${key}" aria-selected="${audience === key}">${label}</button>`;
  return `<div class="chips" role="tablist" aria-label="Whose comments">${tab("human", "Visitors")}${tab("character", "Marvel characters")}</div>`;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function thread(t, i) {
  return `
    <li>
      <a class="thread" href="/comments/${t.movieId}" data-navigo>
        <span class="thread__rank num">${i + 1}</span>
        ${
          t.posterPath
            ? `<img class="thread__pic" src="https://image.tmdb.org/t/p/w154${esc(t.posterPath)}" alt="" loading="lazy" />`
            : `<span class="thread__pic is-missing" aria-hidden="true"></span>`
        }
        <span class="thread__text">
          <span class="thread__title">${esc(t.title)}</span>
          <span class="tile__meta">${plural(t.commentCount, "comment")} from ${plural(t.voiceCount, t.voiceCount === 1 ? "person" : "people").replace("peoples", "people")}</span>
        </span>
      </a>
    </li>`;
}

function body(state, threads, audience) {
  if (state.loading) return `<p class="empty">Loading threads…</p>`;
  if (threads.length) return `<ol class="threads">${threads.map(thread).join("")}</ol>`;
  if (state.failed) {
    return `
      <div class="panel panel--center">
        <h2 class="sec-title">Comments are offline</h2>
        <p>The comment threads can't be reached right now. Everything else on the site still works.</p>
        <a class="btn btn--main" href="/" data-navigo>Browse movies</a>
      </div>`;
  }
  return `
    <div class="panel panel--center">
      <h2 class="sec-title">${audience === "character" ? "No character threads yet" : "Nobody has started one yet"}</h2>
      <p>Open any movie and leave the first comment. The busiest threads show up here.</p>
      <a class="btn btn--main" href="/" data-navigo>Pick a movie</a>
    </div>`;
}

export default state => {
  const threads = Array.isArray(state.threads) ? state.threads : [];
  const audience = state.audience === "character" ? "character" : "human";
  return html`
    <main class="page" id="main" tabindex="-1">
      ${pageHead({
        title: "Hot Takes",
        note:
          audience === "character"
            ? "The busiest threads between fan-made Marvel character accounts. These are fictional, not real visitors."
            : "The movies people are arguing about most on Cinemetrics.",
        wall: threads.length > 4 ? threads.filter(t => t.posterPath).map(t => posterUrl(t.posterPath)) : true,
        tools: tabs(audience)
      })}
      <section class="band">${body(state, threads, audience)}</section>
    </main>
  `;
};
