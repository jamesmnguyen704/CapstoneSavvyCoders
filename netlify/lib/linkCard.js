// File: netlify/lib/linkCard.js
// Purpose: Turns the site's general link preview into one for a single movie or
//          show: its own title, sentence and picture.
// Notes:   Used by netlify/edge-functions/link-preview.js. Kept apart so it can
//          be tested without Netlify (linkCard.test.js).

const SITE = "https://capstonesavvycoders.netlify.app";

// Titles and overviews on TMDB are written by anyone, so they're escaped.
const esc = s =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function clip(text, most = 200) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length <= most ? clean : `${clean.slice(0, most - 1).replace(/\s+\S*$/, "")}…`;
}

export function cardFor(item, path) {
  const name = item?.title || item?.name;
  if (!name) return null;
  const year = String(item.release_date || item.first_air_date || "").slice(0, 4);
  const art = item.backdrop_path ? `w1280${item.backdrop_path}` : item.poster_path ? `w780${item.poster_path}` : null;
  return {
    title: `${name}${year ? ` (${year})` : ""} | Cinemetrics`,
    description: clip(item.overview) || `Cast, trailer and where to watch ${name}.`,
    image: art && `https://image.tmdb.org/t/p/${art}`,
    url: SITE + path
  };
}

// Swaps whole tags rather than their values, because the build drops the quotes
// wherever HTML allows it. Functions as replacements, so a "$" in a title isn't
// read as a pattern.
export function withCard(html, card) {
  const tags = {
    description: card.description,
    "og:title": card.title,
    "og:description": card.description,
    "og:url": card.url,
    "og:image": card.image,
    "twitter:title": card.title,
    "twitter:description": card.description,
    "twitter:image": card.image
  };
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(card.title)}</title>`)
    .replace(/<link rel="?canonical"?[^>]*>/, () => `<link rel="canonical" href="${esc(card.url)}">`)
    .replace(/<meta (property|name)="?([\w:]+)"?\s[^>]*>/g, (tag, attr, name) => (tags[name] ? `<meta ${attr}="${name}" content="${esc(tags[name])}">` : tag));
}
