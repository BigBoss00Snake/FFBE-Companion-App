// views.js: page builders. They read labels, rarities, methods and rates from
// game.json, so the same views serve any gacha game dropped into games/<id>/.
import { G, load, rows, h, img, rich, fmt, odds, bannerRates, store, cmp, toast, edgeFade, search, appVersion, banner, closeBeside, once } from './core.js';
import { lookPicker } from './look.js';
import { itemIcon } from './items.js';
import * as O from './offline.js';
import { boxButton } from './box.js';
import { animatedSprite, unitIndex } from './units.js';
import { packEntries, unpackEntries } from './search-index.js';
import { tr, nm, both } from './i18n.js';
import { suggest, amount, shownFx, ONE } from './itemfx.js';

/* =========================================================
   Shared pieces
   ========================================================= */
const cfg = () => G.cfg;
const rarity = id => cfg().rarities.find(r => r.id === id) || { id, label: id, tone: 'steel' };
const element = id => cfg().elements.find(e => e.id === id) || { id, label: id };
const method = id => cfg().methods[id] || { label: id, tone: 'steel' };

function section(id, title, tone, ...kids) {
  return h('section.sec', { id, 'data-tone': tone, 'aria-labelledby': `${id}-h` },
    h('h2.sh', { id: `${id}-h` }, h('span.gem', { 'aria-hidden': 'true' }), h('span.sh-t', title)),
    ...kids);
}
const why = text => h('p.why', text);
const pill = (text, tone = 'steel', o = {}) => h('span.pill', { 'data-tone': tone, title: o.title }, o.icon ? img(o.icon, '', { cls: 'pill-ic', w: 16, h: 16 }) : null, text);
/* what kind of hit an ability or limit burst is (owner, 2026-12-17): physical red, magic blue, hybrid green, the colour of
   a spell (White / Black / Green / Blue Magic) in place of the plain "Magic" tag, and the elements it deals, with icons */
const HIT = { Physical: ['red', 'Deals physical damage (from ATK)'], Magic: ['blue', 'Deals magic damage (from MAG)'], Hybrid: ['green', 'Deals hybrid damage: half physical, half magic'], Evoke: ['gold', 'Deals evoke damage (from MAG and SPR)'] };
const SCHOOL = { White: 'white', Black: 'black', Green: 'green', Blue: 'blue' };
export const typePill = (sk, tone) => (sk.school ? pill(`${sk.school} Magic`, SCHOOL[sk.school] || 'violet', { title: `${sk.school} magic spell` }) : pill(sk.type, tone));
export const hitTags = sk => [
  sk.atk && HIT[sk.atk] ? pill(`${sk.atk} damage`, HIT[sk.atk][0], { title: HIT[sk.atk][1] }) : null,
  ...(sk.el || []).map(e => pill(e, 'steel', { icon: G.cfg?.elements?.find(x => x.label === e || x.id === String(e).toLowerCase())?.icon, title: `${e} element` })),
];
const mtag = m => h('span.mtag', { 'data-tone': method(m).tone }, h('span', method(m).label));
const inferred = note => h('span.inf', { title: note || 'Worked out from other facts, not stated directly by a source' }, 'Inferred');
const stamp = (text, date) => h('p.stamp', h('span.stamp-dot', { 'aria-hidden': 'true' }), text, date ? ` · read ${fmt.date(date)}` : '');

function rarityMark(id) {
  const r = rarity(id);
  return r.icon ? img(r.icon, r.label, { cls: 'rar-ic', h: 18 }) : h('span.rar', { 'data-tone': r.tone }, r.label);
}

function fold(list, n, label) {
  if (list.length <= n) return list;
  const rest = list.slice(n).map(x => { x.hidden = true; return x; });
  const more = `Show all ${list.length} ${label}`, less = `Show fewer ${label}`;
  // one button toggles: Show all ↔ Show fewer. Folding back keeps the button where it was on screen, so the
  // page doesn't jump to some other part of the list under the reader's finger.
  const btn = h('button.more-btn', { type: 'button', 'aria-expanded': 'false', onclick() {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    const before = btn.getBoundingClientRect().top;
    rest.forEach(x => (x.hidden = !open));
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? less : more;
    if (!open) scrollBy({ top: btn.getBoundingClientRect().top - before, behavior: 'instant' });
  } }, more);
  return [...list, btn];
}

// FFBE-style chain timing: one tick per hit on a frame axis. Works for any game with hit frames.
function hitTimeline(name, ch) {
  if (!ch) return null;
  const last = ch.start + ch.step * (ch.hits - 1);
  const span = Math.max(last, 210);
  const ticks = Array.from({ length: ch.hits }, (_, i) => {
    const f = ch.start + ch.step * i;
    return h('i', { style: { left: `${(f / span) * 100}%` } });
  });
  return h('div.hits', { role: 'img', 'aria-label': `${name}: ${ch.hits} hits from frame ${ch.start} to ${last}, every ${ch.step} frames` },
    h('div.hits-bar', ticks),
    h('div.hits-cap', h('span', nm(name)), h('span', `${ch.hits} hits · every ${ch.step}f · ${ch.start}–${last}f`)));
}

/* ---------- odds calculator: used on unit and banner pages ---------- */
/* o.plan says what pulls cost (offline.js costPlan: tickets, coins, step-ups, free and limited summons); without it, the
   original game's Lapis multis. A plan has: max (pulls it allows in all), jump (the big step of the buttons), uses (what
   one purchase is called, for the table's column; null when it equals a pull), head (the cost column; null when free),
   at(n) -> { n: purchases, cost (short, for the table), say (the sentence after the chance) }, stages (for a summon that
   ends before half a chance: what each purchase brings instead of "pulls needed"), note. */
