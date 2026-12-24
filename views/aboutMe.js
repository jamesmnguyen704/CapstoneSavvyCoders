// File: views/aboutMe.js
// Purpose: About James, the site and his other projects.

import html from "html-literal";
import { pageHead, sectionHead } from "./_ui";
import portfolioScreenshot from "url:../Assets/images/portfolio/portfolio-site.jpg";
import cinemetricsScreenshot from "url:../Assets/images/portfolio/cinemetrics-site.jpg";

// No personal photograph on this page, by the owner's choice.

const SKILL_GROUPS = [
  {
    title: "Languages & Frameworks",
    skills: ["JavaScript (ES6+)", "HTML5 & CSS3", "Node.js + Express", "MongoDB + Mongoose & SQLite", "SQL / PostgreSQL / SQLAlchemy ORM", "Python (Pandas, FastAPI, Automations)"]
  },
  {
    title: "Frontend",
    skills: ["Navigo Router (SPA Routing)", "html-literal templating", "Responsive UI & Modern CSS"]
  },
  {
    title: "Backend & APIs",
    skills: ["FastAPI & RESTful API Design", "JWT Authentication", "TMDB API Integration", "Data Engineering & ETL Pipelines"]
  },
  {
    title: "Cloud & DevOps",
    skills: ["Netlify (Frontend)", "Render (Backend)", "Environment Variables (.env)", "Git & GitHub"]
  },
  {
    title: "Other Tools",
    skills: ["VS Code & Jupyter", "Postman", "QuickBooks Enterprise, SAP, SAGE CRE 300", "Financial Modeling", "Excel Automation (openpyxl)"]
  }
];

const ACCOMPLISHMENTS = [
  "Integrated TMDB API for real-time movie, TV, and people data",
  "Built account creation, secure login, and JWT session handling",
  "User comment system backed by MongoDB, with live moderation controls",
  "Custom UI inspired by cinematic streaming interfaces",
  "Backend email automation for user onboarding",
  "Fully deployed on Netlify + Render with environment isolation"
];

const HIGHLIGHTS = [
  { stat: "9,866 ms to 5 ms", label: "Response time on the Marvel route, after adding a response-cache layer and a boot-time warm-up" },
  { stat: "19 sources", label: "News outlets deduped and balanced so no single wire dominates the feed" },
  { stat: "9 phones", label: "Layout checked at the screen sizes of iPhone 15, 16 and 17, Pixel 8, 9 and 10, Galaxy S24, Z Flip 7 and Z Fold 7" },
  { stat: "No React", label: "The front end is plain JavaScript modules with its own small set of components" }
];

const EXPERIENCE = [
  {
    company: "Commercial solar & energy-storage contractor",
    title: "Finance & Operations Analyst, Internal Developer",
    dates: "Oct 2025 to now",
    location: "St. Louis metro",
    bullets: [
      "Sole developer of the internal operations platform (Python + SQLite) for a commercial solar and energy-storage contractor, consolidating accounting, banking, project, and procurement data into normalized workflows and generated reporting.",
      "Established a source-of-truth architecture: the accounting system stays authoritative, while databases, spreadsheets, and dashboards are derived, dated views with freshness checks.",
      "Automated QuickBooks import preparation with validation, duplicate/conflict checks, and a human approval step — the system fails closed instead of guessing.",
      "Built a reconciliation engine using normalized identifiers and confidence scoring to match bank activity against accounting and project records.",
      "Designed a governed AI agent workflow on Claude Code with task handoffs, recorded decisions, and automated tests around finance safety and data integrity."
    ]
  },
  {
    company: "Keeley Companies",
    title: "Data Analyst",
    dates: "Mar 2025 to May 2025",
    location: "St. Louis, MO",
    bullets: [
      "ERP data migration from SAGE CRE 300 to CMiC — extracted, validated, and reconciled data between systems.",
      "Compared old and new system data meticulously, feeding detailed discrepancy reports to the ETL team.",
      "Handled large datasets in SQL, VS Code, and advanced Excel (XLOOKUP, VLOOKUP, INDEX/MATCH) to ensure migration accuracy."
    ]
  },
  {
    company: "Curtiss-Wright Corporation",
    title: "Staff Accountant",
    dates: "Nov 2022 to Aug 2023",
    location: "Charlotte, NC",
    bullets: [
      "Managed financial reporting and reconciliations on SAP and Oracle, ensuring accuracy across financial statements.",
      "Automated data reconciliation processes, reducing manual errors and improving close efficiency.",
      "Supported budgeting and forecasting by analyzing historical financial trends; managed fixed assets on Sage FAS."
    ]
  },
  {
    company: "Robert Half",
    title: "Professional Consultant",
    dates: "Oct 2021 to Jul 2022",
    location: "Charlotte, NC",
    bullets: [
      "Client-side accounting and reconciliation across Elgi, Essity, and Mood Media.",
      "Covered month-end close, journal entries, bank reconciliation, 401K, bonus, commissions, and audit support.",
      "Automated data reconciliation using Excel to reduce manual cycles."
    ]
  },
  {
    company: "NTT",
    title: "Reconciliation Analyst",
    dates: "May 2019 to Sep 2021",
    location: "Charlotte, NC",
    bullets: [
      "Specialized in sales tax rebates and vendor reconciliations for enterprise tech clients, including Cisco and Dell.",
      "Processed high-volume invoices and resolved unmatched discrepancies in holding accounts on SAP and Oracle.",
      "Covered 11 vendors weekly as payment-processing backup while supporting accurate financial reporting."
    ]
  },
  {
    company: "Top Nails Tech",
    title: "Founder / Business Owner",
    dates: "Aug 2005 to Apr 2018",
    location: "Morganton, NC",
    bullets: [
      "Founded and ran a service business generating $200K+ annual revenue with full P&L ownership — payroll, AP/AR, lease negotiation, and state compliance.",
      "Led a team of six and drove 10–12% year-over-year revenue growth through multi-platform digital marketing.",
      "Built repeatable operational processes from scratch — the origin of how I think about internal tooling today."
    ]
  }
];

