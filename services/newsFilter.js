// File: services/newsFilter.js
// Purpose: Keep "Movie news" about movies and TV. Two of the feeds behind it
//          cover much more: Polygon is mostly games, BBC is all entertainment.
//          Their stories stay only when they mention the screen.

const MIXED = new Set(["Polygon", "BBC"]);
const SCREEN =
  /\b(?:films?|movies?|cinemas?|box[- ]office|hollywood|trailers?|sequels?|directors?|actors?|actress(?:es)?|oscars?|baftas?|emmys?|netflix|hulu|hbo|disney|pixar|marvel|avengers|star wars|tv (?:show|series)|sitcom|season \d+|stunt)\b/i;
const GAMES = /\b(?:video ?games?|gameplay|walkthrough|where to find|how to (?:get|beat|unlock)|playstation|xbox|nintendo|switch 2|steam deck|dlc|patch notes)\b/i;

export function aboutTheScreen(article) {
  if (!MIXED.has(article?.source)) return true;
  const text = `${article.title || ""} ${article.excerpt || ""}`;
  return SCREEN.test(text) && !GAMES.test(article.title || "");
}