function lapisPlan() {
  const { multi, pityNote } = cfg().summon, cur = cfg().currency.premium;
  return { max: Infinity, jump: multi.pulls, uses: multi.label + 's', head: cur.name, note: `${multi.note}${pityNote ? ' ' + pityNote : ''}`,
    at(n) { const m = Math.ceil(n / multi.pulls); return { n: fmt.num(m), cost: fmt.num(m * multi.cost), say: [`As ${multi.label}s that is ${m} × ${fmt.num(multi.cost)} = `, h('b.num', fmt.num(m * multi.cost)), ` ${cur.name}.`] }; } };
}
function oddsCalc(p, who, o = {}) {
  const s = cfg().summon, plan = o.plan || lapisPlan(), top = Math.min(400, plan.max);
  let n = Math.min(store.get('calc.pulls', s.multi.pulls), top);
  if (plan.once) n = top; // one purchase is all there is: its pulls come together
  const big = h('div.hero-num');
  const sub = h('p.calc-sub');
  const meterFill = h('div.meter-fill');
  const meter = h('div.meter', { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100 }, meterFill);
  const out = h('output.calc-n', { for: 'calc-range' });
  const range = h('input#calc-range', { type: 'range', min: 1, max: top, value: n, 'aria-label': 'Number of pulls' });
  const draw = () => {
    const c = odds.atLeastOne(p, n);
    big.textContent = fmt.pct(c);
    out.textContent = `${n} ${s.pullNoun}${n === 1 ? '' : 's'}`;
    meterFill.style.width = `${c * 100}%`;
    meter.setAttribute('aria-valuenow', (c * 100).toFixed(1));
    meter.title = `${fmt.pct(c)} chance of at least one ${who} in ${n} pulls`;
    sub.replaceChildren(
      'Chance of at least one ', h('b', who), ` in ${n} pull${n === 1 ? '' : 's'}. Expected copies: `, h('b.num', (n * p).toFixed(2)), '. ', ...plan.at(n).say);
  };
  const set = k => { n = Math.min(top, Math.max(1, k)); range.value = n; draw(); store.set('calc.pulls', n); };
  range.addEventListener('input', () => set(+range.value));
  const step = d => h('button.btn.sm', { type: 'button', onclick() { set(n + d); } }, d > 0 ? `+${d}` : `${d}`);

  const th = t => h('th', { scope: 'col' }, t);
  const line = (first, pulls, at, last) => h('tr', h('th', { scope: 'row' }, first), h('td', fmt.num(pulls)), plan.uses && !plan.stages ? h('td', at.n) : null, plan.head ? h('td', at.cost) : null, last ? h('td', last) : null);
  const table = plan.stages
    ? h('table.tbl.goals', h('caption.sr', `Chance of ${who} at ${fmt.pct(p)} per pull`),
      h('thead', h('tr', th(plan.stageHead), th('Pulls'), plan.head ? th(plan.head) : null, th('Chance'))),
      h('tbody', plan.stages.map(([label, k]) => line(label, k, plan.at(k), fmt.pct(odds.atLeastOne(p, k))))))
    : h('table.tbl.goals', h('caption.sr', `Pulls needed for ${who} at ${fmt.pct(p)} per pull`),
      h('thead', h('tr', th('To reach'), th('Pulls'), plan.uses ? th(plan.uses) : null, plan.head ? th(plan.head) : null)),
      h('tbody', [0.25, 0.5, 0.75, 0.9, 0.95, 0.99].map(q => {
        const pulls = p >= 1 ? 1 : odds.pullsFor(p, q);
        return pulls > plan.max ? h('tr', h('th', { scope: 'row' }, fmt.pct(q, 0)), h('td.dim', { colspan: 1 + !!plan.uses + !!plan.head }, 'over its limit')) : line(fmt.pct(q, 0), pulls, plan.at(pulls));
      })));
  draw();
  return h('div.calc',
    h('div.calc-main', h('div.calc-top',
      h('div.calc-fig', big, h('span.calc-lab', 'chance in')),
      h('div.calc-ctl', out, top > 1 && !plan.once ? [range, h('div.calc-steps', step(-plan.jump), step(-1), step(1), step(plan.jump))] : null)),
    meter, sub),
    h('details.goals-wrap', { open: true }, h('summary', plan.stages ? 'Your chance as you go' : 'Pulls needed for each chance'), table),
    h('p.fine', `Each pull is independent at ${fmt.pct(p)}. ${plan.note}`),
    plan.after ? h('p.fine', plan.after) : null);
}

/* ---------- small cards ---------- */
function unitTile(u) {
  return h('a.tile', { href: `#/unit/${u.id}`, style: { '--el': `var(--el-${(u.elements || [])[0] || 'none'})` } },
    h('span.tile-ic', img(u.icon, '', { w: 56, h: 38 })),
    h('span.tile-name', nm(u.name)),
    h('span.tile-meta', rarityMark(u.rarity), ' ', u.role));
}
function itemTile(it) {
  return h('a.tile', { href: `#/item/${it.id}` },
    h('span.tile-ic.sq', itemIcon(it, 56)),
    h('span.tile-name', nm(it.name)),
    h('span.tile-meta', it.category || it.type));
}

// an esper or a vision card among the recently viewed
const smallTile = (kind, r) => h('a.tile', { href: `#/${kind}/${r.id}` },
  h('span.tile-ic.sq', img(kind === 'vc' ? r.icon : r.thumb, '', kind === 'vc' ? { w: 42, h: 56 } : { w: 56, h: 56 })),
  h('span.tile-name', nm(r.name)), h('span.tile-meta', kind === 'vc' ? 'Vision Card' : 'Esper'));

// a heading inside the Abilities panel: a tinted band with a coloured edge, unlike the panel's own heading (owner,
// 2026-12-11: "Limit Burst and All abilities" looked like another Abilities heading). kind: lb (gold), leader (orange), all (blue)
const kitH = (kind, title, n) => h('h3.kit-h', { 'data-k': kind }, h('span', title), n ?? null);

function quick(label, value, extra) {
  return h('div.qa', h('span.qa-l', label), h('span.qa-v', value), extra ? h('span.qa-x', extra) : null);
}

function sourcesBlock(list, note) {
  return section('sources', 'Where this data comes from', 'steel',
    note ? why(note) : null,
    h('ul.srcs', list.map(s => h('li', h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.label), s.read ? h('span.dim', ` · read ${fmt.date(s.read)}`) : null))));
}

function archiveNote() {
  const st = cfg().status;
  if (!st || st.state !== 'archived' || O.isOffline()) return null; // the Offline side is a live fan project
  return h('p.archive-slim', h('b', 'Archive. '), st.servers.map(s => `${s.name} closed ${fmt.date(s.ended, true)}`).join(' · '));
}

