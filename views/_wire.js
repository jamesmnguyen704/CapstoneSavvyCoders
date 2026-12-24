// File: views/_wire.js
// Purpose: The one news layout. Home, TV, Marvel and Games all use it.
// Notes:   Headlines that could spoil a new film are left out of the list until
//          someone asks for them, with one line saying how many. `arrange` makes
//          that decision for both the first paint and every click after it.

import { esc, relativeTime, sectionHead } from "./_ui.js";
import { spoilerReason, spoilersHidden } from "../services/spoilers.js";

const TOPICS = [
  { key: "marvel", label: "Marvel", test: /\b(marvel|mcu|avengers?|x-men|spider-man|deadpool|wakanda)\b/i },
  { key: "dc", label: "DC", test: /\b(dc studios|dc comics|batman|superman|supergirl|wonder woman|joker)\b/i },
  { key: "starwars", label: "Star Wars", test: /\b(star ?wars|mandalorian|jedi|skywalker|starfighter)\b/i },
  { key: "boxoffice", label: "Box office", test: /\bbox[- ]office\b/i },
  { key: "streaming", label: "Streaming", test: /\b(netflix|hbo|max|prime video|disney\+|apple tv|hulu|peacock|paramount\+)\b/i }
];

const topicsOf = a => {
  const text = `${a.title || ""} ${(a.tags || []).join(" ")}`;
  return TOPICS.filter(t => t.test.test(text)).map(t => t.key);
};

