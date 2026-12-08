// offline.js: the "Exvius Offline" view (fan project by Elvlin). A header toggle switches the whole
// site between the official archive and what the offline app actually serves.
// Data: data/offline/* (built by tools/ffbe-offline.mjs from a pinned commit of Elvlin/exvius-offline).
import { G, load, rows, h, img, fmt, odds, store, edgeFade } from './core.js';
import { section, why, pill, quick, fold, sourcesBlock, notFound, oddsCalc, filterSheet } from './views.js';
import { itemIcon } from './items.js';
import { summonArt, summonBanner, unitIndex } from './units.js';
import { bannerImg, artFor, eventArt, shopIndex } from './events.js';

/* ---------- mode ---------- */
export const isOffline = () => store.get('source', 'official') === 'offline';
export function setMode(m) {
  store.set('source', m);
  document.documentElement.dataset.mode = m;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
export const meta = () => load('data/offline/meta.json');
// The two sides keep their own things: My Box, teams and the imported save are stored per mode.
export const scoped = k => (isOffline() ? `offline.${k}` : k);

// which units and items Exvius Offline gives out (summon pools, or any other offline source)
let reachP;
// story and event units come with the quests and events, which the offline app keeps ("story")
const STORY_RE = /story|event|reward|quartz|trial|quest/i;
export const offlineReach = () => (reachP ??= Promise.all([...['unit-banners', 'unit-sources', 'item-sources'].map(f => load(`data/offline/${f}.json`)), unitIndex()])
  .then(([ub, us, is, ui]) => ({ pool: new Set(Object.keys(ub || {})), other: new Set(Object.keys(us || {})), items: new Set(Object.keys(is || {})),
    story: new Set(ui.list.filter(u => STORY_RE.test(u.acquisition || '')).map(u => u.id)) })));

// the fan project's own status (game.json "offline.status"), shown instead of the official archive notice
export function offlineStatus() { return G.cfg.offline?.status || null; }
export function statusBlock() {
  const st = offlineStatus();
  if (!st) return null;
  const active = st.state === 'active';
  return h('aside.status', { role: 'note', 'data-state': active ? 'active' : 'ended' },
    h('p.status-h', h('span.status-dot', { 'aria-hidden': 'true' }), st.headline),
    (active ? st.detail : st.endedDetail || st.detail) ? h('p', active ? st.detail : st.endedDetail || st.detail) : null,
    h('p.status-servers', h('span.pill', { 'data-tone': active ? 'green' : 'steel' }, active ? 'Exvius Offline · active' : 'Exvius Offline · no longer updated'),
      st.repo ? h('a.linkbtn', { href: st.repo, target: '_blank', rel: 'noopener' }, 'Project page') : null));
}
// An item's original sources cut down to what exists in Exvius Offline: events (and their shops and published
// rates) only when the Vortex archive serves that event; quests, crafting, trust rewards and map finds always.
export async function offlineGet(g) {
  const [d, shops] = await Promise.all([load('data/offline/events.json'), shopIndex()]);
  const keys = new Set((d?.events || []).map(e => e.key).filter(Boolean));
  const names = new Set((d?.events || []).map(e => String(e.name || '').toLowerCase()));
  const shopEv = new Map(shops.map(x => [x.id, x.event || null]));
  const events = (g.events || []).filter(e => keys.has(e.ev));
  return { ...g,
    exchange: (g.exchange || []).filter(x => { const ev = shopEv.get(x.shop); return !ev || keys.has(ev); }),
    events, eventTotal: events.length,
    rates: (g.rates || []).filter(r => names.has(String(r.page || '').toLowerCase())) };
}
// the kinds of non-summon offline sources, in the order a reader wants them
const MORE_ORDER = ['Free unit', 'Shop', 'Trust Coin shop', 'Clash of Wills', 'Fortuna', 'Login reward', 'Login streak', 'Exploration', 'Treasure chest'];
const MORE_TONE = { 'Free unit': 'green', Shop: 'gold', 'Trust Coin shop': 'gold', 'Clash of Wills': 'red', Fortuna: 'nv', 'Login reward': 'cyan', 'Login streak': 'cyan', Exploration: 'green', 'Treasure chest': 'violet' };
function moreRows(list, unitPage) {
  const sorted = [...list].sort((a, b) => MORE_ORDER.indexOf(a[0]) - MORE_ORDER.indexOf(b[0]));
  // .more: the kind label and the place share a line, the detail sits under them on phones (app.css)
  return sorted.map(([type, where, detail, n]) => h('li.xrow.more',
    h('span.ilink.dead', h('span.xt', { 'data-tone': MORE_TONE[type] || 'steel' }, type), h('span', where)),
    h('span.xprice', detail || '', !unitPage && n > 1 ? h('b.num', ` ×${fmt.num(n)}`) : null)));
}

export function modeToggle() {
  const btn = (m, label, short) => h('button.mode-btn', { type: 'button', 'aria-pressed': String((m === 'offline') === isOffline()), onclick() {
    if ((m === 'offline') === isOffline()) return;
    setMode(m);
    wrap.querySelectorAll('.mode-btn').forEach(b => b.setAttribute('aria-pressed', String(b === this)));
  } }, h('span.mode-l', label), h('span.mode-s', short));
  const wrap = h('div.mode', { role: 'group', 'aria-label': 'Data source' },
    btn('official', 'Official', 'Official'), btn('offline', 'Exvius Offline', 'Offline'));
  document.documentElement.dataset.mode = isOffline() ? 'offline' : 'official';
  return wrap;
}

// the strip under the header while the fan project's data is showing
export async function modeStrip() {
  if (!isOffline()) return null;
  const m = await meta();
  if (!m) return h('p.mode-strip', 'Exvius Offline data is not built yet. Run tools/ffbe-offline.mjs.');
  return h('p.mode-strip', h('b', 'Exvius Offline '), `${m.appVersion} · data r${m.dataRevision} · fan project by ${m.author}. Not official. `,
    h('a', { href: '#/about' }, 'What changes'));
}

const pct = p => (p >= 0.0995 ? `${(p * 100).toFixed(1)}%` : p >= 0.00995 ? `${(p * 100).toFixed(2)}%` : `${(p * 100).toFixed(3)}%`);
let bIdxP;
const bannerIndex = () => (bIdxP ??= load('data/offline/banners-index.json').then(ix => rows(ix)));
const groupLabel = (m, id) => m?.groups.find(g => g.id === id)?.label || (id === 'other' ? 'Other' : id);

/* =========================================================
   Offline banners: the Summon menu, grouped as the app groups it
   ========================================================= */
export async function bannersView() {
  const [list, m, artMap] = await Promise.all([bannerIndex(), meta(), summonArt()]);
  if (!list?.length) return h('div.page', h('div.empty', h('p', 'Exvius Offline data is not built yet.')));
  const st = Object.assign({ group: 'standard', tab: null, q: '' }, store.get('eo.banners', {}));
  const grid = h('div.egrid'), sentinel = h('div.sentinel', { 'aria-hidden': 'true' }), count = h('p.status-line', { role: 'status' });
  let shown = [], drawn = 0;
  const save = () => store.set('eo.banners', st);
  const apply = () => {
    const q = st.q.trim().toLowerCase();
    shown = list.filter(b => (!st.group || b.groups.split(',').includes(st.group)) && (!st.tab || b.tab === st.tab) && (!q || b.name.toLowerCase().includes(q)))
      .sort((a, b) => (b.release || '').localeCompare(a.release || '') || a.name.localeCompare(b.name));
    grid.replaceChildren(); drawn = 0; more();
    count.textContent = `${fmt.num(shown.length)} banners in ${st.group ? groupLabel(m, st.group) : 'every group'}${st.tab ? ' · ' + st.tab : ''}`;
    if (!shown.length) grid.append(h('div.empty', h('p', 'No banner here.')));
  };
  const more = () => {
    const next = shown.slice(drawn, drawn + 24);
    drawn += next.length;
    grid.append(...next.map(b => h('a.ecard', { href: `#/banner/eo-${b.id}` },
      summonBanner(b.art || artMap[`eo-${b.id}`]?.art, b.icons.split('|'), b.tab, { names: b.name }),
      h('span.ecard-b', h('span.ecard-t', b.name),
        h('span.ecard-m', [b.tab, b.release ? fmt.date(b.release, true) : null, b.cost].filter(Boolean).join(' · ')),
        h('span.ecard-p', pill('Exvius Offline', 'violet'), pill(`${fmt.num(b.size)} in pool`, 'steel'))))));
  };
  new IntersectionObserver(es => { if (es[0].isIntersecting && drawn < shown.length) more(); }, { rootMargin: '1200px' }).observe(sentinel);
  const groups = [...(m?.groups || []).map(g => [g.id, `${g.label} ${g.count}`]), [null, 'All']];
  // the season works like the offline app's dropdown, so it is a menu in the bar, not a filter in the sheet
  const fp = filterSheet([
    { key: 'group', label: 'Season', inline: true, opts: () => groups },
    { key: 'tab', label: 'Tab', opts: () => [['Rare Summon', 'Rare Summon'], ['Standard Summon', 'Standard Summon'], ['Limited Time', 'Limited Time']] },
  ], st, () => { save(); apply(); }, () => shown.length, { noun: 'banners' });
  const input = h('input.search-in.local', { type: 'search', placeholder: 'Find a banner or unit', 'aria-label': 'Filter banners', enterkeyhint: 'search' });
  input.value = st.q;
  let t;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { st.q = input.value; save(); apply(); }, 120); });
  apply();
  return h('div.page',
    h('h1.page-title', 'Summon banners · Exvius Offline'),
    why('What the offline app\'s Summon menu offers: pick a season like the dropdown at the top of Summon, then a tab. Every banner is always open. Rates are the offline app\'s own tables.'),
    h('div.fbar.fs-bar', input, fp.button, ...fp.menus), fp.bar, count, grid, sentinel);
}

