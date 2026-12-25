// File: views/privacy.js
// Purpose: What the site stores and who it talks to, in plain words.
// Notes:   Keep this true. Changing what's saved, or adding a service, means
//          changing this page in the same pull request.
import html from "html-literal";
import { pageHead, sectionHead } from "./_ui";

export default () => html`
  <main class="page" id="main" tabindex="-1">
    ${pageHead({ wall: true, title: "Privacy", note: "Cinemetrics is a personal project. No ads, no tracking, nothing sold." })}
    <section class="band prose">
      ${sectionHead({ title: "Kept on your device" })}
      <ul class="bullets">
        <li>Your diary: what you watched, when, your stars and your notes. The files you save from it are made on your device too</li>
        <li>My List, the titles you've ticked on the Marvel tracker, and whether spoilers are hidden</li>
        <li>The ZIP code you typed on In Theaters, and the streaming services you picked</li>
        <li>If you log in, the pass that keeps you logged in</li>
      </ul>
      <p>Clearing this site's data in your browser removes all of it.</p>
    </section>
    <section class="band prose">
      ${sectionHead({ title: "Kept on the server, only if you sign up" })}
      <ul class="bullets">
        <li>Your username, email address and a scrambled copy of your password that can't be read back</li>
        <li>Comments, votes, ratings and what you mark as watched</li>
      </ul>
      <p>Comments show your username to everyone. Your email address is never shown.</p>
    </section>
    <section class="band prose">
      ${sectionHead({ title: "Who else is involved" })}
      <ul class="bullets">
        <li>Netlify and Render host the site, and like any host they can see your IP address</li>
        <li>Movie and show pictures come from TMDB, news pictures from the news sites, and trailers from YouTube</li>
        <li>If you sign up, one welcome email goes out through Resend</li>
        <li>A ZIP code you enter goes to Zippopotam to find the town, and the town's location to OpenStreetMap to find theaters</li>
      </ul>
    </section>
    <section class="band prose">
      ${sectionHead({ title: "Questions, or want your account removed?" })}
      <p>Message <a class="link" href="https://www.linkedin.com/in/jamesmnguyen704/" target="_blank" rel="noopener noreferrer">James Nguyen on LinkedIn</a>.</p>
    </section>
  </main>
`;
