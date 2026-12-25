// File: store/myList.js
// Purpose: State store for the My List view. The actual data lives in
//          localStorage via services/watchlist.js; the view reads it directly.
export default {
  header: "My List",
  view: "MyList",
  adminUsers: [],
  kind: "all",          // "all", "movie" or "show"
  mine: false,          // only what the visitor's own services include
  where: null,          // where each saved title streams, once it's known
  whereFailed: false,
  year: null            // the year Stats is showing
};
