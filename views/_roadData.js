// File: views/_roadData.js
// Purpose: What's on the Road to Secret Wars checklist, plus the maths behind
//          its progress, "next up" and pace lines.
// Source:  Films match shared/mcuPhases.js (a test checks that). Disney+ dates
//          and episode counts checked 2026-12-23 against Wikipedia's list of
//          MCU television series; VisionQuest's finale (Nov 10, 2026) and the
//          "expected March 2027" window for Daredevil checked the same day.
// Notes:   Pure: no DOM and no imports, so it runs in plain Node tests.
//          Titles and dates only. No plot, no cast: this list must stay safe
//          for someone who hasn't seen Doomsday.
//          Left out on purpose: the I Am Groot shorts, and Your Friendly
//          Neighborhood Spider-Man, which is set in its own universe.
//
// `key` is what gets saved on the visitor's device. Never rename one, or
// people lose that tick.
// `short: true` = on the Short road: Disney+'s own countdown list
// (ROAD_TO_DOOMSDAY in _marvelData.js) plus the two newest films, which
// aren't on Disney+ yet.

const film = (key, title, date, phase, tmdb, short = false) => ({
  key,
  title,
  date,
  phase,
  tmdb,
  short,
  kind: "film"
});
const show = (key, title, date, phase, episodes, short = false) => ({
  key,
  title,
  date,
  phase,
  episodes,
  short,
  kind: "show"
});
const special = (key, title, date, phase) => ({
  key,
  title,
  date,
  phase,
  short: false,
  kind: "special"
});

// Release order. X-Men and X2 are Fox films, so they have no MCU phase and
// only appear on the Short road.
export const ROAD_TITLES = [
  film("x-men", "X-Men", "2000-07-14", null, 36657, true),
  film("x2", "X2", "2003-05-02", null, 36658, true),

  film("iron-man", "Iron Man", "2008-05-02", 1, 1726),
  film("incredible-hulk", "The Incredible Hulk", "2008-06-13", 1, 1724),
  film("iron-man-2", "Iron Man 2", "2010-05-07", 1, 10138),
  film("thor", "Thor", "2011-05-06", 1, 10195),
  film("first-avenger", "Captain America: The First Avenger", "2011-07-22", 1, 1771, true),
  film("avengers", "The Avengers", "2012-05-04", 1, 24428, true),

  film("iron-man-3", "Iron Man 3", "2013-05-03", 2, 68721),
  film("dark-world", "Thor: The Dark World", "2013-11-08", 2, 76338),
  film("winter-soldier", "Captain America: The Winter Soldier", "2014-04-04", 2, 100402),
  film("guardians-1", "Guardians of the Galaxy", "2014-08-01", 2, 118340),
  film("age-of-ultron", "Avengers: Age of Ultron", "2015-05-01", 2, 99861),
  film("ant-man", "Ant-Man", "2015-07-17", 2, 102899),

  film("civil-war", "Captain America: Civil War", "2016-05-06", 3, 271110),
  film("doctor-strange", "Doctor Strange", "2016-11-04", 3, 284052),
  film("guardians-2", "Guardians of the Galaxy Vol. 2", "2017-05-05", 3, 283995),
  film("homecoming", "Spider-Man: Homecoming", "2017-07-07", 3, 315635),
  film("ragnarok", "Thor: Ragnarok", "2017-11-03", 3, 284053),
  film("black-panther", "Black Panther", "2018-02-16", 3, 284054),
  film("infinity-war", "Avengers: Infinity War", "2018-04-27", 3, 299536, true),
  film("ant-man-wasp", "Ant-Man and the Wasp", "2018-07-06", 3, 363088),
  film("captain-marvel", "Captain Marvel", "2019-03-08", 3, 299537),
  film("endgame", "Avengers: Endgame", "2019-04-26", 3, 299534, true),
  film("far-from-home", "Spider-Man: Far From Home", "2019-07-02", 3, 429617),

  show("wandavision", "WandaVision", "2021-01-15", 4, 9),
  show("falcon-winter-soldier", "The Falcon and the Winter Soldier", "2021-03-19", 4, 6),
  show("loki-1", "Loki, season 1", "2021-06-09", 4, 6, true),
  film("black-widow", "Black Widow", "2021-07-09", 4, 497698),
  show("what-if-1", "What If...?, season 1", "2021-08-11", 4, 9),
  film("shang-chi", "Shang-Chi and the Legend of the Ten Rings", "2021-09-03", 4, 566525, true),
  film("eternals", "Eternals", "2021-11-05", 4, 524434),
  show("hawkeye", "Hawkeye", "2021-11-24", 4, 6),
  film("no-way-home", "Spider-Man: No Way Home", "2021-12-17", 4, 634649, true),
  show("moon-knight", "Moon Knight", "2022-03-30", 4, 6),
  film("multiverse-of-madness", "Doctor Strange in the Multiverse of Madness", "2022-05-06", 4, 453395, true),
  show("ms-marvel", "Ms. Marvel", "2022-06-08", 4, 6),
  film("love-and-thunder", "Thor: Love and Thunder", "2022-07-08", 4, 616037),
  show("she-hulk", "She-Hulk: Attorney at Law", "2022-08-18", 4, 9),
  special("werewolf-by-night", "Werewolf by Night", "2022-10-07", 4),
  film("wakanda-forever", "Black Panther: Wakanda Forever", "2022-11-11", 4, 505642, true),
  special("guardians-holiday", "The Guardians of the Galaxy Holiday Special", "2022-11-25", 4),

  film("quantumania", "Ant-Man and the Wasp: Quantumania", "2023-02-17", 5, 640146),
  film("guardians-3", "Guardians of the Galaxy Vol. 3", "2023-05-05", 5, 447365),
  show("secret-invasion", "Secret Invasion", "2023-06-21", 5, 6),
  show("loki-2", "Loki, season 2", "2023-10-05", 5, 6, true),
  film("the-marvels", "The Marvels", "2023-11-10", 5, 609681),
  show("what-if-2", "What If...?, season 2", "2023-12-22", 5, 9),
  show("echo", "Echo", "2024-01-09", 5, 5),
  film("deadpool-wolverine", "Deadpool & Wolverine", "2024-07-26", 5, 533535, true),
  show("agatha", "Agatha All Along", "2024-09-18", 5, 9),
  show("what-if-3", "What If...?, season 3", "2024-12-22", 5, 8),
  film("brave-new-world", "Captain America: Brave New World", "2025-02-14", 5, 822119, true),
  show("born-again-1", "Daredevil: Born Again, season 1", "2025-03-04", 5, 9),
  film("thunderbolts", "Thunderbolts*", "2025-05-02", 5, 986056, true),
  show("ironheart", "Ironheart", "2025-06-24", 5, 6),

  film("first-steps", "The Fantastic Four: First Steps", "2025-07-25", 6, 617126, true),
  show("eyes-of-wakanda", "Eyes of Wakanda", "2025-08-01", 6, 4),
  show("marvel-zombies", "Marvel Zombies", "2025-09-24", 6, 4),
  show("wonder-man", "Wonder Man", "2026-01-27", 6, 8),
  show("born-again-2", "Daredevil: Born Again, season 2", "2026-03-24", 6, 8),
  special("punisher-one-last-kill", "The Punisher: One Last Kill", "2026-05-12", 6),
  film("brand-new-day", "Spider-Man: Brand New Day", "2026-07-31", 6, 969681, true),
  show("visionquest", "VisionQuest", "2026-10-14", 6, 8),
  film("doomsday", "Avengers: Doomsday", "2026-12-18", 6, 1003596, true),

  // Not out yet and no day announced. Shown as coming, never counted. Give it
  // a real date once Marvel sets one and it joins the list on that day.
  { key: "born-again-3", title: "Daredevil: Born Again, season 3", date: null, expected: "March 2027", phase: 6, short: false, kind: "show" }
];

