// File: netlify/edge-functions/link-preview.js
// Purpose: When a /movie, /show or /this-week link is pasted into a chat or a post,
//          the app showing the preview gets that page's own picture and words.
// Notes:   Those apps don't run the site's JavaScript, so the words have to be in
//          the page already. Only they reach this function: visitors' browsers
//          don't match `header` and get the plain page as before. If the server is
//          asleep or doesn't know the title, the site's general preview is used.
import { cardFor, weekCard, withCard } from "../lib/linkCard.js";

const API = "https://capstonesavvycoders.onrender.com";
const WAIT_MS = 8000;

export default async (request, context) => {
  const page = await context.next();
  const { pathname, origin } = new URL(request.url);
  const isWeek = /^\/this-week\/?$/.test(pathname);
  const [, kind, id] = pathname.match(/^\/(movie|show)\/(\d+)\/?$/) || [];
  if (!(id || isWeek) || !page.ok) return page;
  try {
    const facts = isWeek ? `${origin}/api/this-week` : `${API}/${kind === "show" ? "tv" : "movies"}/${id}/details`;
    const answer = await fetch(facts, { signal: AbortSignal.timeout(WAIT_MS) });
    const card = answer.ok && (isWeek ? weekCard(await answer.json()) : cardFor(await answer.json(), pathname));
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
  path: ["/movie/*", "/show/*", "/this-week"],
  // iMessage calls itself both facebookexternalhit and Twitterbot.
  header: {
    "user-agent":
      "(facebookexternalhit|Facebot|meta-externalagent|Twitterbot|Slackbot|Discordbot|WhatsApp|TelegramBot|LinkedInBot|Pinterest|redditbot|Bluesky|Mastodon|Embedly|Iframely|Applebot|Googlebot|bingbot)"
  },
  onError: "bypass"
};
