// File: views/profile.js
// Purpose: Profile view — decodes the JWT from localStorage and shows user info.
// Notes: Reuses the existing #logoutBtn id so the logout handler in index.js works.
//        Purely read-only — no API calls, no mutations.

import html from "html-literal";
import { esc, pageHead } from "./_ui";

function decodeToken(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload;
  } catch {
    return null;
  }
}

function formatExpiry(exp) {
  if (!exp) return "—";
  const ms = exp * 1000;
  const now = Date.now();
  if (ms <= now) return "Expired";
  const mins = Math.round((ms - now) / 60000);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.round(mins / 60);
  return `${hrs} hr`;
}

export default () => {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("token") : null;
  const payload = token ? decodeToken(token) : null;

  if (!token || !payload) {
    return html`
      <main class="page" id="main" tabindex="-1">
        ${pageHead({ wall: true, title: "Profile", note: "You're not logged in." })}
        <section class="band band--narrow">
          <div class="panel panel--center">
            <p>Log in to see your account. My List works without one.</p>
            <div class="btn-row">
              <a class="btn btn--main" href="/login" data-navigo>Log in</a>
              <a class="btn" href="/signup" data-navigo>Sign up</a>
            </div>
          </div>
        </section>
      </main>
    `;
  }

  return html`
    <main class="page" id="main" tabindex="-1">
      ${pageHead({ wall: true, title: esc(payload.username || "Profile"), note: esc(payload.email || "") })}
      <section class="band band--narrow">
        <div class="panel">
          <dl class="facts">
            <div><dt>User ID</dt><dd><code>${esc(payload.id || "Unknown")}</code></dd></div>
            <div><dt>Logged in for another</dt><dd>${formatExpiry(payload.exp)}</dd></div>
          </dl>
          <button id="logoutBtn" type="button" class="btn">Log out</button>
        </div>
      </section>
    </main>
  `;
};
