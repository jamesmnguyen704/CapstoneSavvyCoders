// File: views/_releaseState.js
// Purpose: date-aware status for the Games page "On My Radar" shelf.
// Notes: Pure — no DOM, no imports — so it can be tested in plain Node.
//        A radar entry with an ISO `date` is compared with today's LOCAL date:
//          future  -> counts down ("in 12 days" / "tomorrow")
//          today   -> "Out today" (still on the shelf for the day itself)
//          past    -> out; it leaves the shelf automatically
//        An entry without a `date` is a window ("2027") or a rumor and is shown
//        as written, except that a bare-year window whose year has fully
//        passed is stale and also leaves the shelf — it has either shipped or
//        slipped, and either way the data needs a person's attention.
//        `status: null` means "use the label that goes with the data's own status".

const DAY_MS = 864e5;
const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// "2027-02-23" -> local midnight on that day (not UTC, so the countdown flips
// at the viewer's midnight). Returns null for anything that isn't a real date.
export function parseIsoDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  // Reject roll-overs like 2027-02-31.
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? date : null;
}

export function releaseState(game, now = new Date()) {
  const today = startOfDay(now);

  if (game.date) {
    const release = parseIsoDay(game.date);
    // A malformed date shouldn't hide a card or crash the page: show it as written.
    if (!release) return { kind: "invalid", onShelf: true, status: null, when: game.window, days: null };

    const days = Math.round((release - today) / DAY_MS);
    if (days < 0) return { kind: "released", onShelf: false, status: "Out now", when: game.window, days };
    if (days === 0) return { kind: "today", onShelf: true, status: "Out today", when: game.window, days };
    const away = days === 1 ? "tomorrow" : `in ${days} days`;
    return { kind: "dated", onShelf: true, status: null, when: `${game.window} · ${away}`, days };
  }

  const year = /^\d{4}$/.test(String(game.window || "").trim()) ? Number(game.window) : null;
  if (year !== null && year < today.getFullYear()) {
    return { kind: "lapsed", onShelf: false, status: null, when: game.window, days: null };
  }
  return { kind: "window", onShelf: true, status: null, when: game.window, days: null };
}

// The entries that belong on the shelf right now.
export function shelfFor(list, now = new Date()) {
  return list.filter(g => releaseState(g, now).onShelf);
}
