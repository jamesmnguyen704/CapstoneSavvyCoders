// File: views/_comingUp.js
// Purpose: "Coming up", movies and games on one dated list, each with the days
//          left and a button that saves the date to the visitor's own calendar.

import { UPCOMING } from "./_gamesData.js";
import { comingUp } from "../services/calendar.js";
import { encodeMovie } from "./_cards.js";
import { esc, sectionHead } from "./_ui.js";

const FIRST = 12;

// "Fri, Dec 25" this year, "Jan 8, 2027" after that.
const shortDate = iso => {
  const day = new Date(`${iso}T00:00:00`);
  return day.getFullYear() === new Date().getFullYear()
    ? day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
    : day.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

export function calendarButton(row) {
  const data = esc(JSON.stringify({ id: row.id, title: row.title, date: row.date, kind: row.kind }));
  return `<button type="button" class="btn btn--small" data-ics="${data}" aria-label="Add date of ${esc(row.title)} to your calendar"><i class="fa-regular fa-calendar-plus" aria-hidden="true"></i> Add date</button>`;
}

export function rowMarkup(row, hidden) {
  const count = row.days === 0 ? `<b>Out</b><span>today</span>` : `<b>${row.days}</b><span>${row.days === 1 ? "day" : "days"}</span>`;
  const thumb = row.poster
    ? `<img class="soon__pic" src="https://image.tmdb.org/t/p/w154${esc(row.poster)}" alt="" loading="lazy" />`
    : `<span class="soon__pic is-missing" aria-hidden="true"><i class="fa-solid fa-gamepad"></i></span>`;
  const title = row.movie
    ? `<a class="soon__title info-btn" href="/movie/${row.id}" data-id="${row.id}">${esc(row.title)}</a>`
    : `<span class="soon__title">${esc(row.title)}</span>`;
  return `
    <li class="soon__row"${hidden ? " hidden" : ""}>
      <span class="soon__days">${count}</span>
      ${thumb}
      <span class="soon__text">
        ${title}
        <span class="soon__when">${row.kind}, ${shortDate(row.date)}</span>
      </span>
      <span class="soon__acts">
        ${
          row.movie
            ? `<button class="icon-btn card-bookmark" type="button" aria-label="Add to My List" data-movie='${encodeMovie(row.movie)}'><i class="fa-regular fa-bookmark"></i></button>`
            : ""
        }
        ${calendarButton(row)}
      </span>
    </li>`;
}

// `limit` and `more` are for Home, which shows a few dates and links to the rest.
export function comingUpSection(releases, { limit = FIRST, more = null } = {}) {
  const movies = [...(releases.movies2026 || []), ...(releases.movies2027 || []), ...(releases.popular || [])];
  const rows = comingUp(movies, UPCOMING);
  if (!rows.length) return "";
  return `
    <section class="band" id="comingUp">
      ${sectionHead({ title: "Coming up", note: "Movies and games on their way, soonest first. Dates move, so check again closer to the day." })}
      <ol class="soon">${(more ? rows.slice(0, limit) : rows).map((r, i) => rowMarkup(r, i >= limit)).join("")}</ol>
      ${
        rows.length <= limit
          ? ""
          : more
            ? `<a class="btn" href="${more}" data-navigo data-to-dates>See all ${rows.length} dates</a>`
            : `<button type="button" class="btn" data-soon-more>Show ${rows.length - limit} more dates</button>`
      }
    </section>`;
}
