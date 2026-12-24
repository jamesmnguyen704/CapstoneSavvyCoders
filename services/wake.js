// File: services/wake.js
// Purpose: Notice when the API is slow to answer, so the page can say why. The
//          server sleeps when nobody is using it and the first visit wakes it.
import axios from "axios";

const SLOW_MS = 3500;
let pending = 0;
let timer = null;
let shown = false;

function announce(slow) {
  if (slow === shown) return;
  shown = slow;
  window.dispatchEvent(new CustomEvent("api:slow", { detail: slow }));
}

function started(config) {
  pending += 1;
  if (!timer) timer = setTimeout(() => announce(true), SLOW_MS);
  return config;
}

// Any answer, even an error, means the server is awake.
function finished() {
  pending = Math.max(0, pending - 1);
  clearTimeout(timer);
  timer = null;
  announce(false);
}

export function watchForSlowServer() {
  axios.interceptors.request.use(started);
  axios.interceptors.response.use(
    res => {
      finished();
      return res;
    },
    err => {
      finished();
      return Promise.reject(err);
    }
  );
}
