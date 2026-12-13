// look.js: the backgrounds a reader chooses (owner, 2026-12-12): the page, the header, the menu (side bar, or the bottom bar on
// phones), the party (Team Builder and the Account's parties) and the panel a unit stands in on its page. One choice per place, kept on this device for both sides.
//   - the pictures, their labels and where each looks best are game.json -> look (pictures made by tools/ffbe-backgrounds.py)
//   - a choice becomes CSS variables on <html> (--lk-<place>, -y, -x, -shade); theme.css and app.css paint with them
//   - lookPicker(place): a button that unfolds the pictures, for a panel; lookPanel(): Account -> Customization, every place
import { G, h, img, store, asset, put, load, unitFile, closeFromOutside } from './core.js';
import { section, why } from './views.js';
import { standStage } from './units.js';

const cfg = () => G.cfg.look || null;
const PLACES = [
  ['page', 'Page background', 'steel', 'Behind every page. It is darkened so the text on it stays easy to read.'],
  ['top', 'Header', 'cyan', 'The bar at the top of every page.'],
  ['nav', 'Side bar', 'violet', 'The menu: the side bar on computers, the bottom bar on phones.'],
  ['party', 'Party', 'nv', 'Behind your party in the Team Builder and behind your parties on the Account page.'],
  ['unit', 'Unit page', 'gold', 'Behind the unit at the top of its page, and on your own copies in My Box. Original is the plain blue panel.'],
];
const pictureOf = id => cfg()?.pictures.find(p => p.id === id) || null;
const saved = () => { const v = store.get('look', null); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
// the picture's id, or 'plain'
export const chosen = place => { const v = saved()[place]; return v === 'plain' || pictureOf(v) ? v : cfg()?.defaults[place]; };
const scene = place => place === 'party' || place === 'unit'; // units stand in front of it: a place to be, not a pattern
const plainName = place => (place === 'unit' ? 'Original' : 'Plain');
const labelOf = (id, place) => pictureOf(id)?.label || plainName(place);

export function applyLook() {
  if (!cfg()) return;
  const el = document.documentElement;
  for (const [place] of PLACES) {
    const p = pictureOf(chosen(place)), set = (k, v) => el.style.setProperty(`--lk-${place}${k}`, v);
    // a full address: a relative one would be read from the stylesheet that uses the variable
    set('', p ? `url("${new URL(asset(p.img), document.baseURI).href}")` : 'none');
    set('-x', `${p?.x ?? 50}%`);
    set('-y', `${(scene(place) ? p?.y : place === 'nav' ? p?.bar ?? p?.band : p?.band) ?? 50}%`);
    set('-shade', String((!scene(place) && p?.shade) || 0)); // bright pictures are darkened more behind text
    if (place === 'top') set('-edge', String(p?.edge || 0));
    el.dataset[`lk${place[0].toUpperCase()}${place.slice(1)}`] = p ? 'picture' : 'plain';
  }
}
function setLook(changes) {
  const now = { ...saved(), ...changes };
  for (const k of Object.keys(now)) if (now[k] === cfg().defaults[k]) delete now[k]; // only what differs from the default is kept
  store.set('look', now);
  applyLook();
  dispatchEvent(new CustomEvent('look'));
}
// runs fn on every change for as long as el is on the page
function follow(el, fn) {
  let seen = false;
  const on = () => { seen ||= el.isConnected; if (seen && !el.isConnected) removeEventListener('look', on); else fn(); };
  addEventListener('look', on);
  fn();
  return el;
}

// the pictures as small tiles, the chosen one marked. current(): the chosen id (null: none)
function tiles(label, order, current, pick, plain = 'Plain') {
  const all = cfg().pictures, list = [...all.filter(p => p.kind === order), ...all.filter(p => p.kind !== order)];
  const tile = (id, name, pic) => h('button.lk-tile', { type: 'button', 'data-id': id, onclick() { pick(id); } }, pic, h('span', name));
  const el = h('div.lk-tiles', { role: 'group', 'aria-label': label },
    list.map(p => tile(p.id, p.label, img(`assets/bg/t-${p.id}.webp`, '', { w: 192, h: 120 }))),
    tile('plain', plain, h('i', { 'aria-hidden': 'true' })));
  return follow(el, () => { const c = current(); for (const b of el.children) b.setAttribute('aria-pressed', String(b.dataset.id === c)); });
}
const tilesFor = (place, title) => tiles(title, scene(place) ? 'scene' : 'menu', () => chosen(place), id => setLook({ [place]: id }), plainName(place));

// a button with the picture now in use; it unfolds the choice under itself
export function lookPicker(place) {
  if (!cfg()) return null;
  const title = PLACES.find(p => p[0] === place)[1];
  const now = h('span.lk-now'), panel = h('div.lk-fold', { hidden: true });
  // open until a click or tap anywhere outside the pictures, Escape, or the button again (owner, 2026-12-13)
  let stop = null;
  const show = open => {
    panel.hidden = !open; btn.setAttribute('aria-expanded', String(open));
    stop?.(); stop = open ? closeFromOutside([btn, panel], esc => { show(false); if (esc) btn.focus(); }) : null;
  };
  const btn = h('button.lk-btn', { type: 'button', 'aria-expanded': 'false', onclick() {
    show(panel.hidden);
    if (!panel.hidden && !panel.firstChild) panel.append(tilesFor(place, `${title} background`),
      h('p.dim.small', 'For the page, the header and the side bar: ', h('a', { href: '#/account?tab=custom' }, 'Customization'), '.'));
  } }, now, h('span.lk-caret', { 'aria-hidden': 'true' }, '▾'));
  const el = h('div.lk-pick', btn, panel);
  return follow(el, () => {
    const id = chosen(place);
    put(now, pictureOf(id) ? img(`assets/bg/t-${id}.webp`, '', { w: 192, h: 120 }) : h('i', { 'aria-hidden': 'true' }), h('span.lk-name', h('span.lk-word', 'Background: '), h('b', labelOf(id, place))));
  });
}

// every place with its pictures; the page, the header and the side bar change around the reader, the party has an example
export function lookPanel() {
  const L = cfg();
  if (!L) return [];
  const places = PLACES.map(p => p[0]), same = () => { const c = places.map(chosen); return c.every(x => x === c[0]) ? c[0] : null; };
  const reset = h('button.btn.sm', { type: 'button', onclick() { setLook(L.defaults); } }, 'Back to the original look');
  follow(reset, () => { reset.disabled = !Object.keys(saved()).length; });
  const example = h('div.ps-row');
  Promise.all((L.example || []).map(id => load(unitFile(id)).catch(() => null))).then(us => put(example, us.filter(Boolean).map(u => {
    const f = u.forms?.at(-1) || null, label = f?.label || u.rarity;
    return h('span.ps-slot', standStage(u, f, label, {}), h('span.ps-name', u.name), h('span.ps-form', label));
  })));
  return [
    section('lk-all', 'One picture everywhere', 'gold',
      why('Pick a picture for everything at once, or choose each place on its own below. Your choice shows right away and stays on this device.'),
      tiles('One picture everywhere', 'menu', same, id => setLook(Object.fromEntries(places.map(p => [p, id])))),
      h('div.lk-reset', reset)),
    ...PLACES.map(([place, title, tone, text]) => section(`lk-${place}`, title, tone, why(text),
      place === 'party' ? h('div.ps-list.lk-example', { 'aria-hidden': 'true' }, example) : null,
      tilesFor(place, `${title} background`))),
  ];
}
