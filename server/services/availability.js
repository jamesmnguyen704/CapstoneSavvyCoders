// File: server/services/availability.js
// Purpose: One rule for the "where to watch" label on a movie or show card.
// Notes:   A film can be in theaters and on a subscription service at once
//          (Netflix gives its own films a short theater run), so being in
//          theaters must not hide that it's streaming. Subscriptions only,
//          never rent or buy prices. `services` lists every service by TMDB
//          number, so the site can match them to the ones a visitor pays for.

// The services most people have, in the order the label prefers them. TMDB also
// lists cable channels' apps (TNT, TBS) and live TV bundles, which need a cable
// or live TV plan, so those are only named when nothing here carries the title.
const WELL_KNOWN = [8, 1899, 337, 9, 15, 350, 386, 2303];

export function availabilityOf(inTheaters, flatrate) {
  const rank = p => (WELL_KNOWN.includes(p.provider_id) ? WELL_KNOWN.indexOf(p.provider_id) : WELL_KNOWN.length);
  // Otherwise the shortest name: "Netflix" comes beside resold versions like
  // "Netflix Standard with Ads", and the shortest is the service itself.
  const services = [...(flatrate || [])]
    .sort((a, b) => rank(a) - rank(b) || a.provider_name.length - b.provider_name.length)
    .map(p => ({
      id: p.provider_id,
      name: p.provider_name,
      logo: p.logo_path ? `https://image.tmdb.org/t/p/w45${p.logo_path}` : null
    }));
  if (!services.length) return inTheaters ? { type: "theaters", label: "Playing in theaters" } : null;
  const [{ name, logo }] = services;
  return {
    type: "streaming",
    provider: name,
    label: inTheaters ? `In theaters and on ${name}` : `Now streaming on ${name}`,
    logo,
    services
  };
}
