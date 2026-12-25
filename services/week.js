// File: services/week.js
// Purpose: What's in this week, and the words for a post about it.
// Notes:   Pure, so it can be tested in plain Node. The facts come from
//          netlify/lib/week.js. Every caption is built from data, credits where
//          it came from, and fits Threads' 500 characters. The dates are US dates
//          of any kind, so the words say "out", never "in theaters".
import { daysUntil, isoDay } from "./calendar.js";
import { parseIsoDay } from "../views/_releaseState.js";

const LINK = "capstonesavvycoders.netlify.app/this-week";
const MOST = 500;

// Monday to Sunday. A date typed by hand isn't one to announce, so it's left out.
export function thisWeek(saved, now = new Date()) {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const from = isoDay(monday);
  const to = isoDay(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6));
  const films = (saved?.releases || [])
    .filter(f => f.confirmed !== false && parseIsoDay(f.date))
    .map(f => ({ ...f, days: daysUntil(f.date, now) }));
  const byDate = (a, b) => a.date.localeCompare(b.date) || (b.popularity || 0) - (a.popularity || 0);
  return {
    from,
    to,
    savedAt: saved?.savedAt || null,
    opening: films.filter(f => f.date >= from && f.date <= to && f.poster_path).sort((a, b) => (b.popularity || 0) - (a.popularity || 0)).filter(f => f.days > -7),
    next: films.filter(f => f.date > to).sort(byDate),
    tops: saved?.tops || [],
    trending: saved?.trending || []
  };
}

const short = iso => parseIsoDay(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
export const longDay = iso => parseIsoDay(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
export const weekDay = iso => parseIsoDay(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

export const weekLabel = w => `${short(w.from)} to ${w.from.slice(0, 7) === w.to.slice(0, 7) ? Number(w.to.slice(8)) : short(w.to)}`;

// As many names as fit, so a crowded week still makes one post.
function fit(names, build) {
  for (let n = names.length; n > 0; n--) {
    const text = build(names.slice(0, n));
    if (text.length <= MOST) return text;
  }
  return null;
}

export function captions(w) {
  return {
    week: fit(
      w.opening.slice(0, 6).map(f => f.title),
      names => `Out this week: ${names.join(", ")}.\n\nWhich one are you seeing?\n\nDates and details: ${LINK}\nData: TMDB`
    ),
    countdown: f => {
      const lead = f.days <= 0 ? `${f.title} is out today.` : `${f.days} ${f.days === 1 ? "day" : "days"} until ${f.title} comes out, ${longDay(f.date)}.`;
      return `${lead}\n\nMore dates: ${LINK}\nData: TMDB`;
    },
    service: fit(
      w.tops.map(t => `${t.service}: ${t.name}`),
      lines => `The most-watched show you can stream on each service:\n\n${lines.join("\n")}\n\nWhat are you watching?\n\n${LINK}\nViewing: Nielsen`
    ),
    versus: (a, b) => `You can only keep one: ${a.title} or ${b.title}?\n\n${LINK}\nData: TMDB`
  };
}
