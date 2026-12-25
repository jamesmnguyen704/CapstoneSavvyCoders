// File: views/_log.js
// Purpose: "I watched this": the button and form on a title, and the lines that
//          show what was logged. The diary page uses the same lines and form.
// Notes:   Saving goes through services/diary.js, which announces every change
//          (diary:change). Clicks are handled once, in attachLog.
import { esc } from "./_ui.js";
import { isoDay } from "../services/calendar.js";
import { weekDay } from "../services/week.js";
import { entriesFor, listDiary, logWatched, removeEntry, starText, updateEntry } from "../services/diary.js";
import { inWatchlist, removeFromWatchlist, typeOf } from "../services/watchlist.js";

export const starRow = rating =>
  rating ? `<span class="rated" role="img" aria-label="${starText(rating)}" style="--share:${rating * 20}%"></span>` : "";

export const heart = liked => (liked ? `<i class="fa-solid fa-heart log__heart" role="img" aria-label="Loved it"></i>` : "");

const dayWithYear = iso => (iso.slice(0, 4) === String(new Date().getFullYear()) ? weekDay(iso) : `${weekDay(iso)}, ${iso.slice(0, 4)}`);

const logLine = e => `
  <li class="log__line" data-entry="${esc(e.entry)}">
    <span class="log__day">Watched ${dayWithYear(e.watchedOn)}</span>
    ${starRow(e.rating)}${heart(e.liked)}
    <button type="button" class="log__edit" data-log-edit="${esc(e.entry)}" aria-label="Edit your entry for ${esc(e.title)}">Edit</button>
    ${e.note ? `<p class="log__note">${esc(e.note)}</p>` : ""}
  </li>`;

// Ten halves, so half stars work by tap, mouse and arrow keys alike.
function starPicker(rating) {
  const halves = Array.from({ length: 10 }, (_, i) => (i + 1) / 2);
  return `
    <fieldset class="stars">
      <legend>Your stars</legend>
      <div class="stars__row">
        ${halves
          .map(v => `<label class="stars__half"><input type="radio" name="rating" value="${v}"${v === rating ? " checked" : ""} /><span class="sr-only">${starText(v)}</span></label>`)
          .join("")}
      </div>
      <button type="button" class="log__edit" data-log-clear>No stars</button>
    </fieldset>`;
}

function logForm(item, entry = null) {
  const today = isoDay(new Date());
  const saved = !entry && inWatchlist(item.id, typeOf(item));
  return `
    <form class="log__form" data-log-form="${entry ? esc(entry.entry) : ""}" aria-label="${entry ? "Edit" : "Log"} ${esc(item.title)}">
      ${starPicker(entry?.rating)}
      <label class="field">Day you watched it
        <input type="date" name="watchedOn" value="${entry?.watchedOn || today}" max="${today}" required />
      </label>
      <label class="field">Note (only you see this)
        <textarea name="note" rows="2" maxlength="500">${esc(entry?.note || "")}</textarea>
      </label>
      <label class="tick"><input type="checkbox" name="liked"${entry?.liked ? " checked" : ""} /> Loved it</label>
      ${saved ? `<label class="tick"><input type="checkbox" name="unsave" checked /> Take it off My List</label>` : ""}
      <div class="btn-row">
        <button class="btn btn--main">${entry ? "Save changes" : "Save to diary"}</button>
        <button type="button" class="btn" data-log-cancel>Cancel</button>
        ${entry ? `<button type="button" class="btn" data-log-remove="${esc(entry.entry)}">Remove from diary</button>` : ""}
      </div>
    </form>`;
}

const itemOf = el => JSON.parse(el.closest("[data-log-item]").dataset.logItem);

function boxMarkup(item) {
  const entries = entriesFor(item.id, typeOf(item));
  return `
    <button type="button" class="btn" data-log-open><i class="fa-solid fa-eye" aria-hidden="true"></i> ${entries.length ? "I watched it again" : "I watched this"}</button>
    ${entries.length ? `<ul class="log">${entries.map(logLine).join("")}</ul>` : ""}`;
}

// In a title's row of buttons, on its page and in its pop-up.
export function logBox(title) {
  const item = {
    id: title.id,
    type: typeOf(title),
    title: title.title || title.name,
    release_date: title.release_date || title.first_air_date || "",
    poster_path: title.poster_path || null,
    runtime: title.runtime || null
  };
  return `<div class="log-box" data-log-box data-log-item="${esc(JSON.stringify(item))}">${boxMarkup(item)}</div>`;
}

// `toast` shows a message. `repaint` redraws the diary page when it's showing.
export function attachLog({ toast, repaint }) {
  const draw = () => {
    document.querySelectorAll("[data-log-box]").forEach(box => (box.innerHTML = boxMarkup(itemOf(box))));
    repaint();
  };
  window.addEventListener("diary:change", draw);

  // Where the keyboard goes once the form it was in is gone.
  const land = (item, entry) => {
    const line = entry && document.querySelector(`[data-entry="${CSS.escape(entry)}"] [data-log-edit]`);
    const box = [...document.querySelectorAll("[data-log-box]")].find(b => itemOf(b).id === item.id);
    (line || box?.querySelector("[data-log-open]") || document.querySelector("#main"))?.focus();
  };

  document.addEventListener("click", e => {
    const hit = name => e.target.closest(`[data-log-${name}]`);
    if (hit("open")) {
      const box = hit("open").closest("[data-log-box]");
      box.innerHTML = logForm(itemOf(box));
      box.querySelector("[name=rating][value='3']").focus({ preventScroll: true });
      box.querySelector("form").scrollIntoView({ block: "nearest" });
    } else if (hit("edit")) {
      const entry = listDiary().find(x => x.entry === hit("edit").dataset.logEdit);
      if (!entry) return;
      const line = hit("edit").closest("[data-entry]");
      line.classList.add("is-open");
      line.innerHTML = logForm(entry, entry);
      line.querySelector("[name=rating]:checked, [name=rating][value='3']").focus({ preventScroll: true });
      line.querySelector("form").scrollIntoView({ block: "nearest" });
    } else if (hit("clear")) {
      hit("clear").closest("form").querySelectorAll("[name=rating]").forEach(r => (r.checked = false));
    } else if (hit("cancel")) {
      const form = hit("cancel").closest("form");
      const item = itemOf(form);
      const { logForm: entry } = form.dataset;
      draw();
      land(item, entry);
    } else if (hit("remove")) {
      const item = itemOf(hit("remove"));
      removeEntry(hit("remove").dataset.logRemove);
      toast(`${item.title} removed from your diary`, "info");
      land(item);
    }
  });

  document.addEventListener("submit", e => {
    const form = e.target.closest("[data-log-form]");
    if (!form) return;
    e.preventDefault();
    const item = itemOf(form);
    const said = new FormData(form);
    const entry = { rating: said.get("rating"), liked: said.has("liked"), note: said.get("note"), watchedOn: said.get("watchedOn") };
    const editing = form.dataset.logForm;
    const saved = editing || logWatched(item, entry).entry;
    if (editing) updateEntry(editing, entry);
    else if (said.has("unsave")) removeFromWatchlist(item.id, typeOf(item));
    toast(editing ? "Diary updated" : `${item.title} is in your diary`, "success");
    land(item, saved);
  });
}
