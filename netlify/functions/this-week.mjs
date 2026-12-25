// File: netlify/functions/this-week.mjs
// Purpose: GET /api/this-week: this week's facts from the saved copy, so the page
//          loads while the server is asleep. See netlify/lib/week.js.
import { savedWeek } from "../lib/savedWeek.js";

export default async (request, context) => {
  const week = await savedWeek()(work => context.waitUntil(work));
  return week
    ? Response.json(week, { headers: { "Cache-Control": "public, max-age=300" } })
    : Response.json({ message: "Nothing saved yet" }, { status: 503, headers: { "Cache-Control": "no-store" } });
};

export const config = { path: "/api/this-week", method: "GET" };