export const ROUTES = ["short", "all"];

const day = iso => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};

export function isOut(title, now = new Date()) {
  const d = day(title.date);
  return Boolean(d) && d <= now;
}

const onRoute = (title, route) => (route === "short" ? title.short : title.phase !== null);

// Everything out by `now` on a route, in release order. This is what the
// progress counts.
export function roadTitles(route = "short", now = new Date()) {
  return ROAD_TITLES.filter(t => onRoute(t, route) && isOut(t, now));
}

// On the route but not out yet. Listed so people know it's ahead.
export function roadAhead(route = "short", now = new Date()) {
  return ROAD_TITLES.filter(t => onRoute(t, route) && !isOut(t, now));
}

export function roadProgress(route, seenKeys, now = new Date()) {
  const seen = new Set(Array.isArray(seenKeys) ? seenKeys : []);
  const titles = roadTitles(route, now);
  const done = titles.filter(t => seen.has(t.key)).length;
  return {
    titles,
    total: titles.length,
    done,
    left: titles.length - done,
    next: titles.find(t => !seen.has(t.key)) || null
  };
}

// How fast you'd need to go. `days` is whole days left on the clock.
export function paceLine(left, days) {
  if (left <= 0) return "You're all caught up.";
  if (!Number.isFinite(days) || days < 1) return "";
  const every = Math.floor(days / left);
  if (every >= 2) return `One every ${every} days gets you there.`;
  if (every === 1) return "One a day gets you there.";
  return `${Math.ceil(left / days)} a day gets you there.`;
}

// "2021, 9 episodes" / "2018" / "2022 special" / "Expected March 2027"
export function titleNote(title) {
  if (!title.date) return title.expected ? `Expected ${title.expected}` : "Date not set";
  const year = title.date.slice(0, 4);
  if (title.kind === "show") return `${year}, ${title.episodes} episodes`;
  if (title.kind === "special") return `${year} special`;
  return year;
}
