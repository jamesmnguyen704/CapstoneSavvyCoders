// File: server/services/availability.js
// Purpose: One rule for the "where to watch" label on a movie card.
// Notes:   A film can be in theaters and on a subscription service at once
//          (Netflix gives its own films a short theater run), so being in
//          theaters must not hide that it's streaming. Subscriptions only,
//          never rent or buy prices.

export function availabilityOf(inTheaters, flatrate) {
  // TMDB lists "Netflix" beside resold versions like "Netflix Standard with
  // Ads". The shortest name is the service itself.
  const service = [...(flatrate || [])].sort((a, b) => a.provider_name.length - b.provider_name.length)[0];
  if (!service) return inTheaters ? { type: "theaters", label: "Playing in theaters" } : null;
  const name = service.provider_name;
  return {
    type: "streaming",
    provider: name,
    label: inTheaters ? `In theaters and on ${name}` : `Now streaming on ${name}`,
    logo: service.logo_path ? `https://image.tmdb.org/t/p/w45${service.logo_path}` : null
  };
}
