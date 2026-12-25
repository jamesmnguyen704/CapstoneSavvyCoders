// File: views/postMaker.js
// Purpose: The post maker: one picture and the words to go with it, made from this
//          week's facts, for James to post by hand.
// Notes:   Not in the menu and not in search engines. It never posts anything: it
//          has no account, no key and no connection to any social app.
import html from "html-literal";
import { esc, pageHead } from "./_ui";
import { captions, longDay, thisWeek, weekDay, weekLabel } from "../services/week";
import { saveFile } from "../services/saveFile";

const KINDS = { week: "Out this week", countdown: "Countdown", service: "Most-watched shows", versus: "Keep one of two" };
const MOST = 500;

// Films people can have seen already.
const known = week => week.trending.filter(f => f.date && f.date <= week.to);

function pick(list, not = []) {
  const left = list.filter(f => !not.includes(f));
  return left[Math.floor(Math.random() * left.length)];
}

export function newPair(state) {
  const films = known(thisWeek(state.saved));
  const a = pick(films, state.pair || []) || films[0];
  state.pair = films.length > 1 ? [a, pick(films, [a])] : null;
}

// What to draw and what to say. null when there's nothing true to post.
function post(state) {
  const week = thisWeek(state.saved);
  const words = captions(week);
  if (state.kind === "week") return words.week && { words: words.week, facts: { films: week.opening, label: weekLabel(week), dayOf: f => weekDay(f.date) } };
  if (state.kind === "service") return words.service && { words: words.service, facts: { tops: week.tops } };
  if (state.kind === "versus") {
    if (!state.pair) newPair(state);
    return state.pair && { words: words.versus(...state.pair), facts: { pair: state.pair } };
  }
  const soon = [...week.opening.filter(f => f.days >= 0), ...week.next];
  // Opens on the biggest film of the next two months, not just the nearest one.
  const [biggest] = soon.filter(f => f.days > 0 && f.days <= 60).sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  const film = soon.find(f => String(f.id) === String(state.film)) || biggest || soon[0];
  return film && { words: words.countdown(film), facts: { film, day: longDay(film.date) }, soon, film };
}

function options(state, made) {
  if (state.kind === "countdown" && made) {
    return `<label class="field">Which movie
      <select data-post-film>${made.soon.map(f => `<option value="${f.id}"${f.id === made.film.id ? " selected" : ""}>${esc(f.title)}, ${weekDay(f.date)}</option>`).join("")}</select>
    </label>`;
  }
  return state.kind === "versus" && made ? `<button type="button" class="btn" data-post-pair><i class="fa-solid fa-shuffle" aria-hidden="true"></i> Another pair</button>` : "";
}

function body(state) {
  if (!state.saved) return `<p class="empty">${state.failed ? "This week's list didn't load. Refresh in a minute to try again." : "Getting this week's list…"}</p>`;
  const made = post(state);
  if (!made) return `<p class="empty">Nothing to post for this one right now. Try another above.</p>`;
  return `
    <div class="maker">
      <canvas class="maker__pic" id="postPicture" width="1080" height="1350" role="img" aria-label="Picture for the post: ${esc(made.words.split("\n")[0])}"></canvas>
      <div class="maker__side">
        ${options(state, made)}
        <label class="field">Words
          <textarea id="postWords" rows="11" maxlength="${MOST}">${esc(made.words)}</textarea>
          <small id="postCount">${made.words.length} of ${MOST} characters</small>
        </label>
        <div class="btn-row">
          <button type="button" class="btn btn--main" data-post-copy>Copy words</button>
          <button type="button" class="btn" data-post-save>Save picture</button>
          <button type="button" class="btn" data-post-share hidden>Share both</button>
        </div>
      </div>
    </div>`;
}

export default state => html`
  <main class="page" id="main" tabindex="-1">
    ${pageHead({
      title: "Post maker",
      note: "Pick a post, read it over, then copy the words and save the picture. Nothing here posts by itself.",
      wall: true,
      tools: `<div class="chips" role="group" aria-label="Kind of post">${Object.entries(KINDS)
        .map(([key, name]) => `<button type="button" class="chip${key === state.kind ? " is-on" : ""}" aria-pressed="${key === state.kind}" data-post-kind="${key}">${name}</button>`)
        .join("")}</div>`
    })}
    <section class="band" id="postMaker">${body(state)}</section>
  </main>
`;

const file = () =>
  new Promise((done, failed) => {
    document.querySelector("#postPicture").toBlob(b => (b ? done(new File([b], "cinemetrics-post.png", { type: "image/png" })) : failed(new Error("no picture"))), "image/png");
  });

async function draw(state) {
  const made = state.saved && post(state);
  const canvas = document.querySelector("#postPicture");
  if (!made || !canvas) return;
  const { drawPost } = await import("../services/postPicture");
  await drawPost(canvas, state.kind, made.facts);
  canvas.dataset.drawn = state.kind;
  const share = document.querySelector("[data-post-share]");
  if (share && navigator.canShare?.({ files: [new File([], "a.png", { type: "image/png" })] })) share.hidden = false;
}

export function renderPostMaker(state) {
  const el = document.querySelector("#postMaker");
  if (!el) return;
  el.innerHTML = body(state);
  document.querySelectorAll("[data-post-kind]").forEach(b => {
    b.classList.toggle("is-on", b.dataset.postKind === state.kind);
    b.setAttribute("aria-pressed", b.dataset.postKind === state.kind);
  });
  draw(state).catch(err => {
    console.error("POST PICTURE ERR:", err);
    document.querySelector("#postCount")?.insertAdjacentHTML("afterend", `<small role="alert">The picture couldn't be drawn. Refresh to try again.</small>`);
  });
}

export function attachPostMaker(state, toast) {
  const words = () => document.querySelector("#postWords").value;
  document.addEventListener("click", async e => {
    const hit = name => e.target.closest(`[data-post-${name}]`);
    if (hit("kind")) {
      state.kind = hit("kind").dataset.postKind;
      renderPostMaker(state);
    } else if (hit("pair")) {
      newPair(state);
      renderPostMaker(state);
      document.querySelector("[data-post-pair]")?.focus();
    } else if (hit("copy")) {
      try {
        await navigator.clipboard.writeText(words());
        toast("Words copied", "success");
      } catch {
        document.querySelector("#postWords").select();
        toast("Couldn't copy by itself. The words are selected, so copy them now.", "info", 5000);
      }
    } else if (hit("save")) {
      saveFile("cinemetrics-post.png", await file());
      toast("Picture saved", "success");
    } else if (hit("share")) {
      navigator.share({ files: [await file()], text: words() }).catch(() => {});
    }
  });
  document.addEventListener("change", e => {
    if (!e.target.matches("[data-post-film]")) return;
    state.film = e.target.value;
    renderPostMaker(state);
    document.querySelector("[data-post-film]").focus();
  });
  document.addEventListener("input", e => {
    if (e.target.id === "postWords") document.querySelector("#postCount").textContent = `${e.target.value.length} of ${MOST} characters`;
  });
}