/* ---------- the side column of a page (stats, trust rewards ...) ---------- */
// On wide screens it stays on screen while the page scrolls (owner, 2026-12-12). It is a window from its top to the bottom
// of the screen with its own scroll:
//   - scrolling the page brings its panels past as well, until the last one shows: with nothing but a hidden scroll of its
//     own, everything under the first panel looked missing (the owner's Firefox draws no scrollbar)
//   - the wheel over it moves only the column, never the page, and from then on the column stays where it was put (until
//     the page is back at its top)
//   - whatever of the window hangs below the screen (the page is at its top) is added as room at its end (--below)
// A column that fits is left alone; one longer than the page beside it is simply part of the page.
const calm = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
const SIDE_WIDE = '(min-width: 900px)'; // the same width as .cols in app.css
export function sideCol(...kids) {
  const el = h('aside.col-side', ...kids);
  let live = false, queued = false, lastY = 0, at = 0, mine = false, holdTill = 0;
  const on = () => el.classList.contains('scrolls'), line = () => parseFloat(getComputedStyle(el).top) || 0;
  const edge = () => {
    const r = el.getBoundingClientRect(), below = Math.max(0, Math.round(r.bottom - innerHeight)), left = el.scrollHeight - el.clientHeight - el.scrollTop;
    el.style.setProperty('--below', `${below}px`);
    el.style.setProperty('--sb', `${el.offsetWidth - el.clientWidth}px`); // a scrollbar that takes room (Chrome) or none (Firefox): the panels keep one width
    el.style.setProperty('--ft', el.scrollTop > 4 ? '18px' : '0px'); // a cut edge fades
    el.style.setProperty('--fb', !below && left > 4 && r.bottom < innerHeight - 2 ? '28px' : '0px');
  };
  const move = () => {
    queued = false;
    const y = scrollY, dy = y - lastY; lastY = y;
    if (!on()) return;
    const stuck = el.getBoundingClientRect().top <= line() + 1;
    if (!stuck) {
      mine = false;
      // scrolling back to the top of the page: the column starts from its first panel again
      if (dy < 0 && el.scrollTop > 0 && performance.now() > holdTill) { at = 0; el.scrollTo({ top: 0, behavior: calm() }); }
    }
    if (dy && stuck && !mine && performance.now() > holdTill) { at = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, at + dy)); el.scrollTop = at; }
    edge();
  };
  const onMove = () => {
    if (!el.isConnected) { removeEventListener('scroll', onMove); removeEventListener('resize', size); live = false; return; }
    if (!queued) { queued = true; requestAnimationFrame(move); }
  };
  function size() {
    if (!el.isConnected || !el.firstElementChild) return;
    if (!live) { live = true; lastY = scrollY; addEventListener('scroll', onMove, { passive: true }); addEventListener('resize', size); }
    const wide = matchMedia(SIDE_WIDE).matches;
    const own = el.lastElementChild.getBoundingClientRect().bottom - el.firstElementChild.getBoundingClientRect().top;
    const flow = wide && (el.previousElementSibling?.offsetHeight || 0) < own;
    el.classList.toggle('flow', flow);
    el.classList.toggle('scrolls', wide && !flow && own > innerHeight - line());
    if (on()) edge();
  }
  el.addEventListener('scroll', () => { if (Math.abs(el.scrollTop - at) > 2) at = el.scrollTop; onMove(); }, { passive: true });
  el.addEventListener('wheel', e => {
    if (!on() || e.ctrlKey || !e.deltaY) return;
    mine = true;
    // at its end the wheel stops here: overscroll-behavior alone lets Firefox hand it to the page
    if (e.deltaY > 0 ? el.scrollTop >= el.scrollHeight - el.clientHeight - 1 : el.scrollTop <= 0) e.preventDefault();
  }, { passive: false });
  // a jump link to one of its panels: the page goes to where the column is fully on screen, the column to the panel. Done
  // here, not by scrollIntoView: Firefox also scrolls the page by the panel's place inside the column
  el.jumpTo = panel => {
    if (!on()) return false;
    mine = true; holdTill = performance.now() + 1500;
    const gap = el.parentElement.getBoundingClientRect().top - line(); // above 0: the column has not reached its place yet
    if (gap > 0) scrollTo({ top: scrollY + gap + 1, behavior: calm() });
    el.scrollTo({ top: el.scrollTop + panel.getBoundingClientRect().top - el.getBoundingClientRect().top, behavior: calm() });
    return true;
  };
  const ro = new ResizeObserver(size);
  for (const k of el.children) ro.observe(k); // a panel that grows or folds, and the moment the page is attached
  requestAnimationFrame(() => { if (el.previousElementSibling) ro.observe(el.previousElementSibling); });
  return el;
}

/* ---------- sticky jump bar with scroll-spy ---------- */
// A clicked link lights up at once and keeps the highlight while the page scrolls to it: sections at the
// end of a page (Wiki, Sources) can never reach the scroll-spy band, so the spy alone would skip them.
// Reaching the bottom of the page lights the last section that is on screen.
/* "How to get there": where a page's event or summon sits in the offline app, step by step with arrows (owner,
   2026-12-17: Vortex → Season 5 → Nemeses → Raids). steps: strings; the last is the page's own name. note: a line under it */
export function whereTrail(steps, note) {
  const list = steps.filter(Boolean);
  if (list.length < 2) return null;
  return h('nav.where', { 'aria-label': 'How to get there' },
    h('span.where-h', 'How to get there'),
    h('ol.where-l', list.map((s, i) => h('li.where-s', { 'data-end': i === list.length - 1 ? '1' : null, 'aria-current': i === list.length - 1 ? 'page' : null }, s))),
    note ? h('p.where-n', note) : null);
}
function jumpBar(items) {
  let lockUntil = 0, cur = null;
  const mark = id => {
    if (id === cur) return;
    cur = id;
    links.forEach(l => (l.dataset.id === id ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current')));
    // centre the link inside the bar only: scrollIntoView would also scroll the page when the sticky bar
    // has slid up at the end of the page, pulling the reader away from the section they chose
    const l = links.find(x => x.dataset.id === id);
    if (l && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: l.offsetLeft - (bar.clientWidth - l.offsetWidth) / 2 });
  };
  const links = items.map(([id, label]) => h('a.jump', { href: `#${id}`, 'data-id': id, onclick(e) {
    e.preventDefault();
    mark(id); lockUntil = Date.now() + 1200;
    const to = document.getElementById(id);
    if (to?.closest('.col-side')?.jumpTo?.(to)) return;
    to?.scrollIntoView({ behavior: calm(), block: 'start' });
  } }, label));
  const bar = edgeFade(h('nav.jumpbar.scroller', { 'aria-label': 'On this page' }, links));
  // the sticky strip holds a small menu-window banner as wide as its buttons (owner, 2026-12-10); the buttons scroll
  // inside the banner when a page has more than fit, so the banner's rim is never cut by the edge fade
  const wrap = h('div.jumpwrap', h('div.jumpban', bar));
  let tries = 0;
  const start = () => {
    // the page is attached only after its data loads: wait for it before looking the sections up
    if (!bar.isConnected) { if (tries++ < 600) requestAnimationFrame(start); return; }
    const present = items.map(([id]) => document.getElementById(id)).filter(Boolean);
    // panels in a side column that scrolls by itself say nothing about where the page is
    const onPage = () => present.filter(s => !s.closest('.col-side.scrolls'));
    // "at the end": the lowest section's bottom edge is on screen (scrollHeight can overstate what scrolls). Measured
    // only when asked (in the observer, after layout), not here: measuring as the page attaches forced a whole-page
    // layout before the browser's own (the largest script cost on most pages, 2026-12-11)
    const bottom = () => {
      let low = null, top = -Infinity;
      for (const s of onPage()) { const t = s.getBoundingClientRect().top; if (t > top) { top = t; low = s; } }
      return !!low && low.getBoundingClientRect().bottom <= innerHeight + 2;
    };
    const band = new Set(); // the sections in the band now
    const io = new IntersectionObserver(es => {
      for (const e of es) band[e.isIntersecting ? 'add' : 'delete'](e.target);
      decide();
    }, { rootMargin: '-35% 0px -60% 0px' });
    present.forEach(s => io.observe(s));
    // which section the reader is at: the first one until it slides under this bar (owner, 2026-12-12: with two panels side by
    // side the second was on from the start), the lowest one at the end of the page, else the one in the band. Of two panels
    // side by side the first, unless the other is on already (it was tapped).
    const decide = () => {
      if (Date.now() < lockUntil) return;
      const first = onPage()[0];
      if (first && scrollY <= 4) return mark(first.id);
      if (bottom()) return atBottom();
      if (first && first.getBoundingClientRect().top >= wrap.getBoundingClientRect().bottom - 4) return mark(first.id);
      // beside the main column, the side column's panels pass the same band: the main column says where the page is
      const here = present.filter(s => band.has(s)), main = here.filter(s => !s.closest('.col-side')), at = main.length ? main : here;
      if (at.length && !at.some(s => s.id === cur)) mark(at[0].id);
    };
    function atBottom() {
      // the lowest section on the page (page order, not jump-bar order) that is on screen
      let low = null, top = -Infinity;
      for (const s of onPage()) { const t = s.getBoundingClientRect().top; if (t < innerHeight && t >= top) { top = t; low = s; } } // ties: the later one, as before
      // of two side by side at the end, the one that is on already stays
      if (low && !(cur && cur !== low.id && onPage().some(s => s.id === cur && Math.abs(s.getBoundingClientRect().top - top) < 2))) mark(low.id);
    }
    // scroll events come many times a frame: check at most once per frame
    let queued = false;
    const onScroll = () => {
      if (!bar.isConnected) { removeEventListener('scroll', onScroll); return; }
      if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; decide(); }); }
    };
    addEventListener('scroll', onScroll, { passive: true });
  };
  requestAnimationFrame(start);
  return wrap;
}

