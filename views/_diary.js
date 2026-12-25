// File: views/_diary.js
// Purpose: The Diary and Stats tabs on My List.
// Notes:   Everything here is read from this device (services/diary.js).
import { heart, starRow } from "./_log.js";
import { esc, posterUrl, sectionHead } from "./_ui.js";
import { parseIsoDay } from "./_releaseState.js";
import { diaryStats, listDiary, starText } from "../services/diary.js";

const monthName = iso => parseIsoDay(iso).toLocaleDateString("en-US", { month: "long", year: "numeric" });
const weekdayName = iso => parseIsoDay(iso).toLocaleDateString("en-US", { weekday: "short" });

const linkTo = (e, inside) =>
  e.type === "show"
    ? `<a href="/show/${e.id}" data-show-id="${e.id}">${inside}</a>`
    : `<a class="info-btn" href="/movie/${e.id}" data-id="${e.id}">${inside}</a>`;

const row = e => `
  <li class="watch" data-entry="${esc(e.entry)}" data-log-item="${esc(JSON.stringify({ id: e.id, type: e.type, title: e.title }))}">
    <span class="watch__day"><b>${Number(e.watchedOn.slice(8))}</b><span>${weekdayName(e.watchedOn)}</span></span>
    ${e.poster_path ? `<img class="watch__pic" src="https://image.tmdb.org/t/p/w154${esc(e.poster_path)}" alt="" loading="lazy" />` : `<span class="watch__pic" aria-hidden="true"></span>`}
    <div class="watch__text">
      <h3 class="watch__title">${linkTo(e, esc(e.title))}${e.year ? ` <span>${e.type === "show" ? "TV, " : ""}${e.year}</span>` : ""}</h3>
      <p class="watch__said">${starRow(e.rating)}${heart(e.liked)}</p>
      ${e.note ? `<p class="log__note">${esc(e.note)}</p>` : ""}
    </div>
    <button type="button" class="btn btn--small" data-log-edit="${esc(e.entry)}" aria-label="Edit your entry for ${esc(e.title)}">Edit</button>
  </li>`;

const copies = any => `
  <section class="keep">
    ${sectionHead({ title: "Keep a copy", note: "Your diary and My List live in this browser only. Clearing its data, or changing phones, leaves them behind." })}
    <div class="btn-row">
      ${any ? `<button type="button" class="btn" data-diary-backup>Save a backup</button>` : ""}
      <label class="btn btn--file">Bring back a backup<input type="file" accept=".json,application/json" data-diary-restore /></label>
      ${any ? `<button type="button" class="btn" data-diary-letterboxd>Get a Letterboxd file</button>` : ""}
    </div>
    ${any ? `<p class="sec-note">The Letterboxd file has your movies, stars and notes, ready for the import page on letterboxd.com.</p>` : ""}
  </section>`;

export function diaryBody() {
  const entries = listDiary();
  if (!entries.length) {
    return `
      <div class="panel panel--center">
        <h2 class="sec-title">Your diary is empty</h2>
        <p>Open any movie or show and tap "I watched this". Give it stars, a date and a note if you like.</p>
        <a class="btn btn--main" href="/" data-navigo>Browse movies</a>
      </div>
      ${copies(false)}`;
  }
  const months = new Map();
  entries.forEach(e => months.set(e.watchedOn.slice(0, 7), [...(months.get(e.watchedOn.slice(0, 7)) || []), e]));
  return `
    ${[...months.values()].map(list => `<section class="watches"><h2 class="sec-title">${monthName(list[0].watchedOn)}</h2><ol>${list.map(row).join("")}</ol></section>`).join("")}
    ${copies(true)}`;
}

const number = (n, words) => `<div class="tally"><b>${n}</b><span>${words}</span></div>`;

function bars(title, items) {
  const most = Math.max(...items.map(i => i.n), 1);
  return `
    <section class="bars" aria-label="${title}">
      <h3 class="panel__title">${title}</h3>
      <ol>
        ${items.map(i => `<li><span class="bars__n">${i.n || ""}</span><span class="bars__bar" style="--tall:${Math.round((i.n / most) * 100)}%"></span><span class="bars__name" aria-hidden="true">${i.name}</span><span class="sr-only">${i.said}: ${i.n}</span></li>`).join("")}
      </ol>
    </section>`;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function statsBody(state) {
  const entries = listDiary();
  if (!entries.length) {
    return `
      <div class="panel panel--center">
        <h2 class="sec-title">No numbers yet</h2>
        <p>Log a movie or show you've watched and your year adds up here.</p>
        <a class="btn btn--main" href="/" data-navigo>Browse movies</a>
      </div>`;
  }
  const years = [...new Set(entries.map(e => e.watchedOn.slice(0, 4)))];
  const year = years.includes(state.year) ? state.year : years[0];
  const s = diaryStats(entries, year);
  return `
    ${
      years.length > 1
        ? `<div class="chips stats__years" role="group" aria-label="Year">${years.map(y => `<button type="button" class="chip${y === year ? " is-on" : ""}" aria-pressed="${y === year}" data-stats-year="${y}">${y}</button>`).join("")}</div>`
        : ""
    }
    ${sectionHead({ title: `Your ${year}` })}
    <div class="tallies">
      ${number(s.movies, s.movies === 1 ? "movie" : "movies")}
      ${number(s.shows, s.shows === 1 ? "show" : "shows")}
      ${s.hours ? number(s.hours, s.hours === 1 ? "hour of movies" : "hours of movies") : ""}
      ${s.average ? number(s.average, "average stars") : ""}
    </div>
    ${
      s.top.length
        ? `<section class="best">
      <h3 class="panel__title">Your highest rated</h3>
      <ol>${s.top
        .map(e => `<li>${linkTo(e, e.poster_path ? `<img src="${posterUrl(esc(e.poster_path))}" alt="${esc(e.title)}" loading="lazy" />` : `<span class="tile__blank">${esc(e.title)}</span>`)}${starRow(e.rating)}</li>`)
        .join("")}</ol>
    </section>`
        : ""
    }
    <div class="pair">
      ${bars("Watched each month", s.months.map((n, i) => ({ n, name: MONTHS[i][0], said: MONTHS[i] })))}
      ${s.average ? bars("How you rate", s.stars.map((n, i) => ({ n, name: i % 2 ? (i + 1) / 2 : "", said: starText((i + 1) / 2) }))) : ""}
    </div>`;
}
