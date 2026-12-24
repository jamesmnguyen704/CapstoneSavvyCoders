// File: store/theaters.js
// Purpose: State store for the In Theaters view (now playing + ZIP lookup).
// Notes: `zip` stays empty until the visitor types one. index.js remembers it
//        on their device, so they land on their own theaters next time.
export default {
  header: "In Theaters",
  view: "Theaters",
  zip: "",
  location: null, // { zip, city, state, lat, lng }
  radius: 25,
  theaters: [],
  results: [],
  sort: "popular", // popular | rated | newest
  loading: false,
  error: "",
  nearbyFailed: false // the theater lookup didn't answer
};