function favButton(kind, id, name) {
  const key = 'favs';
  const isFav = () => (store.get(key, []).includes(`${kind}:${id}`));
  const b = h('button.fav', { type: 'button', 'aria-pressed': String(isFav()), 'aria-label': `Favourite ${name}`, onclick() {
    const favs = store.get(key, []);
    const k = `${kind}:${id}`;
    const on = !favs.includes(k);
    store.set(key, on ? [...favs, k] : favs.filter(x => x !== k));
    b.setAttribute('aria-pressed', String(on));
    toast(on ? `${name} added to favourites` : `${name} removed from favourites`);
  } }, svgStar());
  return b;
}
function svgStar() {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', 'M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z');
  s.append(p); return s;
}

/* =========================================================
   Home
   ========================================================= */
export async function homeView() {
  const favs = store.get('favs', []);
  const recent = store.get('recent', []);
  // the few items shown here are read from their own small files, not the 11,684-item index
  const want = [...(cfg().featured?.items || []), ...(favs.length ? favs : recent).filter(k => k.startsWith('item:')).map(k => k.slice(5))];
  const [{ listed: units, byId: unitById }, found] = await Promise.all([unitIndex(), Promise.all([...new Set(want)].map(k => load(`data/items/${k}.json`).then(d => d && { ...d, id: k })))]); // each unit once (Brave Shift forms are on their unit's page)
  const byKey = new Map(found.filter(Boolean).map(d => [d.id, d]));
  const off = O.isOffline();
  const featured = (cfg().featured?.items || []).map(k => byKey.get(k)).filter(Boolean);
  const st = cfg().status;

  const hero = h('section.home-hero',
    cfg().logo ? h('h1.home-logo', img(cfg().logo.hero, cfg().name, { w: cfg().logo.heroSize[0], h: cfg().logo.heroSize[1], eager: true, priority: 'high' }), h('span.sr', `${cfg().name} Companion`)) : null,
    h('p.eyebrow', `${cfg().short} companion · data as of ${fmt.date(cfg().dataAsOf)}`), // the version and build are on the About page
    cfg().logo ? null : h('h1.home-title', cfg().name),
    searchBox('home'),
    h('p.try', 'Try ', ...['eithne', 'azure pearl', 'magic attacker', 'clash of wills'].map((q, i) =>
      [i ? ' ' : '', h('a.try-chip', { href: `#/search?q=${encodeURIComponent(q)}` }, q)])));

  // the Offline side shows the fan project's own status instead of the closed-servers notice
  const status = off ? O.statusBlock() : st && st.state === 'archived' ? h('aside.status', { role: 'note' },
    h('p.status-h', h('span.status-dot', { 'aria-hidden': 'true' }), st.headline),
    h('p', st.detail),
    h('p.status-servers', st.servers.map(s => h('span.pill', { 'data-tone': 'red' }, `${s.name} · closed ${fmt.date(s.ended)}`)))) : null;

  const start = h('div.start',
    h('h2.sh', h('span.gem', { 'aria-hidden': 'true' }), h('span.sh-t', 'Start here')),
    h('div.start-row', units.slice(0, 4).map(unitTile), featured.map(itemTile)));

  // espers and vision cards you looked at too (their pages were remembered but never shown: after a few of them the heading
  // stood over an empty row, 2026-12-22); their lists are only read when one is there
  const picks = favs.length ? favs : recent, has = kind => picks.some(k => k.startsWith(`${kind}:`));
  const small = Object.fromEntries(await Promise.all([['esper', 'espers'], ['vc', 'visioncards']].map(async ([k, f]) => [k, new Map(has(k) ? rows(await load(`data/${f}.json`)).map(r => [r.id, r]) : [])])));
  const tiles = picks.map(k => {
    const [kind, id] = k.split(':'), u = kind === 'unit' && unitById.get(id), it = kind === 'item' && byKey.get(id), s = small[kind]?.get(id);
    return u ? unitTile(u) : it ? itemTile(it) : s ? smallTile(kind, s) : null;
  }).filter(Boolean);
  const mine = tiles.length ? h('div.start',
    h('h2.sh', h('span.gem', { 'aria-hidden': 'true' }), h('span.sh-t', favs.length ? 'Your favourites' : 'Recently viewed')),
    h('div.start-row', tiles)) : null;

  return h('div.page.home', hero, status, mine, start); // the pages are in the side bar (bottom bar on phones), not repeated here
}