// Which stories show, in what role. Pure.
//   items: [{ spoiler, pic, topics }] in feed order
export function arrange(items, { limit, expanded = false, topic = "", hide = true }) {
  const onTopic = items.map((it, i) => ({ ...it, i })).filter(it => !topic || it.topics.includes(topic));
  const open = onTopic.filter(it => !(hide && it.spoiler));
  const lead = (open.find(it => it.pic) || open[0])?.i ?? -1;
  const ordered = [...open.filter(it => it.i === lead), ...open.filter(it => it.i !== lead)];
  const shown = expanded ? ordered : ordered.slice(0, limit);
  return {
    lead,
    shown: new Set(shown.map(it => it.i)),
    more: ordered.length - shown.length,
    covered: onTopic.length - open.length
  };
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const moreText = n => `Show ${plural(n, "more headline")}`;
const coveredText = (n, about) => `${plural(n, "headline")} left out because ${n === 1 ? "it" : "they"} may spoil ${about}.`;

function picture(article) {
  const name = esc(article.source);
  return article.image
    ? `<img class="wire__pic" src="${esc(article.image)}" alt="" loading="lazy" data-source="${name}" onerror="const s=document.createElement('span');s.className='wire__pic is-missing';s.textContent=this.dataset.source;this.replaceWith(s)" />`
    : `<span class="wire__pic is-missing" aria-hidden="true">${name}</span>`;
}

function item(article, i, plan) {
  const when = relativeTime(article.publishedAt);
  const reason = spoilerReason(article);
  return `
    <li class="wire__item${i === plan.lead ? " wire__item--lead" : ""}" data-topics="${topicsOf(article).join(" ")}"
      ${reason ? `data-spoiler="${esc(reason)}"` : ""} ${article.image ? "data-pic" : ""} ${plan.shown.has(i) ? "" : "hidden"}>
      <a class="wire__story" href="${esc(article.url)}" target="_blank" rel="noopener noreferrer">
        ${picture(article)}
        <span class="wire__text">
          <span class="wire__title">${esc(article.title)}</span>
          ${article.excerpt ? `<span class="wire__excerpt">${esc(article.excerpt)}</span>` : ""}
          <span class="wire__by"><b>${esc(article.source)}</b>${when ? ` <time>${when}</time>` : ""}</span>
        </span>
      </a>
    </li>`;
}

function shieldSwitch(on) {
  return `
    <button type="button" class="switch" role="switch" aria-checked="${on}" data-shield-switch>
      <span class="switch__dot" aria-hidden="true"></span>Hide spoilers
    </button>`;
}

// What the left-out headlines are about, for the one-line note.
const aboutOf = reasons => (new Set(reasons).size === 1 ? reasons[0] : "new releases");

// limit: how many headlines show before "Show more", counting the lead story.
export function wire(articles, { id, title, note = "", limit = 9, loading = false, failed = false, topics = false } = {}) {
  const list = (Array.isArray(articles) ? articles : []).filter(a => a && a.title && a.url);
  const hide = spoilersHidden();
  const head = sectionHead({ id: `${id}Title`, title, note, aside: list.length ? shieldSwitch(hide) : "" });

  if (loading) {
    return `<section class="wire" id="${id}">${head}
      <ul class="wire__list">${Array.from({ length: 8 }, () => `<li class="wire__item"><span class="skeleton wire__wait"></span></li>`).join("")}</ul></section>`;
  }
  if (!list.length) {
    return `<section class="wire" id="${id}">${head}
      <p class="empty">${failed ? "The news sources didn't answer. Refresh in a minute to try again." : "No headlines right now. Refresh in a few minutes."}</p></section>`;
  }

  const items = list.map(a => ({ spoiler: Boolean(spoilerReason(a)), pic: Boolean(a.image), topics: topicsOf(a) }));
  const plan = arrange(items, { limit, hide });
  const offered = topics ? TOPICS.filter(t => items.filter(it => it.topics.includes(t.key)).length >= 2) : [];
  const about = aboutOf(list.map(a => spoilerReason(a)).filter(Boolean));

  return `
    <section class="wire" id="${id}" data-limit="${limit}" data-hide="${hide}">
      ${head}
      ${
        offered.length
          ? `<div class="chips" role="group" aria-label="Filter headlines">
               <button type="button" class="chip is-on" data-wire-topic="" aria-pressed="true">All</button>
               ${offered.map(t => `<button type="button" class="chip" data-wire-topic="${t.key}" aria-pressed="false">${t.label}</button>`).join("")}
             </div>`
          : ""
      }
      <ul class="wire__list">${list.map((a, i) => item(a, i, plan)).join("")}</ul>
      <p class="wire__covered"${plan.covered ? "" : " hidden"}>
        <i class="fa-solid fa-eye-slash" aria-hidden="true"></i>
        <span>${plan.covered ? coveredText(plan.covered, esc(about)) : ""}</span>
        <button type="button" class="btn btn--small" data-wire-reveal>Show anyway</button>
      </p>
      <button type="button" class="btn wire__more" data-wire-more${plan.more ? "" : " hidden"}>${moreText(plan.more)}</button>
    </section>`;
}

/* ---- behaviour (bound once in index.js) ---- */

function refresh(section) {
  const rows = [...section.querySelectorAll(".wire__item")];
  const items = rows.map(li => ({
    spoiler: li.hasAttribute("data-spoiler"),
    pic: li.hasAttribute("data-pic"),
    topics: li.dataset.topics.split(" ")
  }));
  const plan = arrange(items, {
    limit: Number(section.dataset.limit),
    expanded: section.hasAttribute("data-expanded"),
    topic: section.dataset.topic || "",
    hide: section.dataset.hide === "true"
  });
  rows.forEach((li, i) => {
    li.hidden = !plan.shown.has(i);
    li.classList.toggle("wire__item--lead", i === plan.lead);
  });
  const covered = section.querySelector(".wire__covered");
  covered.hidden = !plan.covered;
  if (plan.covered) {
    const reasons = rows.map(li => li.dataset.spoiler).filter(Boolean);
    covered.querySelector("span").textContent = coveredText(plan.covered, aboutOf(reasons));
  }
  const more = section.querySelector("[data-wire-more]");
  more.hidden = !plan.more;
  more.textContent = moreText(plan.more);
}

const focusFirst = (section, before) =>
  [...section.querySelectorAll(".wire__item:not([hidden])")].find(li => !before.has(li))?.querySelector("a").focus();

// Returns true when the click belonged to a news section.
export function handleWireClick(target, { setHidden }) {
  const shield = target.closest("[data-shield-switch]");
  if (shield) {
    const hide = shield.getAttribute("aria-checked") !== "true";
    setHidden(hide);
    document.querySelectorAll("[data-shield-switch]").forEach(b => b.setAttribute("aria-checked", String(hide)));
    document.querySelectorAll(".wire[data-hide]").forEach(section => {
      section.dataset.hide = String(hide);
      refresh(section);
    });
    return true;
  }

  const section = target.closest(".wire");
  if (!section) return false;
  const before = new Set(section.querySelectorAll(".wire__item:not([hidden])"));

  // "Show anyway" opens this section only, and isn't remembered.
  if (target.closest("[data-wire-reveal]")) {
    section.dataset.hide = "false";
    refresh(section);
    focusFirst(section, before);
    return true;
  }
  if (target.closest("[data-wire-more]")) {
    section.setAttribute("data-expanded", "");
    refresh(section);
    focusFirst(section, before);
    return true;
  }
  const topic = target.closest("[data-wire-topic]");
  if (topic) {
    section.dataset.topic = topic.dataset.wireTopic;
    section.querySelectorAll("[data-wire-topic]").forEach(b => {
      b.classList.toggle("is-on", b === topic);
      b.setAttribute("aria-pressed", String(b === topic));
    });
    refresh(section);
    return true;
  }
  return false;
}
