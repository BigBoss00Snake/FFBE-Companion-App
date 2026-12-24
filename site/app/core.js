// core.js: the game-agnostic engine. Nothing in this file knows about FFBE.
// Everything game-specific comes from games/<id>/game.json and games/<id>/data/.

import { fill } from './template.js';
import { tr, trKids, ATTRS, done, LANG, MESES } from './i18n.js';
import { descBucket } from './i18n-key.js';

export const G = { id: null, base: '', cfg: null };

/* ---------- data loading ---------- */
// One shared promise per file (memoised). no-cache: the browser revalidates, so an
// unchanged file costs a quick 304. A failed fetch resolves to null and the page
// shows an empty state instead of crashing. Only a file that isn't there (404) stays null: a download that failed is
// forgotten and asked for again next time (until 2026-12-22 one lost connection made a page "not here" until a reload).
const files = {};
let lost = 0; // downloads that failed
export function load(path) {
  return (files[path] ??= fetch(G.base + path, { cache: 'no-cache' })
    .then(r => { if (r.ok) return r.json(); if (r.status === 404) return null; throw new Error(`${r.status} ${path}`); })
    .then(d => fill(path, d)) // every field its page reads is there, also in a new record that lacks some (template.js)
    .catch(() => { lost++; delete files[path]; return null; }));
}
// something made once from loaded files and kept (an index, a table): made again when a download it needed had failed
export function once(make) {
  let kept = null;
  return () => {
    if (kept) return kept;
    const was = lost, p = Promise.resolve().then(make);
    const drop = () => { if (kept === p) kept = null; };
    kept = p; p.then(() => { if (lost !== was) drop(); }, drop);
    return p;
  };
}

export async function bootGame() {
  const idx = await fetch('games/index.json', { cache: 'no-cache' }).then(r => r.json());
  const want = new URLSearchParams(location.search).get('game');
  const id = idx.games.some(g => g.id === want) ? want : idx.default;
  G.id = id;
  G.base = `games/${id}/`;
  G.cfg = await load('game.json');
  return G;
}

// a unit's file: units only Exvius Offline has (id eo-<id>, tools/eo-units.mjs) keep theirs apart, in the same layout
export const unitFile = id => (String(id).startsWith('eo-') ? `data/offline/units/${String(id).slice(3)}.json` : `data/units/${id}.json`);
export const asset = p => (p ? G.base + p : '');

