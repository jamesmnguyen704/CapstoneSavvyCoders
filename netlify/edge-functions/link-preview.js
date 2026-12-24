// File: netlify/edge-functions/link-preview.js
// Purpose: When a /movie or /show link is pasted into a chat or a post, the app
//          showing the preview gets that title's own picture and words.
// Notes:   Those apps don't run the site's JavaScript, so the words have to be in
//          the page already. Only they reach this function: visitors' browsers
//          don't match `header` and get the plain page as before. If the server is
//          asleep or doesn't know the title, the site's general preview is used.
import { cardFor, withCard } from "../lib/linkCard.js";

const API = "https://capstonesavvycoders.onrender.com";
const WAIT_MS = 8000;

export default async (request, context) => {
  const page = await context.next();
  const { pathname } = new URL(request.url);
  const [, kind, id] = pathname.match(/^\/(movie|show)\/(\d+)\/?$/) || [];
  if (!id || !page.ok) return page;
  try {
    const answer = await fetch(`${API}/${kind === "show" ? "tv" : "movies"}/${id}/details`, { signal: AbortSignal.timeout(WAIT_MS) });
    const card = answer.ok && cardFor(await answer.json(), pathname);
    if (!card) return page;
    const headers = new Headers(page.headers);
    headers.delete("content-length");
    headers.delete("etag");
    return new Response(withCard(await page.clone().text(), card), { status: page.status, headers });
  } catch {
    return page;
  }
};

export const config = {
  path: ["/movie/*", "/show/*"],
  // iMessage calls itself both facebookexternalhit and Twitterbot.
  header: {
    "user-agent":
      "(facebookexternalhit|Facebot|meta-externalagent|Twitterbot|Slackbot|Discordbot|WhatsApp|TelegramBot|LinkedInBot|Pinterest|redditbot|Bluesky|Mastodon|Embedly|Iframely|Applebot|Googlebot|bingbot)"
  },
  onError: "bypass"
};