/* ---------- suggestion lists (the site search and My Box's "Add a unit") ---------- */
// One ARIA combobox for every suggestion list (2026-12-17). The list scrolls inside itself, as tall as the room left
// above the phone keyboard (visualViewport), and never scrolls the page behind it. It closes on Escape, on a tap or
// click outside and on leaving the page, never on blur: on phones the blur came first and closed the list as soon as
// it was touched. Arrow keys move through the options, Enter opens the one marked (or calls onEnter).
let comboN = 0;
export function combo(input, list, { fill, onEnter, delay = 100 }) {
  const id = list.id ||= `sg-${++comboN}`;
  Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': id }).forEach(([k, v]) => input.setAttribute(k, v));
  list.setAttribute('role', 'listbox');
  let opts = [], act = -1, t, seq = 0;
  const vv = window.visualViewport;
  const fit = () => {
    if (list.hidden) return;
    const r = input.getBoundingClientRect(), bottom = vv ? vv.offsetTop + vv.height : innerHeight;
    list.style.setProperty('--sg-top', `${Math.round(r.bottom + 6)}px`);
    list.style.maxHeight = `${Math.max(150, Math.min(560, Math.floor(bottom - r.bottom - 18)))}px`;
  };
  const mark = i => {
    opts[act]?.classList.remove('act');
    act = i;
    const o = opts[act];
    if (o) { o.classList.add('act'); input.setAttribute('aria-activedescendant', o.id); o.scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  };
  const close = () => { if (list.hidden) return; list.hidden = true; input.setAttribute('aria-expanded', 'false'); mark(-1); };
  const open = () => { list.hidden = false; input.setAttribute('aria-expanded', 'true'); fit(); };
  const run = async () => {
    const n = ++seq, q = input.value.trim();
    const nodes = q ? await fill(q) : [];
    if (n !== seq) return; // a later keystroke already answered
    list.replaceChildren(...nodes);
    list.scrollTop = 0;
    opts = [...list.querySelectorAll('[role=option]')];
    opts.forEach((o, i) => (o.id ||= `${id}-o${i}`));
    act = -1; input.removeAttribute('aria-activedescendant');
    if (opts.length && document.activeElement === input) open(); else close();
  };
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, delay); });
  input.addEventListener('focus', () => { if (opts.length && input.value.trim()) open(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!opts.length) return;
      e.preventDefault();
      if (list.hidden) open();
      const d = e.key === 'ArrowDown' ? 1 : -1;
      mark(act < 0 ? (d > 0 ? 0 : opts.length - 1) : (act + d + opts.length) % opts.length);
    } else if (e.key === 'Enter') {
      if (act >= 0 && !list.hidden) { e.preventDefault(); opts[act].click(); close(); }
      else if (onEnter) { e.preventDefault(); close(); onEnter(input.value); }
    } else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); close(); }
  });
  // a mouse press on the list keeps the focus in the box (a touch moves no focus until it is a tap)
  list.addEventListener('mousedown', e => e.preventDefault());
  list.addEventListener('click', e => { if (e.target.closest('[role=option]')) setTimeout(close); });
  // page-wide listeners go away with the box (a page's own box is made again on every visit)
  let seen = false; // made before it is put on the page: only a box that was on the page and left it lets go
  const ac = new AbortController(), live = fn => e => { if (input.isConnected) { seen = true; fn(e); } else if (seen) ac.abort(); };
  const on = { signal: ac.signal };
  document.addEventListener('pointerdown', live(e => { if (!list.hidden && !list.contains(e.target) && e.target !== input) close(); }), on);
  addEventListener('hashchange', live(close), on);
  addEventListener('resize', live(fit), on);
  vv?.addEventListener('resize', live(fit), on);
  vv?.addEventListener('scroll', live(fit), on);
  return { close, refresh: run };
}

const PLURAL = { Unit: 'Units', 'Vision Card': 'Vision Cards', Esper: 'Espers', Guide: 'Handbook guides', Item: 'Items', Banner: 'Banners', Event: 'Events', Quest: 'Quests' };
const SG_CAP = { Unit: 40 }; // per kind in the suggestions; every unit of a name family fits (Rain has 21), the rest 8 each

/* ---------- search box (home + header) ---------- */
export function searchBox(where, value = '') {
  const input = h('input.search-in', { type: 'search', placeholder: 'Search units, items, vision cards, espers, events', 'aria-label': 'Search', enterkeyhint: 'search', autocomplete: 'off' });
  input.value = value;
  const list = h('div.suggest', { hidden: true, 'aria-label': 'Suggestions' });
  const go = q => { if (q.trim()) { location.hash = `#/search?q=${encodeURIComponent(q.trim())}`; input.blur(); } };
  combo(input, list, {
    onEnter: go,
    async fill(q) {
      const res = search(await searchEntries(), q);
      if (!res.length) return [h('p.sg-none', 'Nothing matched. ', h('span.dim', 'Small typos are fine.'))];
      // kinds in the order of their best result (search ranks units first on a tie), each with its count
      const groups = new Map();
      res.forEach(r => (groups.get(r.entry.type) || groups.set(r.entry.type, []).get(r.entry.type)).push(r));
      let gi = 0;
      return [...[...groups].map(([type, all]) => {
        const hid = `${list.id}-g${gi++}`, shown = all.slice(0, SG_CAP[type] || 8);
        return h('div.sg-g', { role: 'group', 'aria-labelledby': hid },
          h('div.sg-h', { id: hid }, PLURAL[type] || type, h('span.count', all.length)),
          shown.map(r => h('a.sg-o', { href: r.entry.route, role: 'option' },
            r.entry.icon ? img(r.entry.icon, '', { w: 28, h: 28 }) : h('span.sg-ph'),
            h('span.sg-n', nm(r.entry.name), r.entry.category ? h('span.sg-d', r.entry.category) : null))));
      }), h('a.sg-all', { href: `#/search?q=${encodeURIComponent(q)}`, role: 'option' }, `See all ${res.length} result${res.length === 1 ? '' : 's'}`)];
    },
  });
  // a narrow box (the header on a phone in portrait) says just "Search", so the word is never cut off
  const LONG = input.placeholder;
  new ResizeObserver(([e]) => { const w = e.contentRect.width; if (w) input.placeholder = w < 230 ? tr('Search') : LONG; }).observe(input);
  return h('div.search', { 'data-where': where }, input, list);
}

// data/search.json (tools/ffbe-search.mjs); built here from the six indexes only when that file is missing
export const searchEntries = once(() => load('data/search.json')
  .then(p => p || Promise.all(['units', 'items', 'summons-index', 'events-index', 'visioncards', 'espers'].map(f => load(`data/${f}.json`)))
    .then(([ui, ii, bi, ev, vi, ei]) => packEntries({ ui, ii, bi, ev, vi, ei })))
  .then(p => unpackEntries(p, cfg().currency.premium.icon)));

export async function searchView(q) {
  const res = search(await searchEntries(), q);
  const typo = res.find(r => r.readAs);
  const groups = {};
  res.forEach(r => (groups[r.entry.type] ??= []).push(r));
  return h('div.page',
    h('h1.page-title', 'Search'),
    searchBox('page', q),
    h('p.status-line', { role: 'status' }, `${res.length} result${res.length === 1 ? '' : 's'} for "${q}"`,
      typo ? h('span.dim', ` (read as "${typo.readAs}")`) : null),
    // a link per kind on top; each kind shows its first 24 and the rest on request (2026-12-17: "ra" has 1,461)
    res.length > 1 && Object.keys(groups).length > 1 ? h('nav.sg-jump', { 'aria-label': 'Kinds' }, Object.entries(groups).map(([type, list]) =>
      h('a.try-chip', { href: `#sg-${type.replace(/\s/g, '-')}`, onclick(e) { e.preventDefault(); document.getElementById(`sg-${type.replace(/\s/g, '-')}`)?.scrollIntoView({ block: 'start' }); } },
        `${PLURAL[type] || type} ${list.length}`))) : null,
    res.length ? Object.entries(groups).map(([type, list]) => {
      const row = r => h('li', h('a.row', { href: r.entry.route },
        r.entry.icon ? img(r.entry.icon, '', { w: 40, h: 40 }) : h('span.row-ph'),
        h('span.row-t', nm(r.entry.name), r.entry.category ? h('span.sg-d', r.entry.category) : null), h('span.kind', type)));
      const ul = h('ul.rowlist', list.slice(0, 24).map(row));
      const more = list.length > 24 ? h('button.btn.sm.sg-more', { type: 'button', onclick() { ul.append(...list.slice(24).map(row)); more.remove(); } }, `Show all ${list.length}`) : null;
      return h('div.sgroup', { id: `sg-${type.replace(/\s/g, '-')}` }, h('h2.ghead', PLURAL[type] || type, h('span.count', list.length)), ul, more);
    })
      : h('div.empty', h('p', 'Nothing matched.'), h('p.dim', 'Search covers the names of units, vision cards, espers, items, events, quests and banners, nicknames, Japanese names, Limit Bursts, roles, elements and tags. Small typos are fine.'),
        h('p', h('a.btn.sm', { href: '#/units' }, 'Browse units'), ' ', h('a.btn.sm', { href: '#/items' }, 'Browse items'))));
}

