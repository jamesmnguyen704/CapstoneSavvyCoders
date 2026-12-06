// File: views/_marvelData.js
// Purpose: sourced facts for the Doomsday → Secret Wars experience (home
//          spotlight, Marvel hub "Road to Secret Wars").
// Source: cinemetrics-lab/MARVEL_DOOMSDAY_SECRET_WARS_RESEARCH.md, verified
//         2026-12-05 by Claude Chrome — Cinemetrics Main. Every entry carries a
//         status; only CONFIRMED is ever rendered as fact. RUMOR is not stored.
// Notes:  Pure: no DOM and no imports, so it can be tested in plain Node.
//         Correct facts here, not in the views.

export const FILMS = {
  bnd: { id: "film:spider-man-brand-new-day", tmdb: 969681, title: "Spider-Man: Brand New Day" },
  doomsday: { id: "film:avengers-doomsday", tmdb: 1003596, title: "Avengers: Doomsday" },
  secretWars: { id: "film:avengers-secret-wars", tmdb: 1003598, title: "Avengers: Secret Wars" }
};

// One row per film × region (research §4.1). The US row is the fallback.
export const RELEASES = [
  { film: "bnd", region: "US", date: "2026-07-31", status: "CONFIRMED", source: "https://www.gamereactor.eu/?p=105243" },
  { film: "doomsday", region: "US", date: "2026-12-18", status: "CONFIRMED", source: "https://movies.disney.com/avengers-doomsday" },
  { film: "doomsday", region: "GB", date: "2026-12-16", status: "CONFIRMED", source: "https://www.disneyplus.com/en-gb/explore/articles/countdown-to-avengers-doomsday" },
  { film: "doomsday", region: "IN", date: "2026-12-17", status: "REPORTED", source: "https://www.newsbytesapp.com/news/entertainment/avengers-doomsday-rating-and-runtime-unveiled/story" },
  { film: "doomsday", region: "JP", date: "2026-12-18", status: "REPORTED", source: "https://www.comicbasics.com/?p=199723" },
  { film: "secretWars", region: "US", date: "2027-12-17", status: "CONFIRMED", source: "https://www.marvel.com/movies/avengers-secret-wars" }
];

const REGION_NAMES = { US: "US", GB: "UK", IN: "India", JP: "Japan" };

// Doomsday cast as announced by Disney (2025-03-26 post + movies.disney.com,
// research §1.4). `character` is the official caption, or null when the
// official page gives none: don't fill it in from TMDB or fan wikis.
export const DOOMSDAY_CAST = [
  ["Robert Downey Jr.", "Doctor Doom"],
  ["Chris Evans", "Steve Rogers"],
  ["Chris Hemsworth", "Thor"],
  ["Pedro Pascal", "Mister Fantastic"],
  ["Paul Rudd", "Ant-Man"],
  ["Anthony Mackie", "Captain America"],
  ["Florence Pugh", "Yelena"],
  ["Vanessa Kirby", "Invisible Woman"],
  ["Ebon Moss-Bachrach", "The Thing"],
  ["Joseph Quinn", "Human Torch"],
  ["Sebastian Stan", "Winter Soldier"],
  ["Wyatt Russell", "U.S. Agent"],
  ["Channing Tatum", "Gambit"],
  ["Simu Liu", "Shang-Chi"],
  ["Hayley Atwell", "Peggy Carter"],
  ["Letitia Wright", "Shuri"],
  ["David Harbour", "Red Guardian"],
  ["Danny Ramirez", "Falcon"],
  ["Winston Duke", "M'Baku"],
  ["Hannah John-Kamen", "Ghost"],
  ["Kathryn Newton", "Cassie Lang"],
  ["Rebecca Romijn", "Mystique"],
  ["James Marsden", "Cyclops"],
  ["Tom Hiddleston", null],
  ["Patrick Stewart", null],
  ["Ian McKellen", null],
  ["Alan Cumming", null],
  ["Kelsey Grammer", null],
  ["Lewis Pullman", null],
  ["Tenoch Huerta Mejía", null],
  ["Mabel Cadena", null],
  // The official page spells it "Livanalli"; TMDB has "Livinalli". Both match.
  ["Alex Livinalli", null, ["alex livanalli"]]
].map(([name, character, aliases = []]) => ({ name, character, aliases }));

const norm = s =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

// The official cast entry for a TMDB credit name, or null if Marvel hasn't
// announced that person (the TMDB-only names are not shown).
export function officialCastEntry(name) {
  const n = norm(name);
  return DOOMSDAY_CAST.find(c => norm(c.name) === n || c.aliases.includes(n)) || null;
}

