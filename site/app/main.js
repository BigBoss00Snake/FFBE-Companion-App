// main.js: boots the chosen game, builds the shell (header, nav) and routes hash URLs.
import { G, bootGame, h, img, asset } from './core.js';
import * as V from './views.js';
import * as I from './items.js';
import * as EV from './events.js';
import * as U from './units.js';
import * as O from './offline.js';
import * as VC from './visioncards.js';
import * as ES from './espers.js';
import * as BX from './box.js';
import * as EX from './expeditions.js';
import * as TM from './team.js';
import * as SV from './save.js';

const routes = {
  '': V.homeView, home: V.homeView,
  units: U.unitsView, unit: U.unitView,
  items: I.itemsView, item: I.itemView,
  banners: () => (O.isOffline() ? O.bannersView() : U.bannersView()),
  banner: id => (id.startsWith('eo-') ? O.bannerView(id.slice(3)) : U.bannerView(id)),
  events: () => (O.isOffline() ? O.eventsView() : EV.eventsView()), event: EV.eventView, shops: EV.shopsView, shop: EV.shopView, about: V.aboutView,
  visioncards: VC.vcsView, vc: VC.vcView, espers: ES.espersView, esper: ES.esperView, box: BX.boxView, team: TM.teamView, expeditions: EX.expeditionsView, account: SV.campaignView, campaign: SV.campaignView, // Campaign was renamed Account; old links still work
};
// which nav tab lights up for each route
const tabOf = { '': 'home', home: 'home', unit: 'units', units: 'units', item: 'items', items: 'items', event: 'events', events: 'events', shop: 'shops', shops: 'shops', banner: 'banners', banners: 'banners', about: 'about', search: 'home', vc: 'visioncards', visioncards: 'visioncards', esper: 'espers', espers: 'espers', box: 'box', team: 'team', expeditions: 'expeditions', campaign: 'account', account: 'account' };

const NS = 'http://www.w3.org/2000/svg';
function glyph(name) {
  const paths = {
    home: 'M12 2l7 8-7 12-7-12z M12 2v20 M5 10h14',
    about: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 10v7 M12 7v.5',
    events: 'M5 21V4 M5 4h12l-2.5 4L17 12H5',
    more: 'M5 12h.5 M12 12h.5 M19 12h.5',
    expeditions: 'M4 20l5-12 4 7 3-4 4 9z M15 5a2 2 0 1 0 0.1 0',
    up: 'M6 15l6-6 6 6',
    account: 'M12 12a4 4 0 1 0 0-8a4 4 0 1 0 0 8z M4 21c1-4 4-6 8-6s7 2 8 6',
  };
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('glyph');
  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', paths[name] || paths.about);
  s.append(p); return s;
}

let main, NAV = 0;