/* =========================================================
   Unit page
   ========================================================= */

function statsBlock(u) {
  const st = cfg().stats;
  const rowsS = u.stats.rows;
  const max = Object.fromEntries(st.map(k => [k, Math.max(...rowsS.map(r => r[k]))]));
  let pick = store.get('stats.form', rowsS.length - 1);
  if (!rowsS[pick]) pick = rowsS.length - 1;
  const list = h('ul.meters');
  const draw = () => {
    const r = rowsS[pick];
    list.replaceChildren(...st.map(k => h('li.mrow', { title: `${k} ${fmt.num(r[k])} at ${r.label} (+${u.stats.pots[k]} from pots)` },
      h('span.m-k', k), h('span.m-bar', h('span.m-fill', { style: { width: `${(r[k] / max[k]) * 100}%` } })),
      h('span.m-v', fmt.num(r[k]), h('small', ` +${u.stats.pots[k]}`)))));
  };
  const chips = edgeFade(h('div.chips.scroller', { role: 'group', 'aria-label': 'Form' }, rowsS.map((r, i) => h('button.chip', { type: 'button', 'aria-pressed': String(i === pick), onclick(e) {
    pick = i; store.set('stats.form', i);
    chips.querySelectorAll('.chip').forEach((c, j) => c.setAttribute('aria-pressed', String(j === i)));
    draw();
  } }, r.label))));
  draw();
  const table = h('table.tbl.stats', h('caption.sr', 'Stats for every form'),
    h('thead', h('tr', h('th', { scope: 'col' }, 'Form'), st.map(k => h('th', { scope: 'col' }, k)))),
    h('tbody', rowsS.map(r => h('tr', h('th', { scope: 'row' }, r.label), st.map(k => h('td', { class: r[k] === max[k] ? 'best' : '' }, fmt.num(r[k])))))));
  return section('stats', 'Stats', 'steel',
    why('Bars show each stat against this unit’s best form for that stat. Small figures are the pots on top.'),
    chips, list,
    h('details.tbl-wrap', h('summary', 'All forms as a table'), table, h('p.fine', u.stats.note)));
}

/* =========================================================
   Banner page
   ========================================================= */

/* =========================================================
   Item page
   ========================================================= */
/* =========================================================
   About
   ========================================================= */
export async function aboutView() {
  const c = cfg();
  const ver = await appVersion();
  return h('div.page.about',
    h('h1.page-title', 'About this companion'),
    h('p.lede', `A fan-made reference for ${c.name}: where each unit was pulled, at what odds, and where every item came from. This is a fan project: it does not own the rights to any characters, art or names, which are reserved to SQUARE ENIX. Not affiliated with Square Enix or gumi.`),
    c.status?.state === 'archived' && !O.isOffline() ? section('status', c.status.headline, 'red', h('p.ab-t', c.status.detail), h('p.fine', `Source: ${c.status.source}.`)) : null,
    section('data', 'Where the data comes from', 'steel',
      h('ul.srcs', c.sources.map(s => h('li', h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.label), h('span.dim', ` · ${s.use}`)))),
      h('p.ab-t', 'Anything worked out rather than stated by a source carries an ', inferred(), ' label, and every page lists its sources with the date they were read.')),
    section('how', 'How the odds are worked out', 'gold',
      h('p.ab-t', `Chance of at least one copy in n pulls = 1 − (1 − p)ⁿ, where p is the unit's rate per pull. Pulls needed for a target chance q = ⌈ln(1 − q) ÷ ln(1 − p)⌉.`),
      h('p.ab-t', `Banner rates come from the published rate model: ${c.summon.rateModel.note}`)),
    section('template', 'Reusing this for another game', 'cyan',
      h('p.ab-t', 'The engine (app/) is game-agnostic. A game is one folder under games/: a game.json (name, rarities, elements, acquisition methods, rate model, currency, theme), a theme.css of colour and font tokens, and data/ files. Add the folder to games/index.json and open the site with ?game=<id>.')),
    await O.aboutSection(),
    creditsSection(),
    ver ? section('version', 'Version', 'steel', h('p.ab-t', h('b', `Version ${ver.version}`), ` · released ${fmt.date(ver.date)}`),
      h('p.fine', 'Every release on GitHub (Android app, web build, Docker image) carries this version.')) : null,
    section('privacy', 'Privacy', 'green',
      h('p.ab-t', 'No account, no ads, no trackers. Favourites, your box and your last pull count stay in this browser only.')));
}

// credits and rights (game.json "credits"): the same text as the README and NOTICE.md
function creditsSection() {
  const c = cfg().credits;
  if (!c) return null;
  return section('credits', 'Credits and rights', 'gold',
    c.notes.map(t => h('p.ab-t', t)),
    h('ul.srcs', c.thanks.map(x => h('li', x.url ? h('a', { href: x.url, target: '_blank', rel: 'noopener' }, x.label) : h('b', x.label), h('span.dim', ` · ${x.for}`)))),
    c.licence ? h('p.fine', c.licence) : null);
}

export function notFound(kind) {
  return h('div.page', h('div.empty', h('h1.page-title', `That ${kind || 'page'} isn't here`),
    h('p.dim', 'The link may be old, or this entry is not in the dataset yet.'),
    h('p', h('a.btn', { href: '#/units' }, 'Browse units'), ' ', h('a.btn', { href: '#/items' }, 'Browse items'))));
}

function remember(key) {
  const r = store.get('recent', []).filter(x => x !== key);
  store.set('recent', [key, ...r].slice(0, 12));
}

/* ---------- by effect: shared by the Items, Skills and Vision Cards pages (data and search: itemfx.js) ---------- */
// one group of effects for the filter panel, with how many have each
const fxGroup = (X, g, label, hint) => (X ? { key: g, label, multi: true, hint, opts: () => { const l = X.tags.filter(t => t.g === g && t.count); return (g === 'fx' || g === 'cast' ? l.sort((x, y) => cmp(x.label, y.label)) : l).map(t => [t.label, t.label, null, t.count]); } } : null);
// effects to add as a filter while typing: "fire" offers Fire resistance, Fire element, Fire attack…
function fxHints(box, X, st, pick) {
  const s = X && st.q ? suggest(X, st.q).filter(t => !(st[t.g] || []).includes?.(t.label)) : [];
  box.hidden = !s.length;
  box.replaceChildren(...(s.length ? [h('span.ihints-l', 'Filter by effect:'), ...s.map(t => h('button.chip', { type: 'button', onclick() { st[t.g] = ONE.has(t.g) ? t.label : [...(st[t.g] || []), t.label]; st.q = ''; pick(); } }, `+ ${tr(t.label)}`, h('span.dim', ` ${fmt.num(t.count)}`)))] : []));
}
// what a tile was found by, with the amounts
const fxLines = (X, key, ids, cls = 'span.itile-fx') => { const own = X?.by.get(key), l = own ? shownFx(X, own, ids).slice(0, 4) : []; return l.length ? h(cls, l.map(id => h('span', X.tags[id].label, ' ', h('b', amount(X.tags[id], own.get(id)))))) : null; };

