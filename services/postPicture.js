// File: services/postPicture.js
// Purpose: Draws the picture for a post: 1080 by 1350, in the site's own type and
//          colours. Loaded only by the post maker.
// Notes:   Posters are there to say which film it is. No stills, no scenes, no
//          logos of the services. TMDB lets other sites draw its pictures.
const W = 1080;
const H = 1350;
const EDGE = 72;
const WHITE = "#f5f3ef";
const MUTE = "#a8abb3";
const GOLD = "#f5c518";
const RED = "#e3171f";
const LIFT = "#24262c";
const TITLE = '"Bebas Neue"';
const BODY = "Barlow";

const picture = path =>
  new Promise(done => {
    if (!path) return done(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = `https://image.tmdb.org/t/p/w500${path}`;
  });

const fonts = () => Promise.all([`400 100px ${TITLE}`, `500 40px ${BODY}`, `600 40px ${BODY}`].map(f => document.fonts.load(f)));

function write(c, text, x, y, { font, colour = WHITE, align = "left" }) {
  c.font = font;
  c.fillStyle = colour;
  c.textAlign = align;
  c.fillText(text, x, y);
}

// Breaks a title over lines, and ends the last one with … when it can't fit.
function lines(c, text, font, width, most) {
  c.font = font;
  const out = [];
  let line = "";
  for (const word of String(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && c.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  out.push(line);
  if (out.length <= most) return out;
  let last = out.slice(most - 1).join(" ");
  while (last && c.measureText(`${last}…`).width > width) last = last.slice(0, -1);
  return [...out.slice(0, most - 1), `${last.trim()}…`];
}

// The biggest size, down to `least`, that keeps a title within its lines.
function fitted(c, text, { size, least, width, most }) {
  for (let s = size; s > least; s -= 6) {
    const got = lines(c, text, `400 ${s}px ${TITLE}`, width, 99);
    if (got.length <= most && got.every(l => c.measureText(l).width <= width)) return { size: s, lines: got };
  }
  return { size: least, lines: lines(c, text, `400 ${least}px ${TITLE}`, width, most) };
}

function title(c, text, y, opts) {
  const { size, lines: got } = fitted(c, text, { size: 190, least: 84, width: W - 2 * EDGE, most: 2, ...opts });
  got.forEach((l, i) => write(c, l, EDGE, y + size * 0.74 + i * size * 0.9, { font: `400 ${size}px ${TITLE}` }));
  return y + size * 0.74 + (got.length - 1) * size * 0.9;
}

function poster(c, img, name, x, y, w) {
  const h = w * 1.5;
  c.save();
  c.beginPath();
  c.roundRect(x, y, w, h, 14);
  c.clip();
  c.fillStyle = LIFT;
  c.fillRect(x, y, w, h);
  if (img) {
    const scale = Math.max(w / img.width, h / img.height);
    c.drawImage(img, x + (w - img.width * scale) / 2, y + (h - img.height * scale) / 2, img.width * scale, img.height * scale);
  } else {
    lines(c, name, `400 ${w / 6}px ${TITLE}`, w * 0.84, 5).forEach((l, i) => write(c, l, x + w * 0.08, y + w * 0.3 + i * w * 0.17, { font: `400 ${w / 6}px ${TITLE}` }));
  }
  c.restore();
  return y + h;
}

function start(canvas) {
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  c.fillStyle = "#000";
  c.fillRect(0, 0, W, H);
  return c;
}

function foot(c, credit) {
  c.font = `400 58px ${TITLE}`;
  const wide = c.measureText("Cinemetrics").width;
  c.fillStyle = RED;
  c.fillRect(EDGE, H - 118, wide + 32, 66);
  write(c, "Cinemetrics", EDGE + 16, H - 65, { font: `400 58px ${TITLE}` });
  write(c, credit, W - EDGE, H - 72, { font: `500 30px ${BODY}`, colour: MUTE, align: "right" });
}

const DRAW = {
  // Three films or fewer each get a row to themselves. Up to six share a grid.
  async week(c, { films, label, dayOf }) {
    const shown = films.slice(0, 6);
    const art = await Promise.all(shown.map(f => picture(f.poster_path)));
    const top = title(c, "Out this week", EDGE) + 62;
    write(c, label, EDGE, top, { font: `600 44px ${BODY}`, colour: GOLD });
    const room = H - 160 - (top + 48);
    if (shown.length <= 3) {
      const each = room / shown.length;
      const w = Math.min((each - 36) / 1.5, 440);
      const x = EDGE + w + 48;
      shown.forEach((f, i) => {
        const y = top + 48 + i * each;
        poster(c, art[i], f.title, EDGE, y, w);
        const name = fitted(c, f.title, { size: 112, least: 60, width: W - EDGE - x, most: 3 });
        const tall = name.lines.length * name.size * 0.92;
        const from = y + (w * 1.5 - tall - 60) / 2;
        name.lines.forEach((l, n) => write(c, l, x, from + name.size * 0.74 + n * name.size * 0.92, { font: `400 ${name.size}px ${TITLE}` }));
        write(c, dayOf(f), x, from + tall + 40, { font: `500 38px ${BODY}`, colour: MUTE });
      });
      return foot(c, "Data: TMDB");
    }
    const gap = 36;
    const w = Math.min((W - 2 * EDGE - gap * 2) / 3, (room / 2 - 118) / 1.5);
    shown.forEach((f, i) => {
      const x = EDGE + (i % 3) * ((W - 2 * EDGE - w) / 2);
      const y = top + 48 + Math.floor(i / 3) * (w * 1.5 + 118);
      const under = poster(c, art[i], f.title, x, y, w);
      const [name] = lines(c, f.title, `600 32px ${BODY}`, w, 1);
      write(c, name, x, under + 44, { font: `600 32px ${BODY}` });
      write(c, dayOf(f), x, under + 82, { font: `500 28px ${BODY}`, colour: MUTE });
    });
    foot(c, "Data: TMDB");
  },

  async countdown(c, { film, day }) {
    const art = await picture(film.poster_path);
    const big = film.days <= 0 ? "Out" : String(film.days);
    const size = big.length > 3 ? 400 : 520;
    write(c, big, EDGE - 10, EDGE + size * 0.72, { font: `400 ${size}px ${TITLE}`, colour: GOLD });
    const below = EDGE + size * 0.72 + 84;
    write(c, film.days <= 0 ? "today" : film.days === 1 ? "day to go" : "days to go", EDGE, below, { font: `600 60px ${BODY}` });
    const w = 440;
    const y = H - 170 - w * 1.5;
    poster(c, art, film.title, W - EDGE - w, y, w);
    const width = W - 2 * EDGE - w - 48;
    const name = fitted(c, film.title, { size: 120, least: 64, width, most: 5 });
    const tall = name.lines.length * name.size * 0.92;
    const from = H - 170 - tall - 76;
    name.lines.forEach((l, i) => write(c, l, EDGE, from + name.size * 0.74 + i * name.size * 0.92, { font: `400 ${name.size}px ${TITLE}` }));
    write(c, day, EDGE, H - 178, { font: `500 36px ${BODY}`, colour: MUTE });
    foot(c, "Data: TMDB");
  },

  async service(c, { tops }) {
    const shown = tops.slice(0, 7);
    const art = await Promise.all(shown.map(t => picture(t.poster_path)));
    const top = title(c, "Most-watched shows", EDGE, { size: 150, most: 1 }) + 62;
    write(c, "The biggest one you can stream on each service", EDGE, top, { font: `500 38px ${BODY}`, colour: MUTE });
    const each = Math.min((H - 170 - (top + 44)) / shown.length, 190);
    shown.forEach((t, i) => {
      const y = top + 44 + i * each;
      const w = (each - 20) / 1.5;
      poster(c, art[i], t.name, EDGE, y, w);
      const x = EDGE + w + 36;
      const mid = y + (each - 20) / 2;
      write(c, t.service, x, mid - 16, { font: `600 32px ${BODY}`, colour: GOLD });
      const name = fitted(c, t.name, { size: 68, least: 44, width: W - EDGE - x, most: 1 });
      write(c, name.lines[0], x, mid + 46, { font: `400 ${name.size}px ${TITLE}` });
    });
    foot(c, "Viewing: Nielsen");
  },

  async versus(c, { pair }) {
    const art = await Promise.all(pair.map(f => picture(f.poster_path)));
    const top = title(c, "You can only keep one", EDGE, { size: 170 }) + 60;
    const gap = 48;
    const w = Math.min((W - 2 * EDGE - gap) / 2, (H - 190 - top - 130) / 1.5);
    pair.forEach((f, i) => {
      const x = i ? W - EDGE - w : EDGE;
      const under = poster(c, art[i], f.title, x, top, w);
      const name = fitted(c, f.title, { size: 64, least: 40, width: w, most: f.title.length > 26 ? 3 : 2 });
      name.lines.forEach((l, n) => write(c, l, x, under + 24 + name.size * 0.74 + n * name.size * 0.92, { font: `400 ${name.size}px ${TITLE}` }));
    });
    foot(c, "Data: TMDB");
  }
};

export async function drawPost(canvas, kind, facts) {
  await fonts();
  // Drawn aside first, so a slow picture never leaves half a post on the page.
  const aside = document.createElement("canvas");
  await DRAW[kind](start(aside), facts);
  start(canvas).drawImage(aside, 0, 0);
}