async function route() {
  const nav = ++NAV;
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  // the id is everything after the route name, so ids that contain "/" survive; ?query options go to the view
  const [name = '', ...rest] = path.split('/');
  const id = decodeURIComponent(rest.join('/'));
  const params = new URLSearchParams(qs || '');
  main.setAttribute('aria-busy', 'true');
  let node;
  try {
    if (name === 'search') node = await V.searchView(params.get('q') || '');
    else if (routes[name]) node = await routes[name](id, params);
    else node = V.notFound();
  } catch (e) {
    console.error(e);
    node = h('div.page', h('div.empty', h('h1.page-title', 'This page failed to load'), h('p.dim', String(e.message)),
      h('p', h('a.btn', { href: '#/' }, 'Back to home'))));
  }
  if (nav !== NAV) return; // the reader already moved on; don't draw over the new page
  // keep the header toggle in step with the saved choice
  document.documentElement.dataset.mode = O.isOffline() ? 'offline' : 'official';
  document.querySelectorAll('.mode-btn').forEach((b, i) => b.setAttribute('aria-pressed', String((i === 1) === O.isOffline())));
  const strip = await O.modeStrip();
  if (nav !== NAV) return;
  main.replaceChildren(...[strip, node].filter(Boolean));
  main.removeAttribute('aria-busy');
  window.scrollTo(0, 0);
  const tab = tabOf[name] || 'home';
  document.querySelectorAll('.nav a, .more-sheet a').forEach(a => (a.dataset.route === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const inMore = !!document.querySelector('.more-sheet a[aria-current]');
  document.querySelector('.nav-more')?.classList.toggle('cur', inMore);
  const h1 = node.querySelector('h1');
  document.title = `${h1 && name ? h1.textContent + ' · ' : ''}${G.cfg.short} Companion`;
}

function shell() {
  const c = G.cfg;
  const header = h('header.top',
    h('a.brand', { href: '#/', 'aria-label': `${c.short} Companion home` },
      c.logo ? img(c.logo.mark, c.name, { w: c.logo.markSize[0], h: c.logo.markSize[1], eager: true, cls: 'brand-logo' }) : img(c.logoIcon, '', { w: 56, h: 38, eager: true }),
      h('span.brand-t', c.logo ? null : h('span.brand-1', c.short), h('span.brand-2', 'Companion'))),
    V.searchBox('header'),
    O.modeToggle(),
    // the badge follows the side: Archive for the official game, Active (or Ended) for the Offline fan project
    c.status?.state === 'archived' ? h('a.badge-archive', { href: '#/about', title: c.status.headline, 'data-only': 'official' }, 'Archive') : null,
    c.offline?.status ? h('a.badge-archive.badge-live', { href: '#/about', title: c.offline.status.headline, 'data-only': 'offline', 'data-state': c.offline.status.state }, c.offline.status.state === 'active' ? 'Active' : 'Ended') : null);

  // phones show the tabs marked "phone" in game.json plus a More tab that opens the rest; wide screens show every tab
  const tab = n => h('a', { href: `#/${n.route === 'home' ? '' : n.route}`, 'data-route': n.route, 'data-only': n.only || null, class: n.phone ? 'ph' : 'xtra' },
    n.icon ? img(n.icon, '', { w: 28, h: 28 }) : glyph(n.route), h('span', n.short || n.label));
  const moreBtn = h('button.nav-more', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'more-sheet', onclick() { const o = sheet.hidden; sheet.hidden = !o; moreBtn.setAttribute('aria-expanded', String(o)); } }, glyph('more'), h('span', 'More'));
  const sheet = h('div.more-sheet#more-sheet', { hidden: true, onclick(e) { if (e.target.closest('a') || e.target === sheet) { sheet.hidden = true; moreBtn.setAttribute('aria-expanded', 'false'); } } },
    h('div.ms-in', c.nav.filter(n => !n.phone).map(n => h('a', { href: `#/${n.route}`, 'data-route': n.route, 'data-only': n.only || null }, n.icon ? img(n.icon, '', { w: 32, h: 32 }) : glyph(n.route), h('span', n.label)))));
  const nav = h('nav.nav', { 'aria-label': 'Main' }, c.nav.map(tab), moreBtn);

  main = h('main#main', { tabindex: '-1' });
  const top = h('button.totop', { type: 'button', 'aria-label': 'Back to top', onclick: () => window.scrollTo({ top: 0, behavior: 'smooth' }) }, glyph('up'));

  document.body.replaceChildren(
    h('a.skip', { href: '#main', onclick(e) { e.preventDefault(); main.focus(); } }, 'Skip to content'),
    header, nav, sheet, main, top);

  // sticky layers sit under the header: publish its real height as a CSS variable
  new ResizeObserver(([e]) => document.documentElement.style.setProperty('--hdr-h', `${Math.round(e.target.getBoundingClientRect().height)}px`)).observe(header);

  // back-to-top shows after 1500px and tucks away when scrolling stops
  let idle;
  addEventListener('scroll', () => {
    top.classList.toggle('on', scrollY > 1500);
    clearTimeout(idle); idle = setTimeout(() => top.classList.remove('on'), 2500);
  }, { passive: true });

  // Escape closes the phone More sheet
  addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) { sheet.hidden = true; moreBtn.setAttribute('aria-expanded', 'false'); moreBtn.focus(); } });
}

async function start() {
  await bootGame();
  SV.migrateSplit(); // saves imported before the Official / Offline split move to the Offline side
  // theme tokens + fonts are per game
  const link = h('link', { rel: 'stylesheet', href: asset(G.cfg.theme) });
  const ready = new Promise(r => { link.onload = link.onerror = r; });
  document.head.append(link);
  await Promise.race([ready, new Promise(r => setTimeout(r, 1500))]);
  document.documentElement.dataset.game = G.id;
  shell();
  addEventListener('hashchange', route);
  route();
  // installable app + offline reading (sw.js); not on file:// or where the browser has no service workers
  // (the Android app has every file inside it already, so it skips this)
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.AndroidBridge) navigator.serviceWorker.register('sw.js').catch(() => {});
}

start().catch(e => {
  document.body.textContent = `Could not start: ${e.message}. Serve this folder over http (see README), not file://.`;
});
