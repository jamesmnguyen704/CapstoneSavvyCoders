// File: services/spoilers.js
// Purpose: Decide whether a news headline could spoil something, and remember
//          whether the visitor wants those headlines covered.
// Notes:   Pure except for the two storage helpers, so it can be tested in Node.
//          The server's Doomsday feed only drops headlines containing words like
//          "spoiler" or "leak". A headline that simply gives the plot away gets
//          through, so this covers anything that names a film while it is new.

const KEY = "cm_hide_spoilers_v1";
const DAY_MS = 864e5;

// Films people are still catching up on. Covered from a week before release
// (press screenings) until `weeks` after it, then the entry stops applying.
export const FRESH_FILMS = [
  {
    title: "Avengers: Doomsday",
    release: "2026-12-18",
    weeks: 10,
    test: /\b(?:doomsday|secret wars|doctor doom|dr\.? doom|victor von doom)\b/i
  }
];

// Words that announce a spoiler whatever the title is.
const SPOILER_WORDS =
  /\b(?:spoil\w*|ending explained|finale explained|post-?credits?|mid-?credits?|who dies|dies in|death of|killed off|cameos? (?:list|explained|revealed)|plot leak\w*)\b/i;

// Returns the reason a headline is covered, or null when it is safe to show.
export function spoilerReason(article, now = new Date()) {
  const text = `${article?.title || ""} ${article?.excerpt || ""}`;
  const film = FRESH_FILMS.find(f => {
    const release = new Date(`${f.release}T00:00:00`).getTime();
    const from = release - 7 * DAY_MS;
    const until = release + f.weeks * 7 * DAY_MS;
    return now.getTime() >= from && now.getTime() < until && f.test.test(text);
  });
  if (film) return film.title;
  return SPOILER_WORDS.test(article?.title || "") ? "a movie or show" : null;
}

// Covered by default: someone who has seen the film can turn it off once.
export function spoilersHidden() {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSpoilersHidden(hidden) {
  try {
    localStorage.setItem(KEY, hidden ? "on" : "off");
  } catch {
    /* private mode: the switch still works for this page view */
  }
}
