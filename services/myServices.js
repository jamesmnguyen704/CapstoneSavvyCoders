// File: services/myServices.js
// Purpose: The streaming services this visitor pays for, kept on this device,
//          and the test for whether a title is on one of them.
// Notes:   `ids` are TMDB's US provider numbers, checked against live data on
//          2026-12-24. The plan with ads has its own number, so both are listed.
//          `names` is how TMDB spells the service. It's only needed while the
//          server is older than this file and sends a name without numbers.

const KEY = "cm_services_v1";

export const SERVICES = [
  { key: "netflix", name: "Netflix", ids: [8, 1796] },
  { key: "max", name: "HBO Max", ids: [1899] },
  { key: "prime", name: "Prime Video", ids: [9, 2100], names: ["Amazon Prime Video"] },
  { key: "disney", name: "Disney+", ids: [337], names: ["Disney Plus"] },
  { key: "apple", name: "Apple TV+", ids: [350], names: ["Apple TV Plus", "Apple TV"] },
  { key: "hulu", name: "Hulu", ids: [15] },
  { key: "peacock", name: "Peacock", ids: [386, 387], names: ["Peacock Premium", "Peacock Premium Plus"] },
  { key: "paramount", name: "Paramount+", ids: [2303, 2616], names: ["Paramount Plus", "Paramount Plus Essential", "Paramount Plus Premium"] }
];

let unsaved = null; // the choice when this browser won't store anything

const picked = keys => SERVICES.filter(s => keys.includes(s.key));
const isOne = v => SERVICES.some(s => s.key === v);

export function myServices() {
  if (unsaved) return unsaved;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(saved) ? saved.filter(isOne) : [];
  } catch {
    return [];
  }
}

export function toggleService(key) {
  const mine = myServices();
  const next = mine.includes(key) ? mine.filter(k => k !== key) : [...mine, key].filter(isOne);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    unsaved = next; // private mode: it lasts until the page closes
  }
  return next;
}

export const providerIds = keys => picked(keys).flatMap(s => s.ids);

export function onMyServices(availability, keys) {
  if (availability?.type !== "streaming") return false;
  if (Array.isArray(availability.services)) return Boolean(mineOf(availability, keys));
  return picked(keys).some(s => [s.name, ...(s.names || [])].includes(availability.provider));
}

const mineOf = (availability, keys) => availability.services.find(s => providerIds(keys).includes(s.id));

// Someone with Hulu wants to see Hulu on the poster, even when Netflix has it too.
export function asSeenBy(availability, keys) {
  const own = Array.isArray(availability?.services) && mineOf(availability, keys);
  return own ? { ...availability, provider: own.name, logo: own.logo, label: availability.label.replace(availability.provider, own.name) } : availability;
}

// One list out of several: the first of each, then the second of each, so no
// service has to wait for another to finish. A show on two of them comes once.
export function mixed(lists) {
  const seen = new Set();
  const out = [];
  for (let i = 0; i < Math.max(0, ...lists.map(l => l.length)); i++) {
    for (const list of lists) {
      if (!list[i] || seen.has(list[i].id)) continue;
      seen.add(list[i].id);
      out.push(list[i]);
    }
  }
  return out;
}
