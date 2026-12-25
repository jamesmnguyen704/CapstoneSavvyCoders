// File: views/thisWeek.js
// Purpose: This Week: what's out now, what's next, and the most-watched shows.
//          The page every social post links to, so it has to load every time.
// Notes:   Facts come from /api/this-week, a saved copy (netlify/lib/week.js).
import html from "html-literal";
import { saveButton, showCard } from "./_cards";
import { calendarButton, rowMarkup } from "./_comingUp";
import { esc, pageHead, relativeTime, sectionHead } from "./_ui";
import { thisWeek, weekDay, weekLabel } from "../services/week";

const TMDB = "https://image.tmdb.org/t/p";

const when = f => (f.days === 0 ? "Out today" : f.days < 0 ? `Out since ${weekDay(f.date)}` : `Out ${weekDay(f.date)}`);

function premiere(f) {
  const movie = { ...f, release_date: f.date };
  return `
    <article class="premiere">
      <a class="premiere__art info-btn" href="/movie/${f.id}" data-id="${f.id}" aria-hidden="true" tabindex="-1"><img src="${TMDB}/w342${esc(f.poster_path)}" alt="" /></a>
      <div class="premiere__text">
        <h3 class="premiere__title"><a class="info-btn" href="/movie/${f.id}" data-id="${f.id}">${esc(f.title)}</a></h3>
        <p class="premiere__when">${when(f)}</p>
        ${f.overview ? `<p class="premiere__story">${esc(f.overview)}</p>` : ""}
        <div class="btn-row">
          <button class="btn btn--main trailer-btn" type="button" data-id="${f.id}" data-title="${esc(f.title)}"><i class="fa-solid fa-play" aria-hidden="true"></i> Watch trailer</button>
          ${saveButton(movie)}
          ${f.days > 0 ? calendarButton({ id: f.id, title: f.title, date: f.date, kind: "Movie" }) : ""}
        </div>
      </div>
    </article>`;
}

function body(week) {
  const next = week.next.slice(0, 8).map(f => ({ kind: "Movie", id: f.id, title: f.title, date: f.date, days: f.days, poster: f.poster_path, movie: { ...f, release_date: f.date } }));
  const soonest = week.next[0];
  return `
    <section class="band">
      ${sectionHead({ title: "Out this week", note: "US dates. Open a title to see where it's playing." })}
      ${
        week.opening.length
          ? `<div class="premieres">${week.opening.map(premiere).join("")}</div>`
          : `<p class="empty">A quiet week: nothing big on the calendar.${soonest ? ` Next is ${esc(soonest.title)}, ${weekDay(soonest.date)}.` : ""}</p>`
      }
    </section>
    ${
      next.length
        ? `<section class="band">
      ${sectionHead({ title: "Next up", note: "Dates move, so check again closer to the day." })}
      <ol class="soon">${next.map(r => rowMarkup(r)).join("")}</ol>
      <a class="btn" href="/theaters" data-navigo data-to-dates>See every date</a>
    </section>`
        : ""
    }
    ${
      week.tops.length
        ? `<section class="band">
      ${sectionHead({ title: "Most-watched shows", note: "The biggest show you can stream on each service, by US viewing time in Nielsen's latest chart." })}
      <div class="tiles">${week.tops.map(s => showCard(s, { meta: esc(s.service) })).join("")}</div>
    </section>`
        : ""
    }`;
}

export default state => {
  const week = state.saved && thisWeek(state.saved);
  const lead = week && [...week.opening, ...week.next].find(f => f.backdrop_path);
  return html`
    <main class="page" id="main" tabindex="-1"${week || state.failed ? "" : ' aria-busy="true"'}>
      ${pageHead({
        title: "This Week",
        note: week ? `${weekLabel(week)}. Checked ${relativeTime(new Date(week.savedAt).toISOString())}.` : "What's out, what's next and what everyone's watching.",
        art: lead ? lead.backdrop_path : null,
        wall: lead ? null : true,
        tools: `<div class="btn-row"><button type="button" class="btn" data-share="/this-week" data-share-title="This week in movies and TV"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i> Share this page</button></div>`
      })}
      ${week ? body(week) : `<section class="band"><p class="empty">${state.failed ? "This week's list didn't load. Refresh in a minute to try again." : "Getting this week's list…"}</p></section>`}
    </main>
  `;
};
