// File: views/signup.js
// Purpose: Sign up form. Submit handling lives in index.js (attachSignupHandler).
import html from "html-literal";
import { ACCOUNTS_OFF, accountsOff, esc, pageHead } from "./_ui";

const form = state => html`
      <form id="signupForm" class="panel form" novalidate>
        <label class="field">
          <span>Username</span>
          <input type="text" id="username" autocomplete="username" value="${esc(state.form?.username || "")}" required />
        </label>
        <label class="field">
          <span>Email</span>
          <input type="email" id="email" autocomplete="email" value="${esc(state.form?.email || "")}" required />
        </label>
        <label class="field">
          <span>Password <small>At least 6 characters</small></span>
          <input type="password" id="password" autocomplete="new-password" minlength="6" required />
        </label>
        <p id="authMsg" class="auth-msg" role="alert" aria-live="polite"></p>
        <button type="submit" class="btn btn--main">Sign up</button>
        <p class="form__foot">Your email is only for your account. <a href="/privacy" data-navigo>What's kept and why</a></p>
        <p class="form__foot">Already have an account? <a href="/login" data-navigo>Log in</a></p>
      </form>`;

export default state => html`
  <main class="page" id="main" tabindex="-1">
    ${pageHead({ wall: true, title: "Sign up", note: "An account lets you comment, rate movies and mark what you've watched. My List works without one." })}
    <section class="band band--narrow">
      ${accountsOff() ? ACCOUNTS_OFF : form(state)}
    </section>
  </main>
`;