/* ---------- filter panel: a Filters button, a row of the active filters, and a panel in two sides ----------
   The page shows only the search box, a Filters button with a count, and what is active (each removable). The panel (a
   window in the middle on wide screens, a bottom sheet on phones) has its categories on the left, with how many are on in
   each, and the choices of one category on the right; what is picked stays in a row on top (the owner's choice of four
   designs, 2026-12-18). Changes apply at once; only its buttons, Escape or Back close it.
   sections: [{ title, groups: [{ key, label, opts: () => [[value, text, icon?, count?]], hint? }] }], or just a list of groups
   (one section with no heading, for lists with few filters). A group with `inline: true` is a must-pick choice (it
   can't be "Any"), shown as a menu in the page's bar (fs.menus) instead of in the panel.
   st: the filter state (st[key] = value or null); onChange(key): re-filter; total(): how many results now;
   A group with `multi: true` takes several choices at once: st[key] is a list, each one its own chip.
   o.noun: what is counted ("units"). Returns { button, bar, menus, sync, open }. */
// the game's icon for an element or an ailment, when a choice is about one ("Fire resistance", "Blind", "Dark imperil")
const FS_WORD = /^(?:resistance|element|imperil|attack|damage boost|imbue)?$/i;
function choiceIcon(text) {
  const [a, ...rest] = String(text).split(' '), tail = rest.join(' '); if (!FS_WORD.test(tail)) return null;
  const same = x => x.label.slice(0, 5).toLowerCase() === a.slice(0, 5).toLowerCase();
  return ((cfg().elements || []).find(same) || (/^(?:resistance)?$/i.test(tail) ? (cfg().ailments || []).find(same) : null))?.icon || null;
}
function filterSheet(sectionsIn, st, onChange, total, o = {}) {
  const sections = (sectionsIn[0]?.key ? [{ title: '', groups: sectionsIn }] : sectionsIn)
    .map(s => ({ ...s, groups: s.groups.filter(Boolean) }));
  const inline = sections.flatMap(s => s.groups).filter(g => g.inline);
  for (const s of sections) s.groups = s.groups.filter(g => !g.inline);
  const groups = sections.flatMap(s => s.groups);
  const noun = o.noun || 'results';
  const nameOf = (g, v) => (g.opts().find(x => x[0] === v) || [, v])[1];
  const chosen = g => { const v = st[g.key]; return g.multi ? (Array.isArray(v) ? v : []) : v == null || v === '' ? [] : [v]; };
  const plain = (g, v) => g.names?.(v) ?? nameOf(g, v);
  const textOf = g => { const l = chosen(g); return l.length ? l.map(v => plain(g, v)).join(', ') : null; };
  const activeCount = () => groups.reduce((n, g) => n + chosen(g).length, 0);
  const take = (g, v) => { st[g.key] = g.multi ? (chosen(g).length > 1 ? chosen(g).filter(x => x !== v) : null) : null; changed(g.key); };
  const badge = h('span.fs-badge');
  const button = h('button.btn.sm.fs-btn', { type: 'button', 'aria-haspopup': 'dialog', onclick: () => open() },
    h('span.fs-ic', { 'aria-hidden': 'true' }), 'Filters', badge);
  const bar = h('div.fs-active', { 'aria-label': 'Active filters' });
  let dlg = null, foot = null, topEl = null, leftEl = null, rightEl = null, at = null; // at: the category shown
  const findText = new Map(); // kept while the panel redraws after each tap
  const changed = key => { onChange(key); sync(); };
  const clearAll = () => { for (const g of groups) st[g.key] = null; changed(null); };
  // must-pick choices as menus for the page's bar
  const menus = inline.map(g => {
    // an "All" choice has the value null: it is the empty option here
    const sel = h('select.sel.fs-menu', { 'aria-label': g.label, onchange(e) { st[g.key] = e.target.value || null; changed(g.key); } },
      g.opts().map(([v, t]) => h('option', { value: v ?? '' }, t)));
    sel.value = st[g.key] ?? '';
    return sel;
  });
  function sync() {
    const n = activeCount();
    badge.textContent = n ? String(n) : '';
    badge.hidden = !n;
    button.setAttribute('aria-label', n ? `Filters, ${n} on` : 'Filters');
    // (replaceChildren prints null as text, so the optional Clear all is added only when it exists)
    bar.replaceChildren(...groups.flatMap(g => chosen(g).map(v => h('button.chip.fs-on', { type: 'button', 'aria-label': `Remove ${g.label}: ${plain(g, v)}`, onclick() { take(g, v); } },
      h('span.fs-on-l', g.label), plain(g, v), h('span.fs-x', { 'aria-hidden': 'true' }, '×')))),
      ...(n > 1 ? [h('button.linkbtn', { type: 'button', onclick: clearAll }, 'Clear all')] : []));
    bar.hidden = !n;
    if (dlg?.open) drawSheet();
  }
  // the choices of one category: ticks where several can be on, rounds where only one can
  function choices(g) {
    const opts = g.opts(), icons = opts.some(([, t, ic]) => ic || choiceIcon(t)), cur = chosen(g), list = h('div.fs-opts', { role: g.multi ? 'group' : 'radiogroup', 'aria-label': g.label });
    const find = opts.length > 16 ? h('input.search-in.local.fs-find', { type: 'search', placeholder: `Find in ${g.label.toLowerCase()}`, 'aria-label': `Find in ${g.label}`, autocomplete: 'off', value: findText.get(g.key) || '' }) : null;
    const fill = () => {
      if (find) findText.set(g.key, find.value);
      const q = (find?.value || '').trim().toLowerCase();
      list.replaceChildren(...opts.filter(([v, t]) => !q || both(String(t)).includes(q) || cur.includes(v)).map(([v, t, ic, n]) => {
        const on = cur.includes(v), pic = ic || choiceIcon(t);
        return h('button.fs-o', { type: 'button', role: g.multi ? 'checkbox' : 'radio', 'aria-checked': String(on), onclick() { if (on) take(g, v); else { st[g.key] = g.multi ? [...chosen(g), v] : v; changed(g.key); } } },
          h('i', { 'aria-hidden': 'true' }), pic ? img(pic, '', { w: 22, h: 22 }) : icons ? h('span.fs-noic', { 'aria-hidden': 'true' }) : null, h('span', t), n != null ? h('small', fmt.num(n)) : null);
      }));
      if (!list.children.length) list.append(h('p.dim.small', 'Nothing matches.'));
    };
    find?.addEventListener('input', fill);
    fill();
    return [h('h3.fs-rt', g.label), g.hint ? h('p.fs-hint', g.hint) : g.multi ? h('p.fs-hint', 'Tick several to find those that have all of them.') : null, find, list].filter(Boolean);
  }
  let shownKey = null;
  function drawSheet() {
    const live = sections.map(s => ({ title: s.title, groups: s.groups.filter(g => g.opts().length) })).filter(s => s.groups.length), all = live.flatMap(s => s.groups);
    if (!all.some(g => g.key === at)) at = (all.find(g => chosen(g).length) || all[0])?.key ?? null;
    const n = activeCount(), focus = document.activeElement?.closest?.('.fs-side, .fs-right') ? document.activeElement.textContent : null;
    topEl.replaceChildren(...(n ? all.flatMap(g => chosen(g).map(v => h('button.fs-pick', { type: 'button', 'aria-label': `Remove ${g.label}: ${plain(g, v)}`, onclick() { take(g, v); } }, h('span.fs-on-l', g.label), plain(g, v), h('span.fs-x', { 'aria-hidden': 'true' }, '×')))) : [h('span.fs-none', 'Nothing picked yet.')]));
    leftEl.parentNode.classList.toggle('one', all.length < 2);
    const sideTop = leftEl.scrollTop, rightTop = rightEl.querySelector('.fs-opts')?.scrollTop || 0;
    leftEl.replaceChildren(...live.flatMap(s => [s.title && live.length > 1 ? h('p.fs-sec-t', s.title) : null, ...s.groups.map(g => { const k = chosen(g).length;
      return h('button.fs-cat', { type: 'button', 'aria-pressed': String(g.key === at), onclick() { at = g.key; drawSheet(); } }, h('span', g.label), k ? h('em', { 'aria-label': `, ${k} on` }, String(k)) : null); })]).filter(Boolean));
    leftEl.scrollTop = sideTop;
    const g = all.find(x => x.key === at);
    rightEl.replaceChildren(...(g ? choices(g) : []));
    if (shownKey === at) rightEl.querySelector('.fs-opts').scrollTop = rightTop; // the list stays put while ticking
    shownKey = at;
    if (focus) [...dlg.querySelectorAll('.fs-side button, .fs-right button')].find(x => x.textContent === focus)?.focus({ preventScroll: true }); // a keyboard keeps its place
    const r = total();
    foot.replaceChildren(
      h('button.btn.sm', { type: 'button', disabled: !n || null, onclick: clearAll }, 'Clear all'),
      h('button.btn.sm.gold', { type: 'button', onclick() { dlg.close(); } }, r ? `Show ${fmt.num(r)} ${noun}` : 'Nothing matches'));
  }
  function open() {
    const on = groups.find(g => chosen(g).length); if (on && !groups.some(g => g.key === at && chosen(g).length)) at = on.key; // what is on is seen first
    topEl = h('div.fs-top', { 'aria-label': 'Picked' }); leftEl = h('div.fs-side', { role: 'group', 'aria-label': 'Categories' }); rightEl = h('div.fs-right'); shownKey = null;
    foot = h('div.fs-foot');
    dlg = h('dialog.fsheet', { 'aria-labelledby': 'fs-title' },
      h('div.fs-head', h('h2.fs-title#fs-title', 'Filters'), h('button.fs-close', { type: 'button', 'aria-label': 'Close filters', onclick() { dlg.close(); } }, '×')),
      topEl, h('div.fs-two', leftEl, rightEl), foot);
    dlg.addEventListener('close', () => { dlg.remove(); dlg = null; button.focus(); });
    closeBeside(dlg); // (owner, 2026-12-12)
    document.body.append(dlg);
    drawSheet();
    dlg.showModal();
  }
  sync();
  return { button, bar, menus, sync, open };
}

