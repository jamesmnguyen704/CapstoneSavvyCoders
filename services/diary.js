// File: services/diary.js
// Purpose: The diary: what this visitor has watched, when, and what they
//          thought. Kept on this device, like My List, so it needs no account.
// Notes:   Every watch is its own entry, so seeing a film again adds a second
//          one. Stars go up in halves, 0.5 to 5. Nothing is sent anywhere; the
//          backup and the Letterboxd file are made and read on the device.
import { isoDay } from "./calendar.js";
import { parseIsoDay } from "../views/_releaseState.js";

const KEY = "cm_diary_v1";
const LIST = "cm_watchlist_v1";

let unsaved = null; // what's shown when this browser won't store anything

function read(key = KEY) {
  if (key === KEY && unsaved) return unsaved;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function write(entries, key = KEY) {
  try {
    localStorage.setItem(key, JSON.stringify(entries));
    if (key === KEY) unsaved = null;
  } catch {
    if (key === KEY) unsaved = entries;
  }
  window.dispatchEvent(new CustomEvent(key === KEY ? "diary:change" : "watchlist:change"));
}

const stars = v => {
  const n = Math.round(Number(v) * 2) / 2;
  return n >= 0.5 ? Math.min(n, 5) : null;
};

// A day that isn't real, or hasn't happened yet, becomes today.
function dayOf(value, now) {
  const today = isoDay(now);
  return parseIsoDay(value) && value <= today ? value : today;
}

const kindOf = type => (type === "show" ? "show" : "movie");

export const listDiary = () => [...read()].sort((a, b) => b.watchedOn.localeCompare(a.watchedOn) || (b.addedAt || 0) - (a.addedAt || 0));

export const entriesFor = (id, type = "movie") => listDiary().filter(e => String(e.id) === String(id) && e.type === kindOf(type));

export function logWatched(item, { rating, liked = false, note = "", watchedOn } = {}, now = new Date()) {
  const all = read();
  const entry = {
    entry: `${now.getTime().toString(36)}-${all.length}-${Math.random().toString(36).slice(2, 7)}`,
    id: item.id,
    type: kindOf(item.type),
    title: item.title || item.name || "Untitled",
    year: item.year ?? (Number(String(item.release_date || item.first_air_date || "").slice(0, 4)) || null),
    poster_path: item.poster_path || null,
    runtime: Number(item.runtime) || null,
    rating: stars(rating),
    liked: Boolean(liked),
    note: String(note).trim().slice(0, 500),
    watchedOn: dayOf(watchedOn, now),
    addedAt: now.getTime()
  };
  write([entry, ...all]);
  return entry;
}

export function updateEntry(entryId, patch, now = new Date()) {
  write(
    read().map(e =>
      e.entry !== entryId
        ? e
        : {
            ...e,
            ...("rating" in patch ? { rating: stars(patch.rating) } : {}),
            ...("liked" in patch ? { liked: Boolean(patch.liked) } : {}),
            ...("note" in patch ? { note: String(patch.note).trim().slice(0, 500) } : {}),
            ...("watchedOn" in patch ? { watchedOn: dayOf(patch.watchedOn, now) } : {})
          }
    )
  );
}

export const removeEntry = entryId => write(read().filter(e => e.entry !== entryId));

export const starText = rating => (rating ? `${rating} ${rating === 1 ? "star" : "stars"}` : "");

export function diaryStats(entries, year) {
  const mine = entries.filter(e => e.watchedOn.startsWith(`${year}-`));
  const rated = mine.filter(e => e.rating);
  const months = Array(12).fill(0);
  const byStars = Array(10).fill(0);
  mine.forEach(e => months[Number(e.watchedOn.slice(5, 7)) - 1]++);
  rated.forEach(e => byStars[e.rating * 2 - 1]++);
  const seen = new Set();
  const top = [...rated]
    .sort((a, b) => b.rating - a.rating || Number(b.liked) - Number(a.liked) || b.watchedOn.localeCompare(a.watchedOn))
    .filter(e => !seen.has(`${e.type}:${e.id}`) && seen.add(`${e.type}:${e.id}`))
    .slice(0, 4);
  return {
    year,
    movies: mine.filter(e => e.type === "movie").length,
    shows: mine.filter(e => e.type === "show").length,
    hours: Math.round(mine.reduce((sum, e) => sum + (e.runtime || 0), 0) / 60),
    average: rated.length ? Math.round((rated.reduce((sum, e) => sum + e.rating, 0) / rated.length) * 10) / 10 : null,
    months,
    stars: byStars,
    top
  };
}

const cell = v => (/[",\r\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));

// Letterboxd's own import format. It has films only, so shows are left out.
// https://letterboxd.com/about/importing-data/
export function toLetterboxd(entries) {
  const seen = new Set();
  const rows = entries
    .filter(e => e.type === "movie")
    .sort((a, b) => a.watchedOn.localeCompare(b.watchedOn) || (a.addedAt || 0) - (b.addedAt || 0))
    .map(e => {
      const again = seen.has(e.id);
      seen.add(e.id);
      return [e.id, e.title, e.year, e.rating, e.watchedOn, again, e.note].map(cell).join(",");
    });
  return `${["tmdbID,Title,Year,Rating,WatchedDate,Rewatch,Review", ...rows].join("\r\n")}\r\n`;
}

export const toBackup = (now = new Date()) => JSON.stringify({ cinemetrics: 1, made: isoDay(now), diary: read(), list: read(LIST) }, null, 1);

// Only the shapes this file writes come back in: a backup is a file someone can
// edit, and what's in it ends up on the page.
const text = (v, most) => typeof v === "string" && v.length <= most;
const sound = e => e && Number.isInteger(e.id) && e.id > 0 && text(e.title, 300) && (e.poster_path == null || /^\/[\w.-]+$/.test(e.poster_path));

// Adds what's missing and leaves what's here. null means it isn't a backup.
export function restoreBackup(file, now = new Date()) {
  let saved;
  try {
    saved = JSON.parse(file);
  } catch {
    return null;
  }
  if (saved?.cinemetrics !== 1) return null;
  const diary = Array.isArray(saved.diary) ? saved.diary : [];
  const list = Array.isArray(saved.list) ? saved.list : [];
  if (!diary.every(e => sound(e) && text(e.entry, 60)) || !list.every(sound)) return null;

  const mine = read();
  const have = new Set(mine.map(e => e.entry));
  const addDiary = diary
    .filter(e => !have.has(e.entry))
    .map(e => ({
      entry: e.entry,
      id: e.id,
      type: kindOf(e.type),
      title: e.title,
      year: Number(e.year) || null,
      poster_path: e.poster_path || null,
      runtime: Number(e.runtime) || null,
      rating: stars(e.rating),
      liked: Boolean(e.liked),
      note: String(e.note || "").slice(0, 500),
      watchedOn: dayOf(e.watchedOn, now),
      addedAt: Number(e.addedAt) || 0
    }));
  const saves = read(LIST);
  const key = i => `${kindOf(i.type)}:${i.id}`;
  const listed = new Set(saves.map(key));
  const addList = list
    .filter(i => !listed.has(key(i)))
    .map(i => ({ id: i.id, type: kindOf(i.type), title: i.title, poster_path: i.poster_path || null, year: Number(i.year) || null, vote_average: Number(i.vote_average) || null, addedAt: Number(i.addedAt) || 0 }));
  if (addDiary.length) write([...mine, ...addDiary]);
  if (addList.length) write([...saves, ...addList], LIST);
  return { diary: addDiary.length, list: addList.length };
}