// this build's version and build number (site/version.json, written by tools/release.mjs)
let verP;
export const appVersion = () => (verP ??= fetch('version.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null).then(v => { if (!v) verP = null; return v; }));
export const versionLabel = v => (v ? `v${v.version}` : ''); // the build number stays inside the app (Android needs it), not on screen
// what changed in each version, newest first: [{ version, date, changes: [...] }] (site/changelog.json; the release
// workflow copies the same bullets into the GitHub release notes, which the Android update prompt shows)
let logP;
export const changelog = () => (logP ??= fetch('changelog.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null).then(l => { if (!l) logP = null; return l || []; }));

// Index files store each record as a positional array ("fields" names the slots).
// That keeps the always-loaded files small once a game has thousands of entries.
export function rows(index) {
  if (!index) return [];
  const f = index.fields;
  return Object.entries(index.rows).map(([id, a]) => {
    const o = { id };
    f.forEach((k, i) => (o[k] = a[i]));
    return o;
  });
}

/* ---------- device-local storage (never throws) ---------- */
export const store = {
  get(k, d) {
    try { const v = localStorage.getItem(`${G.id}:${k}`); return v == null ? d : JSON.parse(v); }
    catch { return d; }
  },
  // false when it could not be kept. A full storage is said once (it was silent until 2026-12-22: a copied box could be lost
  // while the page said it was there); a browser that keeps nothing at all (private mode) stays quiet
  set(k, v) {
    try { localStorage.setItem(`${G.id}:${k}`, JSON.stringify(v)); return true; }
    catch (e) {
      if (/quota/i.test(e?.name || '') && !fullSaid) { fullSaid = true; ask({ title: 'Not saved: this browser\'s storage is full', text: 'Your last change could not be kept. Export your box to a file first, then remove saved teams or box copies you no longer need.' }); }
      return false;
    }
  },
};
let fullSaid = false;

/* ---------- DOM builder ---------- */
// h('a.btn.blue', {href:'#/x'}, 'text', child). Text always goes in as text nodes,
// never innerHTML, so wiki or user text can't inject markup.
export function h(sel, attrs, ...kids) {
  const m = sel.match(/^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i);
  const el = document.createElement((m && m[1]) || 'div');
  if (m && m[2]) for (const part of m[2].match(/[.#][\w-]+/g)) {
    if (part[0] === '.') el.classList.add(part.slice(1)); else el.id = part.slice(1);
  }
  if (attrs == null || typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs)) {
    kids.unshift(attrs);
  } else {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if ((k === 'href' || k === 'src') && /^[\s\0-\x1f]*(?:javascript|vbscript|data:text)/i.test(v)) continue; // an address that would run code is never written
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className += ' ' + v;
      else if (k === 'style' && typeof v === 'object') for (const [p, pv] of Object.entries(v)) el.style.setProperty(p, pv);
      else el.setAttribute(k, v === true ? '' : ATTRS.has(k) ? tr(v) : v);
    }
  }
  append(el, kids);
  return el;
}
// text is translated here, a sentence with its inner elements as one (i18n.js)
function append(el, kids) {
  const list = kids.flat(Infinity).filter(k => k != null && k !== false);
  for (const k of trKids(list)) el.append(k instanceof Node ? k : textNode(String(k)));
}
const textNode = s => { const n = document.createTextNode(s); done.add(n); return n; };

// run fn once typing pauses (search boxes): one timer per box
export function onInput(el, fn, ms = 120) {
  let t;
  el.addEventListener('input', () => { clearTimeout(t); t = setTimeout(fn, ms); });
}
// replaceChildren prints null, false and nested lists as text: put() flattens and drops empties
export const put = (el, ...kids) => el.replaceChildren(...trKids(kids.flat(Infinity).filter(k => k != null && k !== false && k !== '')).map(k => (k instanceof Node ? k : textNode(String(k)))));

export function img(src, alt = '', o = {}) {
  return h('img', { src: asset(src), alt, loading: o.eager ? 'eager' : 'lazy', decoding: 'async',
    width: o.w, height: o.h, class: o.cls, fetchpriority: o.priority });
}

/* ---------- banner art: every event, shop and summon banner goes through here ----------
   The game's banner files have an empty, see-through edge that differs from file to file, so a banner never lined up with
   the boxes around it (owner, 2026-12-12). data/art-box.json (tools/<game>-art-box.py) says where the picture sits in each
   file, and the image is zoomed to exactly that part: in lists inside an 8:3 frame, elsewhere (--ar) at its own shape.
   Without the table, or for a file it doesn't know, the image shows as it is. */
let boxT;
export const artBoxes = once(() => load('data/art-box.json').then(t => (boxT = t)));
const FRAME = 8 / 3;
// the transform and clip that make the box [l, t, r, b] of a w x h picture fill a frame of the given shape (width 1)
function zoomTo([w, hh, l, t, r, b], shape) {
  const H = 1 / shape, k = Math.min(1 / w, H / hh), x0 = (1 - w * k) / 2, y0 = (H - hh * k) / 2; // object-fit: contain
  const s = Math.min(1 / ((r - l) * k), H / ((b - t) * k)), hw = .5 / s, hv = H / 2 / s;
  const cx = Math.min(1 - hw, Math.max(hw, x0 + (l + r) / 2 * k)), cy = Math.min(H - hv, Math.max(hv, y0 + (t + b) / 2 * k));
  const p = v => +(v * 100).toFixed(3) + '%';
  return [`translate(${p(-s * (cx - .5))}, ${p(-s * (cy - H / 2) / H)}) scale(${+s.toFixed(5)})`,
    `inset(${p((cy - hv) / H)} ${p(1 - cx - hw)} ${p(1 - (cy + hv) / H)} ${p(cx - hw)} round 3px)`];
}
export function banner(src, alt = '', o = {}) {
  const el = img(src, alt, { w: 640, h: 240, cls: 'ban', ...o });
  const fit = () => {
    const m = /^assets\/(.+)\/([^/]+?)(?:\.webp)?$/.exec(src || ''), box = m && boxT?.boxes[boxT.files[m[1]]?.[m[2]]];
    if (!box) return;
    const own = (box[4] - box[2]) / (box[5] - box[3]), [t, c] = zoomTo(box, FRAME), [to, co] = zoomTo(box, own);
    for (const [k, v] of [['--t', t], ['--c', c], ['--to', to], ['--co', co], ['--ar', own.toFixed(4)]]) el.style.setProperty(k, v);
    el.classList.add('fit');
  };
  if (boxT) fit(); else artBoxes().then(fit);
  return el;
}

// a description the game itself has in the reader's language (data/lang/<l>/desc, by item key); English until it is there
export function gameDesc(sel, key, en) {
  const el = h(sel, { 'data-notr': '' }); el.textContent = en;
  key = String(key || '').replace(/^eo-/, '');
  if (LANG !== 'en' && key) load(`data/lang/${LANG}/desc/${String(descBucket(key)).padStart(2, '0')}.json`).then(o => { if (o?.[key]) el.textContent = o[key]; });
  return el;
}

// Numbers inside prose are bolded in the accent colour, as the reference site does.
export function rich(text) {
  const frag = document.createDocumentFragment();
  tr(String(text)).split(/(\d[\d,.]*(?:%|x|k|M)?)/g).forEach((part, i) => {
    frag.append(i % 2 ? h('b.num', part) : textNode(part));
  });
  return frag;
}

/* ---------- formatting: identical on every device, whatever its language ---------- */
// one shared collator: localeCompare builds a new one on every call. Built on the first sort, not at start-up: the first
// Intl object a page makes loads the locale data (~30 ms on a phone), and pages that never sort skip it (2026-12-11)
let coll;
export const cmp = (a, b) => (coll ??= new Intl.Collator().compare)(a, b); // = a.localeCompare(b), many times faster in sorts
// Numbers as Intl.NumberFormat('en-US') writes them, without building one: that costs ~50 ms at app start on a phone
// (2026-12-11). Same output on 8 million test values: the shortest decimal for n, rounded half away from zero to 3
// decimals, trailing zeros dropped, commas every 3 digits; NaN, ∞ and -0 as Intl writes them.
function enNum(n) {
  if (!Number.isFinite(n)) return Number.isNaN(n) ? 'NaN' : n > 0 ? '∞' : '-∞';
  const [m, e] = Math.abs(n).toExponential().split('e'), dg = m.replace('.', ''), p = +e + 1;
  let i = p <= 0 ? '0' : dg.slice(0, p).padEnd(p, '0'), f = p <= 0 ? '0'.repeat(-p) + dg : dg.slice(p);
  if (f.length > 3) {
    const up = f[3] >= '5'; f = f.slice(0, 3);
    if (up) { const s = String(BigInt(i + f) + 1n).padStart(4, '0'); i = s.slice(0, -3); f = s.slice(-3); }
  }
  f = f.replace(/0+$/, '');
  return (n < 0 || Object.is(n, -0) ? '-' : '') + i.replace(/\B(?=(\d{3})+$)/g, ',') + (f && '.' + f);
}
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// the reader's own calendar day of a moment, "2026-12-22" (toISOString gives London's: an evening in America read as tomorrow)
export const localDay = t => { const d = new Date(t); return Number.isNaN(+d) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const fmt = {
  date(iso, short) {
    if (!iso) return '';
    const [y, m, d] = String(iso).split('-').map(Number);
    const mon = MONTHS[m - 1];
    if (!mon || !d) return String(iso);
    if (LANG === 'ja') return `${y}年${m}月${d}日`;
    if (LANG === 'id') { const bl = BULAN[m - 1]; return `${d} ${short ? bl.slice(0, 3) : bl} ${y}`; }
    if (LANG === 'es') return short ? `${d} ${MESES[m - 1].slice(0, 3)} ${y}` : `${d} de ${MESES[m - 1]} de ${y}`;
    return `${d} ${short ? mon.slice(0, 3) : mon} ${y}`;
  },
  num: n => (n == null ? '' : LANG === 'id' || LANG === 'es' ? enNum(Number(n)).replace(/[,.]/g, c => (c === ',' ? '.' : ',')) : enNum(Number(n))), // 11.699,5 in Indonesian and Spanish
  pct(p, digits) {
    const v = p * 100;
    const d = digits ?? (v >= 10 ? 1 : v >= 1 ? 1 : 2);
    return `${v.toFixed(d).replace(/\.0+$/, '')}%`;
  },
  compact(n) {
    if (LANG === 'ja' && n >= 1e4) return n >= 1e8 ? `${+(n / 1e8).toFixed(1)}億` : `${+(n / 1e4).toFixed(1)}万`;
    if (LANG === 'id' && n >= 1e3) { const [d, u] = n >= 1e9 ? [1e9, 'M'] : n >= 1e6 ? [1e6, 'jt'] : [1e3, 'rb']; return `${String(+(n / d).toFixed(1)).replace('.', ',')} ${u}`; } // miliar, juta, ribu
    if (LANG === 'es' && n >= 1e3) return n >= 1e6 ? `${fmt.num(+(n / 1e6).toFixed(n >= 1e9 ? 0 : 1))} M` : `${String(+(n / 1e3).toFixed(1)).replace('.', ',')} mil`; // millones: Spanish has no short word for 10^9
    if (n >= 1e12) return `${+(n / 1e12).toFixed(2)}T`;
    if (n >= 1e9) return `${+(n / 1e9).toFixed(1)}B`; // boss HP runs to billions: 3.6B, not 3600M
    if (n >= 1e6) return `${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(n % 1e3 ? 1 : 0)}k`;
    return String(n);
  },
};

// the six unit stats, in display order (one shared list; was repeated in four views. A game with other stats would
// move this into game.json)
export const STATS = ['HP', 'MP', 'ATK', 'DEF', 'MAG', 'SPR'];

/* ---------- gacha maths ---------- */
export const odds = {
  // chance of at least one hit in n independent pulls at p per pull
  atLeastOne: (p, n) => 1 - Math.pow(1 - p, n),
  // pulls needed to reach chance q
  pullsFor: (p, q) => Math.ceil(Math.log(1 - q) / Math.log(1 - p)),
};

// Per-unit rates for a banner from the game's rate model: each featured unit of a
// rarity adds `perFeatured`; the off-banner share is what is left of that rarity's total.
export function bannerRates(banner, model) {
  return model.tiers.map(t => {
    const featured = banner.featured.filter(f => f.rarity === t.rarity);
    const per = t.perFeatured / 100;
    const total = t.total / 100;
    return { rarity: t.rarity, featured, per, offBanner: Math.max(0, total - per * featured.length), total };
  });
}

/* ---------- search: typo-tolerant ---------- */
// the search itself lives in search-index.js (no DOM, so tools/check-search.mjs runs it in Node); core.js passes it on (2026-12-17)
export { search, osa } from './search-index.js';

/* ---------- small UI services ---------- */
export function toast(msg) {
  const t = h('div.toast', { role: 'status' }, msg);
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, 2600);
}

// choose({ title, text, items, buttons }) -> Promise<value>: the app's own pop-up, a menu window with a title, a line of
// text, an optional bullet list and its buttons ([value, label, gold?], drawn left to right). The same box on the website
// and in the Android app. A tap outside it does nothing (only a button closes it); Escape or the phone's back button
// gives 'no'. Pop-ups queue: a second one waits until the first is answered.
// Every pop-up opens at its top. showModal() focuses the first (or autofocus) button, and when that button sits below
// the fold of a long pop-up (the update notes, the save import) the browser scrolls down to it. So focus goes to the
// pop-up itself and anything scrolled is put back to the top; a field focused on purpose straight after opening (a
// search box) keeps its focus. Patched once here so every pop-up in the app gets it.
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal.__top) {
  const show = HTMLDialogElement.prototype.showModal;
  const top = d => { for (const el of [d, ...d.querySelectorAll('*')]) if (el.scrollTop) el.scrollTop = 0; };
  HTMLDialogElement.prototype.showModal = function () {
    show.call(this);
    if (!this.hasAttribute('tabindex')) this.setAttribute('tabindex', '-1');
    this.focus({ preventScroll: true });
    top(this);
    requestAnimationFrame(() => top(this));
  };
  HTMLDialogElement.prototype.showModal.__top = true;
}
let queue = Promise.resolve();
export function choose({ title, text = '', items = [], buttons = [['yes', 'OK', true]] }) {
  const run = () => new Promise(done => {
    const dlg = h('dialog.dlg', { 'aria-labelledby': 'dlg-t' },
      h('form.dlg-in', { method: 'dialog' },
        h('h2.dlg-t#dlg-t', title),
        text ? h('p.dlg-x', text) : null,
        items.length ? h('ul.dlg-list', items.map(i => h('li', i))) : null,
        h('div.dlg-b' + (buttons.length > 2 ? '.many' : ''), buttons.map(([value, label, gold]) => h('button.btn.sm' + (gold ? '.gold' : ''), { value }, label)))));
    dlg.addEventListener('close', () => { done(dlg.returnValue || 'no'); dlg.remove(); });
    document.body.append(dlg);
    dlg.showModal();
  });
  const p = queue.then(run);
  queue = p.catch(() => {});
  return p;
}
// ask({ title, text, items, yes, no }) -> Promise<boolean>: choose() with one or two buttons (no `no`: a notice).
export const ask = ({ title, text = '', items = [], yes = 'OK', no = '' }) =>
  choose({ title, text, items, buttons: [no ? ['no', no] : null, ['yes', yes, true]].filter(Boolean) }).then(v => v === 'yes');

// The phone's back button (MainActivity asks window.appBack() first): close the top pop-up, then the More sheet or the
// Account menu; only when nothing is open does Back go to the previous page.
window.appBack = () => {
  const dlg = [...document.querySelectorAll('dialog[open]')].pop(); // any of the app's pop-ups, sheets and pickers
  if (dlg) { dlg.close('no'); return true; }
  for (const sel of ['#more-sheet:not([hidden])', '.acct-menu:not([hidden])']) {
    const el = document.querySelector(sel);
    if (el) { el.hidden = true; document.querySelectorAll('[aria-controls="more-sheet"], .acct-btn').forEach(b => b.setAttribute('aria-expanded', 'false')); return true; }
  }
  return false;
};

// while something is unfolded: close() on a click or tap outside all of `parts`, and on Escape. The click itself still does what
// it was meant for. Returns the function that stops listening (call it when it is closed another way)
export function closeFromOutside(parts, close) {
  const out = e => { if (!parts[0].isConnected || !parts.some(p => p.contains(e.target))) close(); };
  const esc = e => { if (e.key === 'Escape') close(true); };
  document.addEventListener('click', out, true); document.addEventListener('keydown', esc, true);
  return () => { document.removeEventListener('click', out, true); document.removeEventListener('keydown', esc, true); };
}

/* A panel whose picture follows a choice (a unit's form, a copy, an esper's star rank). Put in place before it had loaded, the
   picture was tiny or missing for a few frames and the whole page hopped up and down with it (owner, 2026-12-13: My Box "has
   the same jitter"). So the new picture gets ready unseen in its own place: loaded, sized, its feet on the stand. Then it and
   everything that goes with it change in one frame.
   set(key, build, show): build() makes the picture, show() draws the rest. With the same key the picture is left alone.
   The place keeps the tallest picture's height, and the page scrolls along with what grows above the pressed button, so that
   stays under the finger. */
let pressed = { path: [], at: -1e4 };
addEventListener('click', e => { pressed = { path: e.composedPath().filter(x => x instanceof Element && x !== document.body && x !== document.documentElement), at: performance.now() }; }, true);
export function holdPressed(change) {
  if (performance.now() - pressed.at > 2000) { change(); return; }
  const was = pressed.path.map(e => [e, e.isConnected ? e.getBoundingClientRect().top : null]), root = document.documentElement;
  root.style.overflowAnchor = 'none'; // the browser's own scroll anchoring would add to this
  change();
  // the button itself is often drawn anew: then the one with its words in the same place, or else the box around it
  const held = was.find(([e, y]) => y != null && e.isConnected), btn = was.find(([e, y]) => y != null && e.tagName === 'BUTTON');
  const twin = held && btn && !btn[0].isConnected ? [...held[0].querySelectorAll('button')].filter(b => b.textContent === btn[0].textContent && b.className === btn[0].className) : [];
  const by = twin.length === 1 ? Math.round(twin[0].getBoundingClientRect().top - btn[1]) : held ? Math.round(held[0].getBoundingClientRect().top - held[1]) : 0;
  if (by) scrollBy({ top: by, behavior: 'instant' });
  setTimeout(() => { root.style.overflowAnchor = ''; }, 60);
}
export function swapStage(stage) {
  let now = null, key, n = 0, tall = 0, width = 0;
  const keep = () => {
    const w = stage.clientWidth;
    if (!w) return;
    if (w !== width) { width = w; tall = 0; stage.style.minHeight = ''; } // a turned phone, a resized window
    tall = Math.max(tall, Math.ceil(stage.getBoundingClientRect().height));
  };
  new ResizeObserver(() => { if (stage.clientWidth !== width) keep(); }).observe(stage);
  const wait = ms => new Promise(r => setTimeout(r, ms)), frame = () => new Promise(r => requestAnimationFrame(r));
  return async function set(k, build, show, patience = 900) {
    const me = ++n;
    stage.querySelector(':scope > .pic-next')?.remove();
    if (now && k === key) { holdPressed(show); return; }
    const next = build();
    if (!now) { stage.append(next); now = next; key = k; show(); return; } // the page is opening: nothing to swap yet
    next.classList.add('pic-next');
    stage.append(next);
    const pics = next.tagName === 'IMG' ? [next] : [...next.querySelectorAll('img')];
    await Promise.race([Promise.all(pics.map(im => im.decode().catch(() => {}))), wait(patience)]); // a slow connection: shown as it is
    await Promise.race([frame().then(frame).then(frame), wait(120)]); // sized and seated (no frames come while the tab is hidden)
    if (me !== n || !stage.isConnected) return; // another choice since, or the page was left
    keep();
    holdPressed(() => {
      now.remove(); next.classList.remove('pic-next'); now = next; key = k;
      show();
      stage.style.minHeight = `${tall}px`;
      keep();
      stage.style.minHeight = `${tall}px`;
    });
  };
}
// the chosen chip lights up at the press, also when what it shows needs a moment
export const lightUp = box => box.addEventListener('click', e => {
  const b = e.target.closest('button.chip[aria-pressed]:not(.morechip)'), group = b?.closest('[role="group"]');
  if (group && box.contains(group)) group.querySelectorAll('button.chip[aria-pressed]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
}, true);

// a <dialog> that also closes on a click or tap beside it. Only when the press began there too: selecting text in a search box and
// letting go outside must not close it
export function closeBeside(dlg) {
  let began = false;
  const beside = e => { const r = dlg.getBoundingClientRect(); return e.target === dlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  dlg.addEventListener('mousedown', e => { began = beside(e); }); // (taps send it too; Firefox on touch screens sends no pointerdown for a mouse)
  dlg.addEventListener('click', e => { if (began && beside(e)) dlg.close(); began = false; });
}

// Long lists draw in batches: the next batch when the sentinel under the list comes within 1200px of the screen.
// next() draws one and says whether it did. After each batch the sentinel is looked at again (observe() reports its
// state at once), so a screen tall enough to show a whole batch keeps filling instead of stopping at the first one.
// Returns recheck(), for a list that redraws itself (a filter or another order). It fills the screen at once: batch by batch,
// over several frames, the page shrank to half its height and grew back (2026-12-13).
// the lists on show, so a page returned to can be filled down to where the reader was before it is drawn (fillTo)
const grown = [];
export function fillTo(y) {
  for (const [s, next] of grown) if (s.isConnected) while (document.documentElement.scrollHeight < y + innerHeight + 600 && next());
}
export function endless(sentinel, next) {
  grown.push([sentinel, next]); if (grown.length > 20) grown.shift();
  const recheck = () => {
    if (sentinel.isConnected) while (sentinel.getBoundingClientRect().top < innerHeight + 1200 && next());
    io.unobserve(sentinel); io.observe(sentinel);
  };
  // one callback can carry several reports for the sentinel (attached, then redrawn): the last one is its state now
  const io = new IntersectionObserver(es => { if (es.at(-1).isIntersecting && next()) recheck(); }, { rootMargin: '1200px' });
  io.observe(sentinel);
  return recheck;
}

// Sideways rows fade the edge that has more content beyond it. One shared observer for every row; it runs after
// layout, so reading the scroll sizes there costs no extra layout pass.
const fade = el => {
  el.classList.toggle('less', el.scrollLeft > 2);
  el.classList.toggle('more', el.scrollLeft < el.scrollWidth - el.clientWidth - 2);
};
let fades;
export function edgeFade(el) {
  el.addEventListener('scroll', () => fade(el), { passive: true });
  (fades ??= new ResizeObserver(es => es.forEach(e => fade(e.target)))).observe(el);
  return el;
}
