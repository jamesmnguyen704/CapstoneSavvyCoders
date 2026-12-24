// File: views/_road.js
// Purpose: The Road to Secret Wars tracker (Marvel page) and its one-line
//          version for the Home banner.
// Notes:   Strings only. index.js owns the clicks and redraws just this block,
//          passing back which phases were open so nothing jumps.
import { escapeAttr } from "./_cards";
import { ROAD_TO_DOOMSDAY, dayLabel, filmState } from "./_marvelData";
import { paceLine, roadAhead, roadProgress, titleNote } from "./_roadData";

const ROUTE_NAMES = { short: "Short road", all: "Everything" };

// One dash per title, in order: gold = watched, red = next, grey = still to
// go. Skipped titles show up as gaps.
function strip(progress, seen) {
  return `
    <span class="rd-strip" aria-hidden="true">${progress.titles
      .map(t => {
        const cls = seen.has(t.key) ? "is-done" : progress.next && t.key === progress.next.key ? "is-next" : "";
        return `<span class="${cls}"></span>`;
      })
      .join("")}</span>`;
}

// The note sits after the title and drops to its own line when there's no room.
function label(t) {
  return `<span class="rd-text"><span class="rd-name">${escapeAttr(t.title)}</span> <span class="rd-note">${escapeAttr(titleNote(t))}</span></span>`;
}

function stop(t, seen, next) {
  const done = seen.has(t.key);
  const isNext = next && t.key === next.key;
  return `
    <li class="rd-stop${done ? " is-done" : ""}${isNext ? " is-next" : ""}">
      <button type="button" data-road-key="${t.key}" aria-pressed="${done}">
        <span class="rd-dot" aria-hidden="true">${done ? `<i class="fa-solid fa-check"></i>` : ""}</span>
        ${label(t)}
      </button>
    </li>`;
}

function aheadStop(t) {
  return `
    <li class="rd-stop rd-stop--ahead">
      <span class="rd-dot" aria-hidden="true"></span>
      ${label(t)}
    </li>`;
}

function phaseBlock(n, titles, ahead, seen, next, open) {
  const done = titles.filter(t => seen.has(t.key)).length;
  const complete = done === titles.length;
  return `
    <details class="rd-phase" data-phase="${n}"${open ? " open" : ""}>
      <summary>
        <span class="rd-phase-name">Phase ${n}</span>
        <span class="rd-phase-count">${done} of ${titles.length}</span>
        <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
      </summary>
      <ol class="rd-stops">
        ${titles.map(t => stop(t, seen, next)).join("")}
        ${ahead.map(aheadStop).join("")}
      </ol>
      <button class="rd-all" type="button" data-road-phase="${n}" data-road-set="${complete ? "clear" : "watched"}">
        ${complete ? `Clear Phase ${n}` : `Mark all of Phase ${n} watched`}
      </button>
    </details>`;
}

// `open`: phases to show unfolded. null = the default for this screen: all of
// them when there's room for columns, only the current one on a phone.
export function roadTracker({ seen: seenKeys, route }, { now = new Date(), region = "US", open = null } = {}) {
  const seen = new Set(seenKeys);
  const p = roadProgress(route, seenKeys, now);
  const counts = { short: roadProgress("short", seenKeys, now).total, all: roadProgress("all", seenKeys, now).total };
  const sw = filmState("secretWars", now, region);
  const upcoming = sw.state === "UPCOMING";
  const days = sw.clockDays;
  const when = sw.release ? `${dayLabel(sw.release.date)}${sw.release.isFallback ? ` (${sw.release.regionName})` : ""}` : "TBA";
  const pace = upcoming ? paceLine(p.left, days) : "";

  let list;
  if (route === "short") {
    list = `<ol class="rd-stops rd-stops--short">${p.titles.map(t => stop(t, seen, p.next)).join("")}</ol>`;
  } else {
    const phases = [...new Set(p.titles.map(t => t.phase))];
    const ahead = roadAhead(route, now);
    const wide = typeof window !== "undefined" && window.matchMedia("(min-width: 900px)").matches;
    const current = p.next ? p.next.phase : phases[phases.length - 1];
    list = `<div class="rd-phases">${phases
      .map(n =>
        phaseBlock(
          n,
          p.titles.filter(t => t.phase === n),
          ahead.filter(t => t.phase === n),
          seen,
          p.next,
          open ? open.includes(String(n)) : wide || n === current
        )
      )
      .join("")}</div>`;
  }

  return `
    <div class="rd" id="roadTracker" data-next-phase="${p.next ? p.next.phase : ""}">
      <div class="rd-head">
        <p class="rd-count"><b>${p.done}</b> of ${p.total} watched</p>
        <p class="rd-days">${upcoming ? `<b>${days >= 1 ? days : "&lt;1"}</b> ${days === 1 || days < 1 ? "day" : "days"} left` : `<b>Out now</b>`}</p>
      </div>
      ${strip(p, seen)}
      <p class="rd-ends"><span>${escapeAttr(p.titles[0].title)}, ${p.titles[0].date.slice(0, 4)}</span><span>Secret Wars, ${escapeAttr(when)}</span></p>

      <div class="rd-next">
        ${
          p.next
            ? `
          <div>
            <p class="rd-next-label">Next up</p>
            <p class="rd-next-title">${escapeAttr(p.next.title)}</p>
            <p class="rd-next-note">${escapeAttr(titleNote(p.next))}${p.next.kind === "film" ? " film" : ""}.${pace ? ` ${escapeAttr(pace)}` : ""}</p>
          </div>
          <button class="rd-next-btn" type="button" data-road-key="${p.next.key}" data-road-from="next">Mark watched</button>`
            : `
          <div>
            <p class="rd-next-title">You're all caught up</p>
            <p class="rd-next-note">${upcoming ? `Nothing left until Secret Wars on ${escapeAttr(when)}.` : "Enjoy Secret Wars."}</p>
          </div>`
        }
      </div>

      <div class="rd-routes" role="group" aria-label="Which list to follow">
        ${Object.entries(ROUTE_NAMES)
          .map(
            ([key, name]) =>
              `<button type="button" data-road-route="${key}" aria-pressed="${route === key}">${name} <span>${counts[key]}</span></button>`
          )
          .join("")}
      </div>
      <p class="rd-route-note">${
        route === "short"
          ? `<a href="${ROAD_TO_DOOMSDAY.source}" target="_blank" rel="noopener noreferrer">Disney's own catch-up list</a>, plus the two newest films.`
          : `Every MCU film, Disney+ series and special, in release order.`
      } Saved on this device, no account needed.</p>

      ${list}
    </div>`;
}

// Home banner line: where you are, or what the list is before you start.
export function roadSummary({ seen, route }, now = new Date()) {
  const p = roadProgress(route, seen, now);
  if (!p.done) return `Doomsday is out. ${p.total} titles to catch up on before the finale.`;
  if (!p.next) return `All ${p.total} watched. You're ready.`;
  return `${p.done} of ${p.total} watched. Next: ${p.next.title}.`;
}

export function roadStrip({ seen, route }, now = new Date()) {
  const p = roadProgress(route, seen, now);
  return p.done ? strip(p, new Set(seen)) : "";
}