/* ---------- "How to get" cards: one look on every page (units, items, vision cards, espers; both sides) ----------
   A label plate saying what kind of source it is (Summon, Shop, Event, Reward…) with server or limit pills, the picture
   (a banner; else a plate with the currency, unit or item icon and a name), the name linking to its page, one line of
   details, the numbers as pills, and an optional note. Cards sit in .gets lists, grouped under small headings. */
function getCard({ tag, tone = 'steel', badges = [], href, art, title, meta, pills = [], note, extra, side }) {
  return h('li.get',
    h('div.get-head', h('span.mtag', { 'data-tone': tone }, h('span', tag)), ...badges.filter(Boolean)),
    art ? (href ? h('a.get-art', { href, 'aria-hidden': 'true', tabindex: '-1' }, art) : h('div.get-art', art)) : null,
    h('div.get-body',
      href ? h('a.get-t', { href }, title) : h('span.get-t', title),
      meta ? h('p.get-m', meta) : null,
      pills.filter(Boolean).length ? h('div.pills', pills.filter(Boolean)) : null,
      note ? h('p.basis', note) : null,
      extra || null),
    // an action beside the text ("How to earn"): its own column on wide item pages, under the text elsewhere
    side ? h('div.get-side', side) : null);
}
// the picture when there is no banner: an icon and a name on the card's plate
const plateArt = (icon, label) => h('span.ban.ban-ph.curplate', icon || null, h('span.bp-s', { title: label }, label));
// two sections side by side (How to get beside What it is for, owner 2026-12-11) only when their natural widths fit the
// row, allowing them to give up 12% between them; otherwise one under the other. CSS can't compare two boxes' natural
// widths, so this measures them whenever the pair changes size (fonts loading, a resize), in the next frame: a shared
// ResizeObserver, no work on scroll. Each check measures from the unpaired state, so the answer is stable.
const PAIRABLE = '.sec:has(> .htg-cards):not(:has(> :not(.sh, .why, .htg-cards)))';
let pairObs;
function fitPair(el) {
  const w = el.clientWidth;
  if (!w || !el.isConnected) return;
  const secs = [...el.children];
  el.classList.remove('paired');
  if (secs.length < 2 || !matchMedia('(min-width: 760px)').matches || !secs.every(s => s.matches(PAIRABLE))) return;
  const natural = secs.map(s => {
    const was = [s.style.width, s.style.maxWidth];
    s.style.maxWidth = 'none'; s.style.width = 'max-content';
    const x = s.getBoundingClientRect().width;
    [s.style.width, s.style.maxWidth] = was;
    return x;
  });
  el.classList.toggle('paired', natural.reduce((a, b) => a + b, 12) <= w * 1.12);
}
function secPair(...secs) {
  const el = h('div.sec-pair', secs);
  (pairObs ??= new ResizeObserver(es => es.forEach(e => {
    const t = e.target;
    if (!t.dataset.queued) { t.dataset.queued = 1; requestAnimationFrame(() => { delete t.dataset.queued; fitPair(t); }); }
  }))).observe(el);
  return el;
}
// a group of cards under a small heading (the first group of a section may have none)
function getGroup(title, cards, n = 6, noun = 'more') {
  const list = (cards || []).filter(Boolean);
  return list.length ? h('div.htg-grp.htg-cards', title ? h('h3.sub.htg-h', title) : null, h('ul.gets', fold(list, n, noun))) : null;
}

export { kitH, section, why, pill, mtag, inferred, stamp, quick, fold, jumpBar, favButton, sourcesBlock, archiveNote, remember, unitTile, oddsCalc, statsBlock, filterSheet, fxGroup, fxHints, fxLines, getCard, plateArt, getGroup, secPair };