// Official videos on the Marvel Entertainment YouTube channel (research §1.5).
// Played through YouTube only; never rehosted.
export const DOOMSDAY_VIDEOS = [
  { id: "Wb8Tq_HD4E8", title: "Final Trailer", date: "2026-11-23", kind: "Final trailer" },
  { id: "Fg0jyss_YnU", title: "The Return", date: "2026-11-18", kind: "Spot" },
  { id: "UfNu7pcR0e8", title: "In Theaters December 18", date: "2026-10-24", kind: "TV spot" },
  { id: "X1aFkAkFASk", title: "Special Look", date: "2026-08-14", kind: "Special look" },
  { id: "irVNGjRFZGk", title: "Official Trailer", date: "2026-07-20", kind: "Trailer" },
  { id: "399Ez7WHK5s", title: "Only in Theaters December 18, 2026", date: "2026-01-13", kind: "Teaser 4" },
  { id: "kH1XlwHQv9o", title: "The X-Men Will Return", date: "2026-01-06", kind: "Teaser 3" },
  { id: "1clWprLC5Ak", title: "Thor Will Return", date: "2025-12-30", kind: "Teaser 2" },
  { id: "UiMg566PREA", title: "Steve Rogers Will Return", date: "2025-12-23", kind: "Teaser 1" }
];

// Disney+ "Countdown to Avengers: Doomsday" collection, in its own order
// (research §3.1, revised 2026-11-25).
export const ROAD_TO_DOOMSDAY = {
  source: "https://www.disneyplus.com/explore/articles/countdown-to-avengers-doomsday",
  titles: [
    "X-Men",
    "X2",
    "Captain America: The First Avenger",
    "The Avengers",
    "Avengers: Infinity War",
    "Avengers: Endgame",
    "Loki (Seasons 1–2)",
    "Doctor Strange in the Multiverse of Madness",
    "Spider-Man: No Way Home",
    "Shang-Chi and the Legend of the Ten Rings",
    "Black Panther: Wakanda Forever",
    "Captain America: Brave New World",
    "Thunderbolts*",
    "The Fantastic Four: First Steps",
    "Deadpool & Wolverine"
  ]
};

// Secret Wars: only what Marvel has said (research §2), and comic history
// kept visibly separate from it (§2.3).
export const SECRET_WARS = {
  directors: "Anthony Russo & Joe Russo",
  writers: null, // CONFLICTED between sources: shown as TBA
  confirmedCast: ["Robert Downey Jr. (Doctor Doom)"],
  synopsis: null,
  source: "https://www.marvel.com/movies/avengers-secret-wars",
  confirmed: [
    "Dated December 17, 2027 (US), directed by the Russos.",
    "Robert Downey Jr. returns as Doctor Doom, the villain of both films.",
    "Marvel positions Doomsday as leading into Secret Wars."
  ],
  comicCanon: [
    ["Battleworld", "In the 2015 comic, a patchwork world built from destroyed realities."],
    ["Incursions", "Universes colliding: the setup for the 2015 comic event."],
    ["God Emperor Doom", "In the comic, Doom rules Battleworld as its god."],
    ["Franklin Richards", "His reality-shaping power matters in comic lore. He appears in First Steps."]
  ]
};

// "en-GB" → "GB". Falls back to US for anything we have no date for.
export function viewerRegion(lang) {
  const l = lang ?? (typeof navigator !== "undefined" ? navigator.language : "");
  const m = /[-_]([A-Za-z]{2})\b/.exec(String(l || ""));
  return m ? m[1].toUpperCase() : "US";
}

// The release row for a film in the viewer's region, else the US row.
// `isFallback` tells the view to label the date "US date".
export function releaseFor(film, region = "US") {
  const rows = RELEASES.filter(r => r.film === film);
  const own = rows.find(r => r.region === region && r.status === "CONFIRMED");
  const us = rows.find(r => r.region === "US");
  const row = own || us || null;
  if (!row) return null;
  return {
    ...row,
    regionName: REGION_NAMES[row.region] || row.region,
    isFallback: !own && region !== "US"
  };
}

const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export function parseIsoDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;
}

// Research §4.4. NOW_PLAYING needs regional theatrical evidence we don't have
// client-side, so a past date reads RELEASED. HOME_RELEASE needs a confirmed
// streaming date, which doesn't exist yet.
export function filmState(film, now = new Date(), region = "US") {
  const rel = releaseFor(film, region);
  const day = rel && parseIsoDay(rel.date);
  if (!day) return { state: "TBA", days: null, release: rel };
  const days = Math.round((day - startOfDay(now)) / 864e5);
  // clockDays: whole days left on a live clock to local midnight of release,
  // the rule every countdown on the site displays (matches the hero clock).
  const clockDays = Math.max(0, Math.floor((day - now) / 864e5));
  return { state: days > 0 ? "UPCOMING" : "RELEASED", days, clockDays, release: rel };
}

export function dayLabel(iso) {
  const d = parseIsoDay(iso);
  return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "TBA";
}
