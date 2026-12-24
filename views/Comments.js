// File: views/Comments.js
// Purpose: One movie's comment thread. The form and list come from components/Comments.
import html from "html-literal";
import CommentsComponent from "../components/Comments";
import { esc, pageHead } from "./_ui";

export default state => html`
  <main class="page" id="main" tabindex="-1">
    ${pageHead({
      title: esc(state.movieTitle || "Comments"),
      note: "What people are saying about it.",
      art: state.movieBackdrop || null,
      tools: `<a class="btn" href="/" data-navigo>Back to movies</a>`
    })}
    <section class="band band--narrow">${CommentsComponent(state)}</section>
  </main>
`;
