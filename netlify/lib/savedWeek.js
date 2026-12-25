// File: netlify/lib/savedWeek.js
// Purpose: The saved copy's shelf (Netlify Blobs) and the server it's filled from.
// Notes:   The shelf belongs to the whole site, previews included. The address is
//          written here, as in edge-functions/link-preview.js: it's public.
import { getStore } from "@netlify/blobs";
import { createWeek } from "./week.js";

const API = "https://capstonesavvycoders.onrender.com";
const WAIT_MS = 20000;
const KEY = "this-week-v1";

export const savedWeek = () => {
  const shelf = getStore("cinemetrics");
  return createWeek({
    store: { get: () => shelf.get(KEY, { type: "json" }), set: week => shelf.setJSON(KEY, week) },
    fetchJson: async path => {
      const answer = await fetch(API + path, { signal: AbortSignal.timeout(WAIT_MS) });
      if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
      return answer.json();
    }
  });
};
