// File: views/login.js
// Purpose: Log in form. Submit handling lives in index.js (attachLoginHandler).
import html from "html-literal";
import { ACCOUNTS_OFF, accountsOff, pageHead } from "./_ui";

const form = () => html`
      <form id="loginForm" class="panel form" novalidate>
        <label class="field">
          <span>Username or email</span>
          <input type="text" id="loginId" autocomplete="username" required />
        </label>
        <label class="field">
          <span>Password</span>
          <input type="password" id="password" autocomplete="current-password" required />
        </label>
        <p id="authMsg" class="auth-msg" role="alert" aria-live="polite"></p>
        <button type="submit" class="btn btn--main">Log in</button>
        <p class="form__foot">No account yet? <a href="/signup" data-navigo>Sign up</a></p>
      </form>`;

export default () => html`
  <main class="page" id="main" tabindex="-1">
    ${pageHead({ wall: true, title: "Log in", note: "Comment, rate movies and keep track of what you've watched." })}
    <section class="band band--narrow">
      ${accountsOff() ? ACCOUNTS_OFF : form()}
    </section>
  </main>
`;
