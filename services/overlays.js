// File: services/overlays.js
// Purpose: One set of rules for everything that opens over a page: the movie,
//          show, game and person pop-ups and the video player.
// Notes:   Opening one adds a step to the browser's history, so the phone's
//          back button closes it instead of leaving the site, and a movie gets
//          its own address to share. While one is open the page behind it can't
//          be tabbed into, and focus returns to where it was on close.
//
//          This must load before the router is created: its popstate listener
//          has to run first, to keep the router from treating a closed pop-up
//          as a page change.

const kinds = new Map(); // kind -> { element, show, hide, url }
const run = Math.random().toString(36).slice(2);

let trail = [[]]; // the open pop-ups at each history step since the page rendered
let step = 0;
let returnFocus = [];

const elementOf = view => kinds.get(view.kind).element();
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const isOpen = () => trail[step].length > 0;

export function registerOverlay(kind, handlers) {
  kinds.set(kind, handlers);
}

function settle(before, after) {
  const elements = after.map(elementOf);
  before.forEach(view => {
    if (after.includes(view)) return;
    const el = elementOf(view);
    if (!elements.includes(el)) el.classList.add("hidden");
    kinds.get(view.kind).hide?.(view);
  });
  after.forEach((view, i) => {
    const el = elements[i];
    el.classList.remove("hidden");
    el.inert = i < after.length - 1;
    if (!before.includes(view)) kinds.get(view.kind).show(view);
  });
  const root = document.querySelector("#root");
  if (root) root.inert = after.length > 0;
  document.body.classList.toggle("no-scroll", after.length > 0);

  if (after.length > before.length) returnFocus.push(document.activeElement);
  if (after.length && after[after.length - 1] !== before[before.length - 1] && after.length >= before.length) {
    elements[elements.length - 1].querySelector("[data-overlay-close]")?.focus({ preventScroll: true });
  }
  while (returnFocus.length > after.length) {
    const el = returnFocus.pop();
    if (returnFocus.length === after.length && el?.isConnected) el.focus({ preventScroll: true });
  }
}

export function openOverlay(view) {
  const before = trail[step];
  const el = elementOf(view);
  // A second movie in the same pop-up takes its place, and closes whatever was
  // open above it.
  const at = before.findIndex(v => elementOf(v) === el);
  const after = [...(at === -1 ? before : before.slice(0, at)), view];
  trail = [...trail.slice(0, step + 1), after];
  step += 1;
  window.history.pushState({ run, step }, "", kinds.get(view.kind).url?.(view) || window.location.href);
  settle(before, after);
}

// Close the top pop-up by going back to the last step without it.
export function closeOverlay() {
  if (!isOpen()) return;
  const target = trail[step].slice(0, -1);
  let to = step - 1;
  while (to > 0 && !same(trail[to], target)) to -= 1;
  window.history.go(to - step);
}

// The page itself is changing, so just put everything away.
export function dismissOverlays() {
  const before = trail[step];
  trail = [[]];
  step = 0;
  if (before.length) {
    returnFocus = [];
    settle(before, []);
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("popstate", e => {
    const ours = e.state?.run === run ? e.state.step : 0;
    if ((step === 0 && ours === 0) || !trail[ours]) return; // an ordinary page change
    e.stopImmediatePropagation();
    const before = trail[step];
    step = ours;
    settle(before, trail[step]);
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && isOpen()) closeOverlay();
  });

  document.addEventListener("click", e => {
    if (e.target.closest("[data-overlay-close]")) closeOverlay();
  });
}
