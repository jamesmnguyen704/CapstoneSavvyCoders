// File: views/_services.js
// Purpose: "Only my services": the switch, and the list of services to pick.
//          The same two pieces on Home, TV and My List.
// Notes:   Choices are kept by services/myServices.js. Clicks are handled once
//          in index.js (attachServicesHandler); `where` names the page's list.
import { SERVICES, myServices } from "../services/myServices.js";

export const serviceSwitch = (where, on) =>
  `<button type="button" class="switch" role="switch" aria-checked="${Boolean(on)}" data-mine-switch="${where}"><span class="switch__dot" aria-hidden="true"></span>Only my services</button>`;

// Folded to one line once something is picked. It stays open while someone is
// still picking, even though every pick draws it again.
let picking = false;
export const setPicking = on => (picking = on);

export function servicePicker(where) {
  const mine = myServices();
  const names = SERVICES.filter(s => mine.includes(s.key)).map(s => s.name);
  return `
    <details class="services"${picking || !names.length ? " open" : ""}>
      <summary>${names.length ? `<span>${names.join(", ")}</span> <span class="services__change">Change</span>` : "Which services do you have?"}</summary>
      <div class="chips" role="group" aria-label="Services you have">
        ${SERVICES.map(s => {
          const on = mine.includes(s.key);
          return `<button type="button" class="chip${on ? " is-on" : ""}" aria-pressed="${on}" data-my-service="${s.key}" data-mine-for="${where}">${s.name}</button>`;
        }).join("")}
      </div>
    </details>`;
}

export const PICK_FIRST = `<p class="empty">Pick at least one service above and this fills in.</p>`;