export async function bannerView(id) {
  const [b, m, artMap] = await Promise.all([load(`data/offline/banners/${id}.json`), meta(), summonArt()]);
  if (!b) return notFound('banner');
  if (!b.art && artMap[`eo-${id}`]) b.art = artMap[`eo-${id}`].art;
  const units = b.pool.filter(r => r.t === 'u');
  const byRar = {};
  for (const r of b.pool) { const k = r.t === 'u' ? (r.rarity === 7 ? 'NV' : `${r.rarity}★`) : 'Items'; byRar[k] = (byRar[k] || 0) + r.chance; }
  const st = { q: '' };
  const list = h('ul.xlist');
  const count = h('p.status-line', { role: 'status' });
  const draw = () => {
    const q = st.q.trim().toLowerCase();
    const shown = b.pool.filter(r => !q || r.name.toLowerCase().includes(q));
    count.textContent = `${fmt.num(shown.length)} of ${fmt.num(b.pool.length)} in the pool`;
    list.replaceChildren(...shown.slice(0, 300).map(r => h('li.xrow',
      r.t === 'u'
        ? (r.uid ? h('a.ilink', { href: `#/unit/${r.uid}` }, r.icon ? img(r.icon, '', { w: 42, h: 28, cls: 'uic' }) : h('span.ph-ic', { 'data-tone': 'nv', 'aria-hidden': 'true' }), h('span', r.name)) : h('span.ilink.dead', h('span', r.name)))
        : (r.key ? h('a.ilink', { href: `#/item/${r.key}` }, itemIcon(r, 28), h('span', r.name)) : h('span.ilink.dead', h('span', r.name))),
      h('span.xprice', r.count > 1 ? `×${fmt.num(r.count)} · ` : '', r.rarity ? h('span.rar', r.rarity === 7 ? 'NV' : `${r.rarity}★`) : null, ' ', h('b.num', pct(r.chance))))));
    if (shown.length > 300) list.append(h('li.fine', `Showing 300 of ${fmt.num(shown.length)}. Search to find a specific unit.`));
  };
  const input = h('input.search-in.local', { type: 'search', placeholder: 'Find a unit in this pool', 'aria-label': 'Filter the pool' });
  let t;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { st.q = input.value; draw(); }, 100); });
  draw();
  const top = units[0];
  return h('div.page.entity',
    h('header.bhero.ev',
      b.art ? img(b.art, `${b.name} art`, { w: 640, h: 240, cls: 'ban', eager: true }) : h('div.unitstage', units.slice(0, 4).map(u => (u.icon ? img(u.icon, '', { w: 84, h: 57, cls: 'uic' }) : null))),
      h('div.bhero-info',
        h('p.eyebrow', `Exvius Offline · ${b.tab} · ${b.groups.map(g => groupLabel(m, g)).join(', ')}`),
        h('h1.name.sm', b.name),
        h('div.chips.static', b.costs.map(c => pill(`${c.label}${c.draws > 1 ? ` · ${c.draws} draws` : ''}`, 'gold')),
          b.dailyLimit ? pill(`${b.dailyLimit} per day`, 'steel') : null, b.weeklyLimit ? pill(`${b.weeklyLimit} per week`, 'steel') : null, b.purchaseLimit ? pill(`limit ${b.purchaseLimit}`, 'steel') : null),
        b.release ? h('p.dim', `Original release ${fmt.date(b.release)}. Always open in the offline app.`) : h('p.dim', 'Always open in the offline app.'),
        b.rateNotice ? h('p.basis', b.rateNotice) : null)),
    h('div.answers', { role: 'list' },
      quick('Pool size', h('b.big', fmt.num(b.pool.length)), b.mixed ? 'units and items' : 'units'),
      ...Object.entries(byRar).sort((a, c) => (c[0] === 'NV') - (a[0] === 'NV') || parseInt(c[0]) - parseInt(a[0])).slice(0, 4).map(([k, v]) => quick(`${k} total`, h('b.big', pct(v)), 'per draw'))),
    b.steps.length ? section('steps', 'Step-up', 'nv', h('ol.steps', b.steps.map(s => h('li.step', h('div.step-to', h('span', `Step ${s.step}`)),
      h('div.mats', pill(s.label, 'gold'), pill(`${s.draws} draws`, 'steel'), s.guarantee ? pill(`Guaranteed ${s.guarantee}`, 'nv') : null))))) : null,
    top ? section('odds', `Odds for ${top.name}`, 'gold', why('The most likely unit on this banner. Open any unit for its own best banner.'), oddsCalc(top.chance, top.name)) : null,
    section('pool', 'Drop rates', 'cyan',
      why('Exactly what the offline app\'s Drop Rates screen shows: each reward\'s chance per draw. Guaranteed slots and step bonuses are listed above.'),
      h('div.fbar.in', input), count, list),
    b.notes ? section('notes', 'Notes from the project', 'steel', h('p.ab-t', b.notes.replace(/\*\*/g, '').replace(/`/g, '').slice(0, 900))) : null,
    sourcesBlock([{ label: `Exvius Offline ${m.appVersion} (commit ${m.commit.slice(0, 7)}), summon/full/${b.id}.json`, url: `${m.repo}/blob/${m.commit}/source/server/summon/full/${b.id}.json` }],
      'From the fan project Exvius Offline by Elvlin. Its rates are the offline app\'s own and can differ from the original game.'));
}

/* ---------- unit page: where to pull it in the offline app ---------- */
export async function unitSection(uid, name) {
  const [map, list, artMap, us] = await Promise.all([load('data/offline/unit-banners.json'), bannerIndex(), summonArt(), load('data/offline/unit-sources.json')]);
  const mine = map?.[uid] || [];
  const other = us?.[uid] || [];
  const otherSec = other.length ? section('eo-more', 'Other ways to get it in Exvius Offline', 'green', why('Free claims, shops, Clash of Wills levels and login rewards that the offline app gives out.'), h('ul.xlist', fold(moreRows(other, true), 12, 'sources'))) : null;
  const story = (await offlineReach()).story.has(uid);
  if (!mine.length) return h('div', section('eo-get', 'How to get', 'violet', h('p.ab-t', other.length ? `${name} is not in any summon pool the offline app serves; it is given out another way (below).` : story ? `${name} comes from the story or an event. The offline app keeps every quest, and every event stays open in its Vortex.` : `No Exvius Offline source is recorded for ${name}: it is not in any summon pool, free claim, shop or reward list the offline app serves.`)), otherSec);
  const best = mine[0];
  const bRow = id => list.find(b => b.id === id);
  return h('div',
    section('eo-get', 'How to get', 'violet',
      why(`Every offline banner whose pool includes ${name}, best chance first. All of them are always open in the app's Summon menu.`),
      h('ul.gets', fold(mine.map(([bid, p]) => { const b = bRow(bid); return h('li.get',
        h('div.get-head', h('span.mtag', { 'data-tone': 'violet' }, h('span', 'Summon')), b ? pill(b.tab, 'steel') : null),
        b ? h('a.get-art', { href: `#/banner/eo-${bid}`, 'aria-hidden': 'true', tabindex: '-1' }, summonBanner(b.art || artMap[`eo-${bid}`]?.art, b.icons.split('|'))) : null,
        h('div.get-body', h('a.get-t', { href: `#/banner/eo-${bid}` }, b?.name || `Banner ${bid}`),
          h('p.get-m', [b?.cost, b?.release ? `original release ${fmt.date(b.release, true)}` : null].filter(Boolean).join(' · ')),
          h('div.pills', pill(`${pct(p)} per draw`, 'gold'), pill(`≈${fmt.pct(odds.atLeastOne(p, 11))} per 11 draws`, 'steel')))); }), 4, 'banners'))),
    otherSec,
    section('eo-odds', 'Offline odds', 'gold', why(`On its best offline banner (${bRow(best[0])?.name || best[0]}).`), oddsCalc(best[1], name)));
}

/* ---------- item page: offline shops, bundles and banner rewards ---------- */
export async function itemSection(key, name) {
  const [src, m] = await Promise.all([load('data/offline/item-sources.json'), meta()]);
  const s = src?.[key] || {};
  const list = await bannerIndex();
  const summons = (s.banners || []).map(([bid, p, n]) => { const b = list.find(x => x.id === bid); return h('li.xrow', h('a.ilink', { href: `#/banner/eo-${bid}` }, h('span.xt', 'Summon'), h('span', b?.name || bid)), h('span.xprice', n > 1 ? `×${n} · ` : '', h('b.num', pct(p)), ' per draw')); });
  const rowsOut = [
    ...(s.shops || []).map(x => h('li.xrow', h('span.ilink.dead', h('span.xt', 'Shop'), h('span', x.shop)),
      h('span.xprice', x.count > 1 ? `×${fmt.num(x.count)} for ` : '', h('b.num', fmt.num(x.price)), ` ${x.currencyName || ''}`, x.limit ? h('span.dim', ` · limit ${x.limit}${x.resetMonths ? ` / ${x.resetMonths} mo` : ''}`) : null))),
    ...(s.bundles || []).map(x => h('li.xrow', h('span.ilink.dead', h('span.xt', 'Bundle'), h('span', x.bundle)),
      h('span.xprice', `×${fmt.num(x.count)} in a bundle for `, h('b.num', fmt.num(x.price)), ` ${x.currency}`, x.limit ? h('span.dim', ` · ${x.limit}`) : null))),
    ...(s.more?.length ? moreRows(s.more, false) : []),
    ...summons,
  ];
  return section('eo-src', 'In Exvius Offline', 'violet',
    rowsOut.length ? [why('Where the offline app sells or gives it: shops, bundles, summons, explorations, treasure chests, Clash of Wills, Fortuna and login rewards. The quests and events below are also in the offline app.'), h('ul.xlist', fold(rowsOut, 12, 'sources'))]
      : why(`No offline shop, bundle, summon or reward list gives ${name}. If it comes from a quest or an event in the Vortex, those are listed below.`),
    h('p.fine', `Exvius Offline ${m?.appVersion || ''}: former cash bundles cost Lapis; quest Lapis can be farmed by replaying stages.`));
}

/* =========================================================
   Offline events: the Vortex filter
   ========================================================= */
export async function eventsView() {
  const [d, m, evIdx] = await Promise.all([load('data/offline/events.json'), meta(), load('data/events-index.json'), eventArt()]);
  if (!d) return h('div.page', h('div.empty', h('p', 'Exvius Offline data is not built yet.')));
  const LABEL = { standard: 'Permanent', permanent: 'Permanent', season1: 'Season 1', season2: 'Season 2', season3: 'Season 3', season4: 'Season 4', collaborations: 'Collab', other: 'Other events' };
  const ev = new Map(rows(evIdx).map(e => [e.id, e])); // our event pages carry the banner art
  const st = Object.assign({ group: null, art: null, q: '' }, store.get('eo.events', {}));
  const grid = h('div.egrid'), sentinel = h('div.sentinel', { 'aria-hidden': 'true' }), count = h('p.status-line', { role: 'status' });
  let shown = [], drawn = 0;
  const save = () => store.set('eo.events', st);
  const apply = () => {
    const q = st.q.trim().toLowerCase();
    shown = d.events.filter(e => (!st.group || e.group === st.group) && (!st.art || !!(e.key && artFor(e.key, ev.get(e.key)?.banner)) === (st.art === 'yes')) && (!q || (e.name || '').toLowerCase().includes(q)))
      .sort((a, b) => (b.release || '').localeCompare(a.release || ''));
    grid.replaceChildren(); drawn = 0; more();
    count.textContent = `${fmt.num(shown.length)} events${st.group ? ' in ' + (LABEL[st.group] || st.group) : ''} · all always available`;
    if (!shown.length) grid.append(h('div.empty', h('p', 'No event matches these filters.')));
  };
  const more = () => {
    const next = shown.slice(drawn, drawn + 24);
    drawn += next.length;
    grid.append(...next.map(e => {
      const o = e.key ? ev.get(e.key) : null;
      return h(e.key ? 'a.ecard' : 'div.ecard', e.key ? { href: `#/event/${e.key}` } : {},
        bannerImg(e.key ? artFor(e.key, o?.banner) : null, '', false, e.name, LABEL[e.group] || e.group),
        h('span.ecard-b', h('span.ecard-t', e.name),
          h('span.ecard-m', [LABEL[e.group] || e.group, e.release ? `first ran ${fmt.date(e.release, true)}` : null].filter(Boolean).join(' · ')),
          h('span.ecard-p', pill('Always open', 'violet'), o?.items ? pill(`${o.items} items`, 'gold') : null, e.key ? null : pill('No page here', 'steel'))));
    }));
  };
  new IntersectionObserver(es => { if (es[0].isIntersecting && drawn < shown.length) more(); }, { rootMargin: '1200px' }).observe(sentinel);
  const fp = filterSheet([
    { key: 'group', label: 'Vortex filter', opts: () => d.groups.map(g => [g, LABEL[g] || g]) },
    { key: 'art', label: 'Banner art', opts: () => [['yes', 'Has banner'], ['no', 'Title card']] },
  ], st, () => { save(); apply(); }, () => shown.length, { noun: 'events' });
  const input = h('input.search-in.local', { type: 'search', placeholder: 'Filter events by name', 'aria-label': 'Filter events' });
  input.value = st.q;
  let t;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { st.q = input.value; save(); apply(); }, 120); });
  apply();
  return h('div.page',
    h('h1.page-title', 'Events · Exvius Offline'),
    why(`The ${fmt.num(d.events.length)} events in the offline app's Vortex, grouped like its Filter. Every one is always available. Events with a page here link to their rewards.`),
    h('div.fbar.fs-bar', input, fp.button), fp.bar, count, grid, sentinel,
    h('p.fine', `From Exvius Offline ${m?.appVersion || ''} (event_archive.json). Banner art from the FFBE Wiki event pages.`));
}
export async function eventChip(key) {
  const d = await load('data/offline/events.json');
  const e = d?.events.find(x => x.key === key);
  const LABEL = { standard: 'Permanent', permanent: 'Permanent', season1: 'Season 1', season2: 'Season 2', season3: 'Season 3', season4: 'Season 4', collaborations: 'Collab', other: 'Other events' };
  return e ? pill(`Exvius Offline: always open · ${LABEL[e.group] || e.group}`, 'violet') : pill('Not in the Exvius Offline Vortex', 'steel');
}

