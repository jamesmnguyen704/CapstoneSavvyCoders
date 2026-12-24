// File: services/road.js
// Purpose: Remembers which Road to Secret Wars titles this visitor has
//          watched, and which list they're following. No account needed.
// Notes:   Same approach as services/watchlist.js (this device only). Falls
//          back to memory when storage is blocked, so ticks still work until
//          the tab is closed.

const KEY = "cm_road_v1";
let memory = { seen: [], route: "short" };

function clean(value) {
  const v = value && typeof value === "object" ? value : {};
  return {
    seen: Array.isArray(v.seen) ? [...new Set(v.seen.filter(k => typeof k === "string"))] : [],
    route: v.route === "all" ? "all" : "short"
  };
}

export function readRoad() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? clean(JSON.parse(raw)) : clean(memory);
  } catch {
    return clean(memory);
  }
}

function write(next) {
  memory = clean(next);
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    /* storage full or blocked: memory still has it */
  }
  return memory;
}

export function toggleSeen(key) {
  const road = readRoad();
  const seen = road.seen.includes(key) ? road.seen.filter(k => k !== key) : [...road.seen, key];
  return write({ ...road, seen });
}

// Tick or clear a whole group at once (a phase).
export function setSeen(keys, watched) {
  const road = readRoad();
  const group = new Set(keys);
  const rest = road.seen.filter(k => !group.has(k));
  return write({ ...road, seen: watched ? [...rest, ...group] : rest });
}

export function setRoute(route) {
  return write({ ...readRoad(), route });
}
