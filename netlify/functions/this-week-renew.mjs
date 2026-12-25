// File: netlify/functions/this-week-renew.mjs
// Purpose: Renews the saved copy morning and evening, so it's right even on a day
//          nobody visits. The first run of each pair wakes the server, which can
//          take longer than a scheduled function may run; the second gets the answer.
// Notes:   Times are UTC. Netlify runs this on the live site only, not on previews.
import { savedWeek } from "../lib/savedWeek.js";

export default async () => {
  try {
    const week = await savedWeek().renew();
    console.log(`Saved ${week.releases.length} dates and ${week.tops.length} shows`);
  } catch (err) {
    console.log("Kept the old copy:", err.message);
  }
};

export const config = { schedule: "0,5 10,22 * * *" };
