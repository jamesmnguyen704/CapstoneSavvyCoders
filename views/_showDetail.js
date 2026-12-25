// File: views/_showDetail.js
// Purpose: What a TV show's pop-up and page show. Same layout as a movie's.
import { saveButton } from "./_cards.js";
import { logBox } from "./_log.js";
import { esc } from "./_ui.js";

const TMDB = "https://image.tmdb.org/t/p";
const year = iso => (iso || "").slice(0, 4);

function yearsOf(show) {
  const from = year(show.first_air_date);
  const to = year(show.last_air_date);
  if (!from) return "";
  if (["Ended", "Canceled"].includes(show.status)) return to && to !== from ? `${from} to ${to}` : from;
  return `Since ${from}`;
}

const count = (n, word) => (n ? `<span>${n} ${word}${n === 1 ? "" : "s"}</span>` : "");

export function showDetail(show, { heading = "h2" } = {}) {
  const rating = typeof show.vote_average === "number" && show.vote_average > 0 ? show.vote_average.toFixed(1) : "";
  const sub = heading === "h1" ? "h2" : "h3";
  return `
    ${show.backdrop_path ? `<div class="info-backdrop" style="background-image: url('${TMDB}/w1280${esc(show.backdrop_path)}')"></div>` : `<div class="info-backdrop"></div>`}
    <div class="info-content">
      <div class="info-poster">${show.poster_path ? `<img src="${TMDB}/w500${esc(show.poster_path)}" alt="" />` : ""}</div>
      <div class="info-main">
        <${heading} class="info-title">${esc(show.name)}</${heading}>
        ${show.tagline ? `<p class="info-tagline">${esc(show.tagline)}</p>` : ""}
        <div class="info-meta">
          <span>${yearsOf(show)}</span>
          ${count(show.seasons, "season")}
          ${count(show.episodes, "episode")}
          ${rating ? `<b class="num" aria-label="Rated ${rating} out of 10">${rating}</b>` : ""}
          ${show.status === "Ended" || show.status === "Canceled" ? `<span>${esc(show.status)}</span>` : ""}
        </div>
        ${show.genres?.length ? `<p class="info-chips">${show.genres.map(esc).join(", ")}</p>` : ""}
        ${show.overview ? `<p class="info-overview">${esc(show.overview)}</p>` : ""}
        <div class="info-cta">
          ${saveButton({ ...show, type: "show" })}
          <button type="button" class="btn" data-share="/show/${show.id}" data-share-title="${esc(show.name)}"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i> Share</button>
          ${logBox({ ...show, type: "show" })}
        </div>
        <div class="info-providers">
          <${sub}>Where to watch</${sub}>
          ${
            show.stream?.length
              ? `<div class="info-provider-logos">${show.stream
                  .map(p => `<span class="info-provider" title="${esc(p.name)}">${p.logo ? `<img src="${esc(p.logo)}" alt="${esc(p.name)}" />` : esc(p.name)}</span>`)
                  .join("")}</div>`
              : `<p class="sec-note">Not on a US streaming service right now.${show.networks?.length ? ` Its original network is ${show.networks.map(n => esc(n.name)).join(", ")}.` : ""}</p>`
          }
        </div>
        ${show.creators?.length ? `<p>Created by ${show.creators.map(c => esc(c.name)).join(", ")}</p>` : ""}
      </div>
    </div>
    ${
      show.cast?.length
        ? `<div class="info-section"><${sub}>Cast</${sub}><div class="info-cast">${show.cast
            .map(
              c => `
          <button type="button" class="info-cast-card" data-person-id="${c.id}">
            ${c.profile_path ? `<img src="${TMDB}/w185${esc(c.profile_path)}" alt="" loading="lazy" />` : `<span class="info-cast-placeholder" aria-hidden="true"></span>`}
            <span class="info-cast-name">${esc(c.name)}</span>
            <span class="info-cast-character">${esc(c.character || "")}</span>
          </button>`
            )
            .join("")}</div></div>`
        : ""
    }`;
}