// Reverse-chronological by end date, newest first — keeps the timeline
// readable instead of jumping 2025 → 2023 → 2024 → 2025 → 2012.
const EDUCATION = [
  {
    program: "WorkKeys Silver — National Career Readiness",
    school: "ACT",
    dates: "Dec 2025",
    detail: "National Career Readiness Certificate at the Silver level, validating applied math, workplace documents, and graphic literacy."
  },
  {
    program: "Full Stack Web Development Certificate",
    school: "Savvy Coders",
    dates: "Sep 2025 to Dec 2025",
    detail: "12-week immersive full-stack bootcamp in a facilitated Scrum environment running two-week sprints. Built and deployed the Cinemetrics capstone to Netlify/Render."
  },
  {
    program: "Agile Fundamentals (ICP)",
    school: "ICAgile",
    dates: "2024",
    detail: "The lens now used for sprint planning and iterative delivery on internal tooling work."
  },
  {
    program: "Data Science Certification",
    school: "TripleTen",
    dates: "Sep 2023 to May 2024",
    detail: "16 end-to-end data science projects covering Python fundamentals, EDA, statistical testing, classical ML, tree ensembles, NLP, time series, and a CNN regression for computer vision."
  },
  {
    program: "Bachelor's Degree in Accounting",
    school: "Belmont Abbey College",
    dates: "Completed 2012",
    detail: "Financial accounting, managerial accounting, auditing, taxation, and business law — the foundation for a decade of reconciliation work across enterprise ERPs."
  }
];

const LEARNING = [
  { title: "AI agent workflows", detail: "Claude Code agents, MCP tools, and local models — run with explicit handoffs, recorded decisions, and evidence checks before anything acts." },
  { title: "Machine learning", detail: "16 applied projects through TripleTen — a CatBoost churn model (AUC-ROC 0.844) and a CNN age-regression model (~7yr MAE) among them." },
  { title: "Multi-agent development", detail: "Running several Claude Code sessions in parallel on Cinemetrics — named lanes, shared-file conflict rules, and a living project log instead of one thread doing everything in sequence." }
];

const EXTERNAL = `target="_blank" rel="noopener noreferrer"`;

function job(j) {
  return `
    <li class="entry">
      <div class="entry__side"><b>${j.dates}</b><span>${j.location}</span></div>
      <div>
        <h3 class="panel__title">${j.title}</h3>
        <p class="entry__org">${j.company}</p>
        <ul class="bullets">${j.bullets.map(b => `<li>${b}</li>`).join("")}</ul>
      </div>
    </li>`;
}

