// File: services/calendar.js
// Purpose: Turn release dates into a calendar file (.ics) and into the
//          "coming up" list. Pure, so it can be tested in plain Node.

import { parseIsoDay } from "../views/_releaseState.js";

const DAY_MS = 864e5;
const pad = n => String(n).padStart(2, "0");
const stamp = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;

// Text values in a calendar file escape these characters (RFC 5545, 3.3.11).
const icsText = s =>
  String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");

export const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function daysUntil(iso, now = new Date()) {
  const day = parseIsoDay(iso);
  if (!day) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((day - today) / DAY_MS);
}

// items: [{ id, title, date: "YYYY-MM-DD", kind }]
export function toIcs(items, now = new Date()) {
  const made = `${now.toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`;
  const events = items
    .map(item => {
      const day = parseIsoDay(item.date);
      if (!day) return "";
      const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
      return [
        "BEGIN:VEVENT",
        `UID:${encodeURIComponent(`${item.kind}-${item.id}`)}@cinemetrics`,
        `DTSTAMP:${made}`,
        `DTSTART;VALUE=DATE:${stamp(day)}`,
        `DTEND;VALUE=DATE:${stamp(next)}`,
        `SUMMARY:${icsText(`${item.title} (${String(item.kind).toLowerCase()} release)`)}`,
        "DESCRIPTION:Release dates move. Check again closer to the day.",
        "TRANSP:TRANSPARENT",
        "END:VEVENT"
      ].join("\r\n");
    })
    .filter(Boolean);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Cinemetrics//Releases//EN", ...events, "END:VCALENDAR", ""].join("\r\n");
}

// Movies and games on one list, soonest first, without repeats or past dates.
export function comingUp(movies, games, now = new Date()) {
  const seen = new Set();
  const rows = [
    ...(movies || []).map(m => ({
      kind: "Movie",
      id: m.id,
      title: m.title,
      date: m.customDate || m.release_date,
      poster: m.poster_path || null,
      movie: m
    })),
    ...(games || []).map(g => ({ kind: "Game", id: g.title, title: g.title, date: g.date, poster: null, game: g }))
  ];
  return rows
    .map(r => ({ ...r, days: daysUntil(r.date, now) }))
    .filter(r => {
      const key = `${r.kind}:${r.id}`;
      if (r.days === null || r.days < 0 || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.days - b.days || a.title.localeCompare(b.title));
}