/* ---------- shops page: the offline Lapis bundles ---------- */
export async function bundlesSection() {
  const b = await load('data/offline/bundles.json');
  if (!b?.length) return null;
  return section('bundles', `Bundles in Exvius Offline (${b.length})`, 'violet',
    why('Former cash bundles are bought with Lapis at the original 120-Lapis-per-$0.99 rate, rounded up and never below the Lapis they contain.'),
    h('ul.xlist', fold(b.map(x => h('li.xrow', h('span.ilink.dead', h('span', x.name)),
      h('span.xprice', h('b.num', fmt.num(x.price)), ` ${x.currency}`, x.usd ? h('span.dim', ` (was $${x.usd})`) : null, x.limit ? h('span.dim', ` · ${x.limit}`) : null))), 10, 'bundles')));
}

/* ---------- about / home ---------- */
export async function aboutSection() {
  const m = await meta();
  if (!m) return null;
  return section('offline', 'Exvius Offline (fan project)', 'violet',
    h('p.ab-t', h('b', 'Exvius Offline'), ` by ${m.author} lets you play FFBE offline on Android. The toggle at the top switches this companion to what that app serves: its summon menu, pools and rates, shops, bundles, rewards and Vortex events, plus a separate My Box, Team Builder and the Campaign page for your own offline save.`),
    statusBlock(),
    h('ul.wl', m.rules.map(r => h('li', r))),
    h('p.fine', `Data from ${m.appVersion}, data revision ${m.dataRevision} (${m.dataVersion}), commit ${m.commit.slice(0, 7)} of `, h('a', { href: m.repo, target: '_blank', rel: 'noopener' }, m.repo.replace('https://', '')),
      '. Exvius Offline data and files are used from the FFBE Offline repo. Exvius Offline is an unofficial fan project, not affiliated with SQUARE ENIX or gumi.'));
}

/* ---------- quick answers on a unit page in offline mode ---------- */
export async function unitQuick(uid) {
  const [map, list, us] = await Promise.all([load('data/offline/unit-banners.json'), bannerIndex(), load('data/offline/unit-sources.json')]);
  const mine = map?.[uid] || [];
  const other = us?.[uid] || [];
  const best = mine[0];
  const b = best && list.find(x => x.id === best[0]);
  return h('div.answers', { role: 'list' },
    quick('Best offline banner', b ? h('a', { href: `#/banner/eo-${best[0]}` }, b.name) : 'Not in any offline pool', b ? `${b.tab} · always open` : other.length ? [...new Set(other.map(o => o[0]))].join(' · ') : 'no Offline source recorded'),
    quick('Chance per draw', best ? h('b.big', pct(best[1])) : '–', 'on that banner'),
    quick('Per 11 draws', best ? h('b.big', `≈${fmt.pct(odds.atLeastOne(best[1], 11))}`) : '–', b?.cost || null),
    quick('Offline banners', h('b.big', String(mine.length)), 'that include it'));
}