function school(e) {
  return `
    <li class="entry">
      <div class="entry__side"><b>${e.dates}</b></div>
      <div>
        <h3 class="panel__title">${e.program}</h3>
        <p class="entry__org">${e.school}</p>
        <p>${e.detail}</p>
      </div>
    </li>`;
}

export default () => html`
  <main class="page" id="main" tabindex="-1">
    ${pageHead({
      wall: true,
      title: "James Nguyen",
      note: "Finance and operations analyst who builds the software too. 10+ years of accounting and reconciliation, then data science, then full-stack web development. Based in St. Louis, MO.",
      tools: `
        <div class="btn-row">
          <a class="btn btn--main" href="https://jamesnguyen.netlify.app/" ${EXTERNAL}>Portfolio</a>
          <a class="btn" href="/cinemetrics-journey.html">How this site was built</a>
          <a class="btn" href="https://www.linkedin.com/in/jamesmnguyen704/" ${EXTERNAL}>LinkedIn</a>
          <a class="btn" href="https://github.com/jamesmnguyen704" ${EXTERNAL}>GitHub</a>
        </div>`
    })}

    <section class="band">
      ${sectionHead({ title: "About Cinemetrics" })}
      <div class="pair pair--media">
        <img class="shot" src="${cinemetricsScreenshot}" alt="Cinemetrics home page" loading="lazy" />
        <div class="prose">
          <p>
            Cinemetrics started as my Savvy Coders capstone. It tracks movies, TV, games and what people are
            saying about them, with its own accounts, comments, API and database.
          </p>
          <p>
            At work I build internal operations tools as the only developer, on a private, local-first platform
            that turns scattered exports, statements and documents into a process you can trace.
          </p>
          <ul class="bullets">${ACCOMPLISHMENTS.map(a => `<li>${a}</li>`).join("")}</ul>
        </div>
      </div>
      <dl class="stats">
        ${HIGHLIGHTS.map(h => `<div><dt class="num">${h.stat}</dt><dd>${h.label}</dd></div>`).join("")}
      </dl>
    </section>

    <section class="band">
      ${sectionHead({ title: "Experience" })}
      <ol class="entries">${EXPERIENCE.map(job).join("")}</ol>
    </section>

    <section class="band">
      ${sectionHead({ title: "Education" })}
      <ol class="entries">${EDUCATION.map(school).join("")}</ol>
    </section>

    <section class="band">
      ${sectionHead({ title: "Learning now" })}
      <div class="trio">
        ${LEARNING.map(l => `<article class="panel"><h3 class="panel__title">${l.title}</h3><p>${l.detail}</p></article>`).join("")}
      </div>
    </section>

    <section class="band">
      ${sectionHead({ title: "Skills" })}
      <dl class="facts facts--wide">
        ${SKILL_GROUPS.map(g => `<div><dt>${g.title}</dt><dd>${g.skills.join(", ")}</dd></div>`).join("")}
      </dl>
    </section>

    <section class="band">
      ${sectionHead({ title: "Other projects" })}
      <div class="trio">
        <article class="panel">
          <img class="shot" src="${portfolioScreenshot}" alt="jamesnguyen.netlify.app home page" loading="lazy" />
          <h3 class="panel__title">Personal portfolio</h3>
          <p>My main site: background, work, projects, and short lessons on finance automation and AI workflows. Built with Astro.</p>
          <a class="btn btn--small" href="https://jamesnguyen.netlify.app/" ${EXTERNAL}>Open the portfolio</a>
        </article>
        <article class="panel">
          <h3 class="panel__title">Bait &amp; Switch</h3>
          <p>A fishing app for the St. Louis and Metro East area: a live map of nearby lakes, rivers and ponds with wind, pressure, moonrise and sunset, a species catalog, gear, tournaments, a catch feed and a 7-day trip planner.</p>
          <a class="btn btn--small" href="https://bait-and-switch-jamesmnguyen704s-projects.vercel.app/" ${EXTERNAL}>Open Bait &amp; Switch</a>
        </article>
        <article class="panel">
          <h3 class="panel__title">Operations automation platform (private)</h3>
          <p>A local-first back office built in stages, from intake to reconciliation to publishing, that turns messy exports and documents into a process with evidence behind it. Sensitive output always waits for a person to approve it.</p>
          <p>Current focus: AI assistants with limited roles that go through explicit approvals, and checks that catch out-of-date data.</p>
        </article>
      </div>
    </section>
  </main>
`;
