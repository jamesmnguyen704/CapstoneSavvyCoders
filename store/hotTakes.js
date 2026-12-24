// File: store/hotTakes.js
// Purpose: State for the "Hot Takes" page — the busiest comment threads site-wide.
export default {
  header: "Hot Takes",
  view: "HotTakes",
  threads: [],
  loading: true,
  failed: false, // true when the comment server didn't answer
  // "human" (real visitors only) is the default and the only one that should
  // ever be called "Hot Takes" — "character" is the bot-thread leaderboard,
  // a clearly separate surface so one is never mistaken for the other.
  audience: "human"
};
