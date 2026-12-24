// File: store/movies.js
// Purpose: State store for the merged Movies view (hero slider + filters + grid).
export default {
  header: "Movies",
  view: "Movies",
  genres: [],           // full TMDB genre list (lazy-loaded)
  selectedGenres: [],   // active genre ids
  year: "",             // "" means any
  minRating: 0,
  mine: false,          // only what the visitor's own services include
  failed: false,        // the server didn't answer
  mineBroken: false,    // the server didn't apply that filter
  sort: "trending",
  results: [],          // hero uses results[0..5]; grid uses the full list
  total_results: 0,
  page: 1,
  total_pages: 1,
  loading: false
};
