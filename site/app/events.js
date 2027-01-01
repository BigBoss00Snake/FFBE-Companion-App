// events.js: event banners (Global + Japan) and exchange shops, both linked to the items they give.
// Data: data/events-index.json + data/events/<key>.json, data/shops.json (built by tools/ffbe-items.mjs).
import { near } from './search-index.js';
import { groupFile } from './i18n-key.js';
import { G, load, rows, h, img, fmt, store, cmp, endless, onInput, banner, once } from './core.js';
import { section, why, pill, quick, fold, jumpBar, sourcesBlock, archiveNote, notFound, filterSheet, getCard, plateArt } from './views.js';
import { itemIndex, itemIcon } from './items.js';
import * as O from './offline.js';
import { nm, both } from './i18n.js';

export const KIND = {
  shop: { label: 'Event shop', tone: 'gold', why: 'Traded for the event currency. The price is per purchase.' },
  rates: { label: 'Published rates', tone: 'nv', why: 'Rates the event listed. "In 10" is the chance of at least one over 10 tries.' },
  reward: { label: 'Rewards', tone: 'cyan', why: 'Fixed rewards: points, ranks, missions, logins and clears.' },
  drop: { label: 'Drops', tone: 'red', why: 'Dropped or stolen in the event\'s quests. The event did not publish drop rates.' },
  chest: { label: 'Treasure', tone: 'green', why: 'Found in the event map\'s chests and collection points.' },
};
const ORDER = ['shop', 'rates', 'reward', 'drop', 'chest'];
const serverLabel = s => (s === 'JP' ? 'Japan' : 'Global');

export const eventIndex = once(() => load('data/events-index.json').then(ix => rows(ix)));
// series art for events whose own page had no banner (data/event-art.json, built by ffbe-extras)
let EVART = {};
// loaded on first use (after the game folder is known), then kept for synchronous lookups
export const eventArt = once(() => load('data/event-art.json').then(m => (EVART = m || {})));
// an event's banner: its own, else its series' banner (flagged so the card can say so)
export const artFor = (key, own) => own || EVART[key]?.art || null;
const seriesPill = (key, own) => (own || !EVART[key] ? null
  : EVART[key].game ? pill('In-game list banner', 'steel', { title: `From ${EVART[key].from}` })
    : pill('Series banner', 'steel', { title: `${EVART[key].series}: borrowed from another event in the series` }));
export const shopIndex = once(() => load('data/shops.json').then(ix => rows(ix)));

// the event's own banner, or a title plate in the game's menu style when the wiki kept no art
export function bannerImg(src, alt, eager, title, sub) {
  if (src) return banner(src, alt, { eager });
  return h('span.ban.ban-ph', { 'aria-hidden': 'true' }, title ? h('span.bp-t', title) : null, sub ? h('span.bp-s', sub) : null);
}
/* ---------- "How to get" cards for shops and events, shared by unit, item and vision card pages (both sides) ----------
   Shops: the shop's event banner (or the event's, or a plate with its currency), linked to the shop page (or the
   currency's item page when the shop has no page), the price with the currency icon, and a link to earn the currency.
   list: [{ shop: currency key, shopName?, price, amount?, server?, limit?, resetMonths?, tag?, title? }] */
const CJK_RE = /[぀-ヿ㐀-鿿]/;
export async function shopCards(list) {
  const [shops, evs, idx] = await Promise.all([shopIndex(), eventIndex(), itemIndex(), eventArt()]);
  const S = new Map(shops.map(s => [s.id, s])), E = new Map(evs.map(e => [e.id, e]));
  return (list || []).map(x => {
    const s = S.get(x.shop), ev = s?.event ? E.get(s.event) : null, cur = idx.byKey.get(x.shop);
    // an English currency name: the item's, else the shop's, else the label the source gave
    // (with no currency key, a recorded currency name beats the shop's: the Fragments shop is paid in Lapis)
    const curName = [cur?.name, s?.name, ...(x.shop ? [x.shopName, x.currencyName] : [x.currencyName, x.shopName])].find(n => n && !CJK_RE.test(n)) || cur?.name || x.shopName || 'currency';
    // a real shop name ("EX Coin Shop", "Fragment Select Exchange") is kept; a currency name gets " shop" added
    const title = x.title || (/(shop|exchange)$/i.test(x.shopName || '') && !CJK_RE.test(x.shopName) ? x.shopName : `${curName} shop`);
    const href = x.href || (s ? `#/shop/${x.shop}` : cur ? `#/item/${x.shop}` : null);
    const curIcon = n => itemIcon(cur || { icon: s?.icon || x.currencyIcon, category: 'Coin & token' }, n);
    // the plate beside the picture names the currency ("Obnixus Drop"), the card's title the shop ("Obnixus Drop Exchange")
    const art = s?.banner ? bannerImg(s.banner, '') : ev && artFor(ev.id, ev.banner) ? bannerImg(artFor(ev.id, ev.banner), '') : plateArt(curIcon(48), x.plateLabel || curName);
    const unlimited = !x.limit || x.limit >= 1e6;
    return getCard({ tag: x.tag || 'Shop', tone: 'gold', href, art, title,
      badges: [x.server ? pill(serverLabel(x.server), x.server === 'JP' ? 'red' : 'blue') : null],
      meta: [ev ? ev.title : s ? 'Not tied to a single event' : null, ev?.start ? fmt.date(ev.start, true) : null].filter(Boolean).join(' · ') || null,
      // (an offline shop can record a price without its currency: say so rather than guess)
      pills: [!x.shop && !x.currencyName ? pill(`${fmt.num(x.price)} · currency not recorded`, 'steel') : h('span.pill.costpill', { 'data-tone': 'gold' }, curIcon(18), h('b', fmt.num(x.price)), ` ${curName}`),
        (x.amount || x.count) > 1 ? pill(`gives ×${fmt.num(x.amount || x.count)}`, 'steel') : null,
        x.limit && !unlimited ? pill(`limit ${fmt.num(x.limit)}${x.resetMonths ? ` per ${x.resetMonths} mo` : ''}`, 'steel') : null],
      // the price pill already names the currency, so the button says only "How to earn" (owner, 2026-12-10: the long label
      // made the card feel cluttered); the full name stays in its tooltip and screen-reader label
      side: cur || x.currencyPage ? h('a.btn.ghost.xs.get-earn', { href: `#/item/${cur ? x.shop : x.currencyPage}`, title: `How to earn ${curName}`, 'aria-label': `How to earn ${curName}` }, curIcon(18), h('span', 'How to earn')) : null });
  });
}
// events that gave or sold an item (an item's g.events), as cards linked to the event page
export function eventCards(events) {
  return (events || []).map(e => getCard({ tag: KIND[e.kind]?.label || 'Event', tone: KIND[e.kind]?.tone || 'nv', href: `#/event/${e.ev}`,
    art: bannerImg(artFor(e.ev, e.banner), '', false, e.title), title: e.title,
    badges: [e.server ? pill(serverLabel(e.server), e.server === 'JP' ? 'red' : 'blue') : null],
    meta: e.start ? fmt.date(e.start, true) : null,
    pills: [e.n > 1 ? pill(`×${fmt.num(e.n)}`, 'gold') : null, e.price ? pill(`${fmt.num(e.price.n)} ${e.price.name}`, 'steel') : null, e.pct != null ? pill(`${e.pct}%`, 'nv') : null],
    note: e.ctx || null }));
}
function dateRange(a, b) {
  if (!a) return 'Dates not recorded';
  return b ? `${fmt.date(a, true)} – ${fmt.date(b, true)}` : fmt.date(a, true);
}

/* =========================================================
   Event browser
   ========================================================= */
export async function eventsView() {
  const [list] = await Promise.all([eventIndex(), eventArt()]);
  const st = Object.assign({ server: null, type: null, year: null, has: null, q: '' }, store.get('events.filter', {}));
  const grid = h('div.egrid'), sentinel = h('div.sentinel', { 'aria-hidden': 'true' }), count = h('p.status-line', { role: 'status' });
  let shown = [], drawn = 0;
  const save = () => store.set('events.filter', st);
  const typeCounts = list.reduce((m, e) => (e.type && (m[e.type] = (m[e.type] || 0) + 1), m), {});
  const types = Object.entries(typeCounts).sort((a, b) => b[1] - a[1]).map(([t]) => t);
  const years = [...new Set(list.map(e => e.start.slice(0, 4)).filter(Boolean))].sort().reverse();

  const apply = () => {
    const hit = near(list, st.q, e => both(e.title));
    shown = list.filter(e => (!st.server || e.servers.split(',').includes(st.server)) && (!st.type || e.type === st.type)
      && (!st.year || e.start.startsWith(st.year)) && (!st.has || e.kinds.split(',').includes(st.has)) && hit(e))
      .sort((a, b) => cmp(b.start || '0', a.start || '0') || cmp(a.title, b.title));
    grid.replaceChildren(); drawn = 0; more(); recheck();
    count.replaceChildren(...[`${fmt.num(shown.length)} of ${fmt.num(list.length)} events`, st.q ? h('span.dim', ` · matching "${st.q}"`) : null].filter(Boolean));
    if (!shown.length) grid.append(h('div.empty', h('p', 'No event matches these filters.')));
  };
  const more = () => {
    const next = shown.slice(drawn, drawn + 24);
    drawn += next.length;
    grid.append(...next.map(e => h('a.ecard', { href: `#/event/${e.id}` },
      bannerImg(artFor(e.id, e.banner), '', false, e.title, e.type),
      h('span.ecard-b',
        h('span.ecard-t', e.title),
        h('span.ecard-m', [e.type, dateRange(e.start, e.end)].filter(Boolean).join(' · ')),
        h('span.ecard-p', e.servers.split(',').map(s => pill(serverLabel(s), s === 'JP' ? 'red' : 'blue')), e.items ? pill(`${e.items} items`, 'gold') : null, seriesPill(e.id, e.banner))))));
  };
  const recheck = endless(sentinel, () => drawn < shown.length && (more(), true));

  const fp = filterSheet([
    { key: 'server', label: 'Server', opts: () => [['GL', 'Global'], ['JP', 'Japan']] },
    { key: 'has', label: 'Has', opts: () => ORDER.map(k => [k, KIND[k].label]) },
    { key: 'year', label: 'Year', opts: () => years.map(y => [y, y]) },
    { key: 'type', label: 'Type', opts: () => types.map(t => [t, `${t} ${typeCounts[t]}`]) },
  ], st, () => { save(); apply(); }, () => shown.length, { noun: 'events' });
  const input = h('input.search-in.local', { type: 'search', placeholder: 'Filter events by name', 'aria-label': 'Filter events', enterkeyhint: 'search' });
  input.value = st.q;
  onInput(input, () => { st.q = input.value; save(); apply(); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
  apply();
  return h('div.page',
    h('h1.page-title', 'Events'),
    why('Every event the wiki recorded on Global and Japan, newest first. Open one for its rewards, shop stock, drops and published rates; every item links to its own page.'),
    h('div.fbar.fs-bar', input, fp.button), fp.bar, count, grid, sentinel);
}

/* =========================================================
   Event page
   ========================================================= */
export async function eventView(key) {
  const alias = (await load('data/event-alias.json')) || {};
  const k = alias[key] || key;
  const [ev, bat, te, foes] = await Promise.all([load(`data/events/${k}.json`), load(`data/battles/${k}.json`), load(`data/team-events/${k}.json`), O.isOffline() ? null : load(groupFile('fights', k)).then(d => d?.[k] || null), eventArt()]);
  if (!ev) return notFound('event');
  // the build files 15 "Ranking Rewards" tables (prizes for a leaderboard place) as shops; they are rewards, so they
  // must not sit in the Event exchange panel
  const kindOf = s => (s.kind === 'shop' && /\branking\b/i.test(s.name) ? 'reward' : s.kind);
  const byKind = Object.fromEntries(ORDER.map(x => [x, ev.sections.filter(s => kindOf(s) === x)]));
  const total = new Set(ev.sections.flatMap(s => s.rows.map(r => r.key))).size;
  const rowsOf = kind => byKind[kind].reduce((n, s) => n + s.rows.length, 0);

  const hero = h('header.bhero.ev',
    bannerImg(artFor(ev.key, ev.banner), `${ev.title} banner`, true, ev.title, ev.type),
    h('div.bhero-info',
      h('p.eyebrow', [ev.type, ev.origin].filter(Boolean).join(' · ')),
      h('h1.name.sm', ev.title),
      h('div.chips.static', ev.servers.map(s => pill(`${serverLabel(s)}${ev.dates?.[s] ? ' · ' + fmt.date(ev.dates[s], true) : ''}`, s === 'JP' ? 'red' : 'blue')), O.isOffline() ? await O.eventChip(ev.key) : null),
      O.isOffline() ? await O.eventTrail(ev.key) : null,
      h('p.dim', ev.server === 'JP' ? 'Japan event period: ' : 'Event period: ', dateRange(ev.start, ev.end)),
      ev.related ? h('p.dim', `Related: ${ev.related}`) : null,
      ev.shops?.length ? h('div.shoplinks', h('span.dim', 'Shop currency: '), ev.shops.map(s => h('a.ilink', { href: `#/shop/${s.key}` }, itemIcon(s, 28), h('span', nm(s.name))))) : null,
      h('p.hero-acts', h('a.btn.sm.extbtn', { href: ev.url, target: '_blank', rel: 'noopener' }, 'Open the wiki page', h('span.ext', { 'aria-hidden': 'true' }, '↗')))));

  // an event whose wiki page lists no items (most Japan pages put them only inside each battle): everything its battles'
  // missions and clear bonuses give, added up over one clear of each battle (owner, 2026-12-10: full pages for Japan events)
  const fromBattles = (() => {
    if (ev.sections.length || !bat?.battles?.length) return [];
    const m = new Map();
    for (const b of bat.battles) for (const r of [...b.missions.flatMap(x => x[1]), ...b.clear]) {
      const o = m.get(r[0]) || { r, total: 0, where: new Set() };
      o.total += +r[1] || 1; o.where.add(b.name || b.label); m.set(r[0], o);
    }
    return [...m.values()].sort((a, c) => c.total - a.total);
  })();
  const answers = h('div.answers.compact', null,
    fromBattles.length ? quick('Rewards in this event', h('b.big', fmt.num(fromBattles.length)), 'from its battles')
      : quick('Items in this event', h('b.big', fmt.num(total)), `${ev.sections.length} list${ev.sections.length === 1 ? '' : 's'}`),
    ...ORDER.filter(x => rowsOf(x)).slice(0, 4).map(x => quick(KIND[x].label, h('b.big', fmt.num(rowsOf(x))), rowsOf(x) === 1 ? 'entry' : 'entries')));

  // the event's own currency (the event shop currency most prices use): named once in the Event exchange note, and
  // its rows show its icon and the price only (the full currency name on every row was most of the row). Prices in
  // any other currency (Gil in a general shop) keep the currency's name.
  const curUse = {};
  for (const s of byKind.shop) for (const r of s.rows) if (r.price?.key) curUse[r.price.key] = (curUse[r.price.key] || 0) + 1;
  const cur = (ev.shops || []).filter(s => curUse[s.key]).sort((a, b) => curUse[b.key] - curUse[a.key])[0] || null;
  const mixed = cur && byKind.shop.some(s => s.rows.some(r => r.price && r.price.key !== cur.key));
  const curIcon = () => (cur?.icon ? img(cur.icon, '', { w: 18, h: 18, cls: 'ic cur-ic' }) : null);
  const row = r => h('li.xrow.evrow',
    h('a.ilink', { href: `#/item/${r.key}` }, itemIcon(r, 28), h('span', nm(r.name)), r.server === 'JP' ? h('b.jp', ' JP') : null),
    h('span.xprice',
      r.n > 1 ? h('b.num', `×${fmt.num(r.n)}`) : null,
      r.price ? (cur && r.price.key === cur.key
        ? h('span.price', { title: `${fmt.num(r.price.n)} ${cur.name}` }, r.n > 1 ? ' for ' : '', curIcon(), h('b.num', fmt.num(r.price.n)))
        : h('span.price', ' for ', h('b.num', fmt.num(r.price.n)), ` ${r.price.name}`)) : null,
      r.pct != null ? h('span.pct', ` ${r.pct}%`) : null),
    r.ctx ? h('span.evctx', r.ctx) : null);
  const list = rows => h('ul.xlist', fold(rows.map(row), 16, 'entries'));
  // "Event Exchange › Unit Fragments" → "Unit Fragments"
  const part = name => (name.includes('›') ? name.split('›').pop().trim() : name);

  // Event points: a reward list most of whose rows are point totals ("300 pts"), or one named for points
  const isPoints = s => s.kind === 'reward' && (/\bpoints?\b/i.test(s.name) || s.rows.filter(r => /\d\s*pts?\b|points?$/i.test(r.ctx || '')).length > s.rows.length / 2);
  const points = ev.sections.filter(isPoints);
  byKind.reward = byKind.reward.filter(s => !isPoints(s));

  // Event points is a full-width panel of its own above the other lists (owner, 2026-12-10: it sat in the grid beside
  // the shop lists at uneven heights and read as another shop); each points list flows into columns.
  const groupPanel = (id, title, tone, tag, note, secsIn) => section(id, title, tone,
    h('p.why', h('span.ktag', { 'data-tone': tone }, tag), ' ', note),
    secsIn.map(s => h('div.htg-grp.evgrp',
      secsIn.length > 1 || s.name.includes('›') ? h('h3.sub.htg-h', `${part(s.name)} (${fmt.num(s.rows.length)})`) : null,
      list(s.rows))));
  // Event exchange as a shop shelf (owner approved it on Land Swarming with Omega Spawn, 2026-12-10, for every event):
  // the currency on a strip of its own, one tab per shop category, and the goods as equal-size tiles (icon with its
  // quantity, name, type and limit, and a price bar), so every box on the shelf is the same size.
  const shopTile = r => {
    const ctx = r.ctx || '';
    const lim = ctx.match(/\bLimit\s*(\d[\d,]*)/i)?.[1];
    const type = ctx.split(' · ')[0].trim();
    const meta = [type && type.length <= 22 && !/^limit\b/i.test(type) && type !== '-' ? type : null, lim ? `Limit ${lim}` : null].filter(Boolean).join(' · ');
    const price = !r.price ? h('span.xtile-none', 'No price listed') : cur && r.price.key === cur.key ? [curIcon(), h('b.num', fmt.num(r.price.n))]
      : [h('b.num', fmt.num(r.price.n)), h('span.xtile-cur', ` ${r.price.name}`)];
    return h('a.xtile', { href: `#/item/${r.key}`, title: ctx.replace(/ · -/g, '') || null },
      h('span.xtile-ic', itemIcon(r, 48), r.n > 1 ? h('b.xtile-q', `×${fmt.num(r.n)}`) : null),
      h('span.xtile-n', nm(r.name), r.server === 'JP' ? h('b.jp', ' JP') : null),
      h('span.xtile-m', meta),
      h('span.xtile-p', price));
  };
  const shopShelf = () => {
    const cats = byKind.shop;
    let at = 0;
    const grid = h('div.xshelf');
    const tabs = h('div.box-tabs.xtabs', { role: 'tablist', 'aria-label': 'Shop categories' });
    const draw = () => {
      tabs.replaceChildren(...cats.map((s, i) => h('button.box-tab', { type: 'button', role: 'tab', 'aria-selected': String(i === at), onclick() { at = i; draw(); } },
        h('b', part(s.name)), h('span', fmt.num(s.rows.length)))));
      grid.replaceChildren(...fold(cats[at].rows.map(shopTile), 12, 'items'));
    };
    draw();
    // where this event hands the currency out, by the names of this page's own panels
    const gives = list => list.some(s => s.rows.some(r => r.key === cur?.key));
    const where = [gives(byKind.drop) ? 'Drops' : null, gives(points) ? 'Event points' : null, gives(byKind.reward) ? 'Rewards' : null, gives(byKind.chest) ? 'Treasure' : null].filter(Boolean);
    const earned = where.length ? `Earned in this event (see ${where.join(', ').replace(/, ([^,]*)$/, ' and $1')} below). ` : '';
    const strip = cur ? h('div.xcur',
      cur.icon ? img(cur.icon, '', { w: 40, h: 40, cls: 'ic' }) : null,
      h('div.xcur-t',
        h('p.xcur-l', 'Event currency'),
        h('a.xcur-n', { href: `#/item/${cur.key}` }, cur.name),
        h('p.xcur-d', `${earned}Spend it here: each price is per purchase, and Limit is how many times you can buy it.${mixed ? ' A price in anything else names its currency.' : ''}`)))
      : h('p.why', KIND.shop.why);
    return section('k-shop', 'Event exchange', 'gold', strip, cats.length > 1 ? tabs : null, grid);
  };
  const exchange = byKind.shop.length ? shopShelf() : null;
  const pointsPanel = points.length ? groupPanel('k-points', 'Event points', 'cyan', 'Points rewards',
    'Playing the event\'s battles earns event points. Each reward is given once, when your point total reaches the amount shown under it. Nothing is bought here.', points) : null;

  const secs = [];
  for (const kind of ORDER) if (kind !== 'shop') byKind[kind].forEach((sec, i) => {
    secs.push(section(i ? `k-${kind}-${i}` : `k-${kind}`, sec.name.replace(/^Battle Info\s*›\s*/, ''), KIND[kind].tone,
      h('p.why', h('span.ktag', { 'data-tone': KIND[kind].tone }, KIND[kind].label), ' ', KIND[kind].why),
      list(sec.rows)));
  });
  const nav = [...(exchange ? [['k-shop', 'Event exchange']] : []), ...(pointsPanel ? [['k-points', 'Event points']] : []),
    ...ORDER.filter(x => x !== 'shop' && byKind[x].length).map(x => [`k-${x}`, KIND[x].label])];
  // the fight itself, from the same wiki page (tools/ffbe-team.mjs: data/battles, data/team-events)
  // on the Exvius Offline side: the offline app's own battles, raid rules and score rewards for the same event
  const eo = O.isOffline() ? await O.eventSections(k) : { secs: [], nav: [] };
  // clear-team units the wiki names in shorthand ("Gilgamesh", "WoL", "Zeno_of_the_Beta_Star/JP"): matched here to a unit
  // with its picture (owner, 2026-12-10: "make sure everything has icons"); game.json unitAliases for the shorthand
  const teamUnit = bat?.teams?.some(([, , us]) => us.some(x => !x[1])) ? await teamUnitResolver() : null;
  const rewardRes = bat?.battles?.some(b => /,""[,\]]/.test(JSON.stringify(b))) ? await rewardResolver() : null;
  const fights = fightSections(k, bat, te, ev.title, eo.secs.length > 0, teamUnit, rewardRes, foes);
  const panels = evenPanels([
    eo.secs,
    fights.secs,
    exchange, pointsPanel,
    fromBattles.length ? section('ev-rewards', 'Event rewards', 'gold',
      why(`Everything the battles' missions and clear bonuses give, added up over one clear of each of its ${bat.battles.length} battles.`),
      h('ul.xlist', fold(fromBattles.map(({ r, total: n, where }) => {
        const [name, , kind, id, icon] = r;
        const pic = kind === 'l' ? img(G.cfg.currency.premium.icon, '', { w: 28, h: 28, cls: 'ic' }) : icon ? img(icon, '', kind === 'u' ? { w: 42, h: 28, cls: 'uic' } : { w: 28, h: 28, cls: 'ic' }) : h('span.ph-ic', { 'aria-hidden': 'true' });
        const page = { i: 'item', u: 'unit', v: 'vc' }[kind];
        const label = [pic, h('span', nm(name))];
        return h('li.xrow', page && id ? h('a.ilink', { href: `#/${page}/${id}` }, ...label) : h('span.ilink.dead', ...label),
          h('span.xprice', h('b.num', `×${fmt.num(n)}`), h('span.dim', where.size === bat.battles.length && where.size > 1 ? ' · every battle' : ` · ${[...where].length} battle${where.size > 1 ? 's' : ''}`)));
      }), 15, 'rewards'))) : null,
    secs.length ? secs : exchange || pointsPanel || fromBattles.length ? null : section('none', 'Items', 'steel', h('p.ab-t', 'The wiki page for this event lists no items in a form we can read (often a story event whose rewards are on separate quest pages).')),
    sourcesBlock([{ label: `FFBE Wiki: ${ev.wikiTitle}`, url: ev.url, read: bat || te ? '2026-12-09' : '2026-11-30' }, { label: 'FFBE Wiki: Update Schedule (dates)', url: 'https://exvius.fandom.com/wiki/Update_Schedule', read: '2026-11-30' }],
      'Event items, prices and rates, battles, missions, bosses, strategy and clear teams are read from the wiki page. Dates come from the page or the Update Schedule.')]);
  const jumps = [...eo.nav, ...fights.nav, ...(fromBattles.length ? [['ev-rewards', 'Rewards']] : []), ...nav];
  return h('div.page.entity.even',
    archiveNote(), hero, answers,
    jumps.length ? jumpBar(panels.order([...jumps, ['sources', 'Sources']])) : null,
    panels.rows);
}

/* ---------- an event page's panels in even rows ----------
   Each panel used to take its own width (a lone battle 43% of the page, the wiki's lists half, the sources 86%), which left
   ragged edges and holes (owner, 2026-12-12). Now a row is either one panel over the whole page, or two columns of about
   the same height: two panels, or a tall one beside two small ones. The order stays, except that a partner moves up to its
   row. Phones: one column. */
export function evenPanels(list) {
  const all = list.flat(Infinity).filter(Boolean);
  const n = (el, sel) => el.querySelectorAll(sel).length, len = el => el.textContent.length;
  // a panel's likely height at half width, or 0 when it needs the whole page
  const half = el => {
    const id = el.id, more = 50 * n(el, '.more-btn');
    if (/-battles$/.test(id)) return n(el, '.evbattle') === 1 && !n(el, '.loot') ? 130 + 53 * n(el, '.evmiss > li') + 24 * n(el, '.foe') : 0;
    if (id === 'ev-bosses') { const w = n(el, '.evwave'), b = n(el, '.evboss'); return b <= 6 ? 100 + w * (w > 1 ? 62 : 24) + 66 * b : 0; }
    if (id === 'ev-strategy') { // by the lines its notes take
      if (len(el) >= 700) return 0;
      return [...el.querySelectorAll('li')].reduce((s, li) => s + 7 + 23 * Math.ceil((len(li) - [...li.querySelectorAll('li')].reduce((k, x) => k + len(x), 0)) / 66), 60);
    }
    if (id === 'eo-raid') return len(el) < 700 ? 70 + len(el) / 3 : 0;
    if (id === 'ev-teams') return 90 + 42 * n(el, '.evteams > li:not([hidden])') + more;
    if (id === 'ev-rewards') return n(el, '.xrow') <= 10 ? 110 + 45 * n(el, '.xrow') : 0;
    return id.startsWith('k-') && id !== 'k-shop' && id !== 'k-points' ? 90 + 45 * n(el, '.xrow:not([hidden])') + 28 * n(el, '.xrow:not([hidden]) .evctx') + more : 0;
  };
  const H = new Map(all.map(el => [el, half(el)])), used = new Set(), starts = new Map();
  const close = (x, y) => Math.abs(x - y) <= 110 || Math.max(x, y) / Math.min(x, y) <= 1.25;
  const row = (...cols) => { for (const el of cols.flat()) used.add(el); starts.set(cols.flat().sort((x, y) => all.indexOf(x) - all.indexOf(y))[0], cols); };
  const battles = all.filter(el => /-battles$/.test(el.id) && H.get(el));
  if (battles.length === 2) row([battles[0]], [battles[1]]); // the offline app's battle beside the original's
  for (const a of all) {
    if (!H.get(a) || used.has(a)) continue;
    const rest = all.filter(x => x !== a && H.get(x) && !used.has(x)), ha = H.get(a);
    const b = rest.find(x => close(ha, H.get(x)));
    if (b) { row([a], [b]); continue; }
    trio: for (const x of rest) for (const y of rest) {
      if (x === y) continue;
      if (all.indexOf(x) < all.indexOf(y) && close(ha, H.get(x) + H.get(y) + 12)) { row([a], [x, y]); break trio; }
      if (close(H.get(x), ha + H.get(y) + 12)) { row([a, y], [x]); break trio; }
    }
  }
  const rows = [], col = els => (els.length > 1 ? h('div.evstack', els) : els[0]);
  for (const el of all) {
    if (starts.has(el)) rows.push(h('div.ban-row', starts.get(el).map(col)));
    else if (!used.has(el)) { el.classList.add('wide'); rows.push(el); }
  }
  const at = new Map(rows.flatMap(r => (r.matches('.ban-row') ? [...r.querySelectorAll('.sec')] : [r])).map((el, i) => [el.id, i]));
  return { rows, order: nav => [...nav].sort((a, b) => (at.get(a[0]) ?? 99) - (at.get(b[0]) ?? 99)) };
}

// Battles (energy, waves, missions and their rewards), bosses (with a link to build a team for them), the wiki's
// strategy, and the teams players cleared it with. Each part only when the page has it.
// a battle's tier, from the wiki's short code
const TIER = { BGN: 'Beginner', INT: 'Intermediate', ADV: 'Advanced', PRO: 'Professional', ELT: 'Elite', LGD: 'Legend', EXT: 'Extreme', EASY: 'Easy', NORMAL: 'Normal', HARD: 'Hard', 'VERY HARD': 'Very hard' };
async function teamUnitResolver() {
  const sq = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\/(jp|fr|gl)$/i, '').replace(/[^a-z0-9]/g, '');
  const ui = await load('data/units.json'), byName = new Map();
  for (const [id, r] of Object.entries(ui.rows)) if (!ui.shiftOf?.[id] && !byName.has(sq(r[0]))) byName.set(sq(r[0]), [id, r[7]]);
  const alias = G.cfg.unitAliases || {};
  return name => { const a = alias[name] || alias[String(name).replace(/\/(JP|fr|GL)$/i, '')]; if (a && ui.rows[a]) return [a, ui.rows[a][7]]; return byName.get(sq(name)) || null; };
}
// a battle reward the data could not link (kind '', no picture): found by name among items, units and vision cards,
// ignoring case, spaces, accents, a trailing /JP and an upgrade mark ("Masamune (FFVII REMAKE)+1")
async function rewardResolver() {
  const sq = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\/(jp|fr|gl)$/i, '').replace(/[^a-z0-9+]/g, '');
  const [it, ui, vc] = await Promise.all([load('data/items.json'), load('data/units.json'), load('data/visioncards.json')]);
  const m = new Map();
  const put = (n, v) => { const k = sq(n); if (k && !m.has(k)) m.set(k, v); };
  for (const [k, r] of Object.entries(it?.rows || {})) if (r[4]) put(r[0], ['i', k, r[4]]);
  for (const [k, r] of Object.entries(ui?.rows || {})) if (!ui.shiftOf?.[k] && r[7]) put(r[0], ['u', k, r[7]]);
  for (const [k, r] of Object.entries(vc?.rows || {})) if (r[2]) put(r[0], ['v', k, r[2]]);
  // material units the wiki names by form: "Burst Pot" is Mini Burst Pot at 4★, "King Burst Pot" at 5★; "Tough Door" is
  // Mini Tough Door at 4★ (the unit-specific versions are other units, so they are left alone)
  const fam = new Map(Object.entries(ui?.rows || {}).filter(([, r]) => /^Mini /.test(r[0])).map(([k, r]) => [r[0], [k, r[7]]]));
  const form = name => { const mm = String(name).match(/^(King |Mini )?(\w+) (Pot|Door)$/); if (!mm) return null; const f = fam.get(`Mini ${mm[2]} ${mm[3]}`); if (!f) return null;
    const star = mm[1] === 'Mini ' ? 3 : mm[1] === 'King ' ? 5 : 4; return ['u', `${f[0]}?form=${encodeURIComponent(`${star}★`)}`, f[1]]; };
  return name => m.get(sq(name)) || m.get(sq(String(name).replace(/\s*\+\d+$/, ''))) || form(name) || null;
}
// the wiki's strategy notes: a line starting with two spaces belongs to the one above it. Long ones read in two columns
function strategyList(lines) {
  const top = [];
  for (const l of lines) if (l.startsWith('  ') && top.length) top[top.length - 1][1].push(l.trim()); else top.push([l.trim(), []]);
  return h('ul.evstrat' + (lines.join('').length >= 700 ? '.cols' : ''), top.map(([t, sub]) => h('li', t, sub.length ? h('ul', sub.map(s => h('li', s))) : null)));
}
function fightSections(key, bat, te, title = '', besideApp = false, teamUnit = null, rewardRes = null, foes = null) {
  // who is in a battle and what they drop, from the game's own tables (tools/eo-official.mjs; owner, 2026-12-24)
  const fought = foes?.battles || [], fightOf = i => fought.find(f => f.at === i), loose = fought.filter(f => f.at == null || !bat?.battles?.[f.at]);
  const el = id => G.cfg.elements.find(e => e.id === id) || { id, label: id };
  const reward = ([name, n, kind, id, icon, rar]) => {
    if (!kind && rewardRes) { const f = rewardRes(name); if (f) { [kind, id] = f; icon = icon || f[2]; } } // (a wiki picture already there is kept)
    // kind: i item, u unit, v vision card (each links to its page), l lapis; '' a reward the data has no page for (its
    // picture from the wiki or a sibling item, tools/ffbe-team.mjs icons)
    const pic = kind === 'l' ? img(G.cfg.currency.premium.icon, '', { w: 24, h: 24 }) : icon ? img(icon, '', kind === 'u' ? { w: 42, h: 28 } : kind === 'v' ? { w: 21, h: 28, cls: 'ic' } : { w: 24, h: 24, cls: 'ic' }) : null;
    // an emblem the wiki names by its picture file ("File:Emblem-Battle with the Brawler - Bronze.png") reads as "Emblem: …"
    const label = String(name).replace(/\/JP$/, '').replace(/^File:Emblem-(.*?)\.\w+$/, 'Emblem: $1');
    const text = h('span', rar ? `${rar}★ ` : '', label, n > 1 ? h('b.num', ` ×${fmt.num(n)}`) : '');
    const page = { i: 'item', u: 'unit', v: 'vc' }[kind];
    return page ? h('a.ilink.rw', { href: `#/${page}/${id}` }, pic, text) : h('span.ilink.rw', pic, text);
  };
  // each battle under its own name ("Land Swarming with Omega Spawn Lvl. 1", "… - ELT"), with its tier and difficulty
  // beside it (owner, 2026-12-09). A battle the wiki doesn't name takes the event's name, numbered when there are several.
  const many = (bat?.battles || []).length > 1;
  const battle = (b, i) => h('article.evbattle',
    h('header.evb-h',
      h('h3.evb-n', b.name || (many ? `${title} · Battle ${i + 1}` : title)),
      h('span.evb-tags', b.tier ? pill(TIER[b.tier] || b.tier, b.tier === 'LGD' || b.tier === 'EXT' || b.tier === 'HARD' ? 'red' : b.tier === 'ELT' || b.tier === 'PRO' ? 'violet' : 'cyan') : null,
        !b.tier && b.level ? pill(`Level ${b.level}`, 'cyan') : null,
        b.diff != null ? pill(`Difficulty ${b.diff}`, 'gold') : !b.name && b.label && !/^\d+$/.test(b.label) ? pill(b.label, 'steel') : null)),
    h('p.small', [b.energy && `${b.energy} energy`, b.waves && `${b.waves} battle${b.waves > 1 ? 's' : ''}`, b.gil && `${fmt.num(b.gil)} gil`, b.exp && `${fmt.num(b.exp)} unit EXP`, b.rank && `${fmt.num(b.rank)} rank EXP`].filter(Boolean).join(' · ')),
    b.boss && !fightOf(i) ? h('p.small', h('span.dim', 'Boss: '), b.boss) : null,
    b.missions.length || b.clear.length ? h('ol.evmiss', b.missions.map(([t, r]) => h('li', h('span.evm-t', t), h('span.evm-r', r.length ? r.map(reward) : h('span.dim', 'no reward listed')))),
      b.clear.length ? h('li.evm-note', h('span.evm-t', 'Clear bonus'), h('span.evm-r', b.clear.map(reward))) : null) : null,
    fightOf(i) ? O.fightList(foes, fightOf(i)) : null);
  const els = (res, weak) => Object.entries(res).filter(([, v]) => (weak ? typeof v === 'number' && v < 0 : v === 'null' || v >= 50)).map(([e]) => img(el(e).icon, `${weak ? 'Weak to' : 'Resists'} ${el(e).label}`, { w: 20, h: 20, cls: 'elic' }));
  const boss = b => {
    const weak = els(b.res, true), strong = els(b.res, false);
    return h('li.evboss',
      h('div.evboss-h', h('b', nm(b.name)), b.race ? pill(b.race, 'violet') : null, b.hp ? h('span.small', h('b.num', fmt.compact(b.hp)), ' HP') : null, b.abil.n ? h('span.small.dim', `${b.abil.n} attack${b.abil.n === 1 ? '' : 's'} listed`) : null),
      weak.length || strong.length ? h('div.evboss-d', weak.length ? h('span.small', h('span.dim', 'Weak '), weak) : null, strong.length ? h('span.small', h('span.dim', 'Resists '), strong) : null) : null);
  };
  const foesNote = () => [why(fought.some(f => f.loot.length) ? 'Enemies and drops are from the game\'s own battle tables. Not every enemy appears each time. The percentage is the chance recorded for that item on one enemy; how the game picks between several items is not recorded.' : 'Enemies are from the game\'s own battle tables. Not every enemy appears each time.'),
    fought.some(f => f.only) ? why('Some fights show names only: their level, HP and drops are not on record.') : null];
  const secs = [], nav = [];
  const add = (id, title, label, tone, ...kids) => { secs.push(section(id, title, tone, ...kids)); nav.push([id, label]); };
  if (bat?.battles.length) add('ev-battles', besideApp ? 'Battles in the original game' : 'Battles and missions', besideApp ? 'Original game' : 'Battles', 'gold',
    besideApp ? why('As the original game ran them (Global and Japan), from the FFBE Wiki.') : null,
    fought.length > loose.length ? foesNote() : null, fold(bat.battles.map(battle), 4, 'battles'));
  if (loose.length) add('ev-foes', 'Enemies and drops', 'Enemies', 'red', fought.length > loose.length ? null : foesNote(),
    fold(loose.map(f => h('article.evbattle', h('header.evb-h', h('h3.evb-n', f.name || title)), O.fightList(foes, f))), 4, 'battles'));
  if (te?.groups.length) add('ev-bosses', 'Bosses', 'Bosses', 'red', h('div.evwaves', te.groups.map(g => h('div.evwave', te.groups.length > 1 ? h('h3.sub', g.label) : null, h('ul.evbosses', g.bosses.map(boss))))),
    h('p.evbuild', h('a.btn.sm.gold', { href: `#/team?ev=${key}` }, 'Build a team for this event'), ' ', h('span.small.dim', 'attacks, how it fights and what to bring are in the Team Builder')));
  if (bat?.strategy.length) add('ev-strategy', 'Strategy (from the wiki)', 'Strategy', 'cyan', strategyList(bat.strategy));
  if (bat?.teams.length) add('ev-teams', 'Clear teams (from the wiki)', 'Clear teams', 'green', h('p.why', 'Parties players cleared it with, from the wiki page\'s video table.', bat.teams.some(x => x[2].some(u => u[3])) ? [' ', h('span.evtu-key', { 'aria-hidden': 'true' }), ' A dashed gold outline marks the friend: the unit borrowed from another player for that run.'] : null),
    h('ul.evteams', fold(bat.teams.map(([who, what, units]) => h('li', h('span.evteam-u', units.map(([name, id, icon, friend]) => {
      if (!id && teamUnit) { const m = teamUnit(name); if (m) [id, icon] = m; }
      const pic = icon ? img(icon, name, { w: 42, h: 28 }) : h('span', nm(name));
      return h(id ? 'a.evtu' : 'span.evtu', { href: id ? `#/unit/${id}` : null, title: friend ? `${name} (friend)` : name, class: friend ? 'friend' : null }, pic);
    })), h('span.small', what || 'Battle clear', who ? h('span.dim', ` · ${who}`) : null))), 6, 'teams')));
  return { secs, nav };
}

/* =========================================================
   Shop browser
   ========================================================= */
const TYPE_LABEL = { UNIT: 'Units', ITEM: 'Items', EQUIP: 'Equipment', MATERIA: 'Materia', VISIONCARD: 'Vision Cards', RECIPE: 'Recipes', LAPIS: 'Lapis', KEYITEM: 'Key items' };
export async function shopsView() {
  const list = await shopIndex();
  const st = Object.assign({ kind: null, server: null, type: null, q: '' }, store.get('shops.filter', {}));
  let nShown = 0; // for the filter sheet's "Show N shops"
  const grid = h('div.sgrid'), count = h('p.status-line', { role: 'status' });
  const save = () => store.set('shops.filter', st);
  const apply = () => {
    const hit = near(list, st.q, s => both(s.name));
    const shown = list.filter(s => (!st.kind || (st.kind === 'event' ? s.event : !s.event)) && (!st.server || s.server === st.server)
      && (!st.type || s.types.split(',').includes(st.type)) && hit(s))
      .sort((a, b) => (a.server === b.server ? 0 : a.server === 'GL' ? -1 : 1) || cmp(b.start || '', a.start || '') || b.offers - a.offers);
    count.replaceChildren(`${fmt.num(shown.length)} of ${fmt.num(list.length)} shops`);
    nShown = shown.length;
    grid.replaceChildren(...shown.slice(0, 400).map(s => h('a.scard', { href: `#/shop/${s.id}` },
      s.banner ? bannerImg(s.banner, '') : h('span.scard-ic', itemIcon(s, 56)),
      h('span.scard-b',
        h('span.scard-t', s.banner ? itemIcon(s, 28) : null, h('span', nm(s.name))),
        h('span.ecard-m', `${fmt.num(s.offers)} offers · ${s.types.split(',').map(t => TYPE_LABEL[t] || t).join(', ')}`),
        s.server === 'JP' ? pill('Japan', 'red') : null))));
    if (shown.length > 400) grid.append(h('p.fine', `Showing 400 of ${fmt.num(shown.length)}. Filter or search to narrow it down.`));
    if (!shown.length) grid.append(h('div.empty', h('p', 'No shop matches these filters.')));
  };
  const types = [...new Set(list.flatMap(s => s.types.split(',')).filter(Boolean))];
  const fp = filterSheet([
    { key: 'kind', label: 'Kind', opts: () => [['event', 'Event shops'], ['other', 'Permanent & summon coins']] },
    { key: 'server', label: 'Server', opts: () => [['GL', 'Global'], ['JP', 'Japan']] },
    { key: 'type', label: 'Sells', opts: () => types.map(t => [t, TYPE_LABEL[t] || t]) },
  ], st, () => { save(); apply(); }, () => nShown, { noun: 'shops' });
  const input = h('input.search-in.local', { type: 'search', placeholder: 'Filter shops by currency', 'aria-label': 'Filter shops', enterkeyhint: 'search' });
  input.value = st.q;
  onInput(input, () => { st.q = input.value; save(); apply(); });
  apply();
  return h('div.page',
    h('h1.page-title', 'Shops'),
    why('Every exchange shop in the game data, named by the currency it takes. Event shops show their event banner. Open one for its full stock and prices.'),
    O.isOffline() ? await O.bundlesSection() : null,
    h('div.fbar.fs-bar', input, fp.button), fp.bar, count, grid);
}

/* =========================================================
   Shop page
   ========================================================= */
export async function shopView(key) {
  const [d, idx, shops, vci, ui] = await Promise.all([load(`data/items/${key}.json`), itemIndex(), shopIndex(), load('data/visioncards.json'), load('data/units.json')]);
  // vision cards and units in a shop link to their own pages (matched by name)
  const byName = (ix, ni = 0) => new Map(Object.entries(ix?.rows || {}).map(([id, r]) => [String(r[ni]).toLowerCase(), [id, r]]));
  const vcN = byName(vci), unN = byName(ui);
  // "Tough Door" 903001102 is a form of 903001101: a unit id the list doesn't have falls back to the same unit's other form
  const fam = new Map(); for (const id of Object.keys(ui?.rows || {})) if (!fam.has(id.slice(0, -2))) fam.set(id.slice(0, -2), id);
  const unitFamily = id => { const f = fam.get(String(id).slice(0, -2)); return f ? [f, ui.rows[f]] : null; };
  const otherLink = x => {
    const n = (x.name || '').toLowerCase();
    // a recipe shows the item it crafts (its icon and page), labelled as a recipe (tools/ffbe-items.mjs: crafts)
    if (x.type === 'RECIPE' && x.crafts) return h('a.ilink', { href: `#/item/${x.crafts}` }, itemIcon(R(x.crafts), 28), h('span.xt', 'Recipe'), h('span', nm(x.name)));
    // units and vision cards by their id first (names can carry a suffix: "Trust Moogle (10% ALL)"), then by name
    const byId = (ix, id) => (id && ix?.rows?.[id] ? [id, ix.rows[id]] : null) || (ix === ui && id ? unitFamily(id) : null);
    if (x.type === 'LAPIS') return h('a.ilink', { href: '#/item/lapis' }, img(G.cfg.currency.premium.icon, '', { w: 28, h: 28, cls: 'ic' }), h('span', nm(x.name)));
    if (x.type === 'UNIT' && byId(ui, x.id)) { const [id, r] = byId(ui, x.id); return h('a.ilink', { href: `#/unit/${id}` }, r[7] ? img(r[7], '', { w: 42, h: 28, cls: 'uic' }) : h('span.xt', 'Unit'), h('span', nm(x.name))); }
    if (x.type === 'VISIONCARD' && byId(vci, x.id)) { const [id, r] = byId(vci, x.id); return h('a.ilink', { href: `#/vc/${id}` }, r[2] ? img(r[2], '', { w: 21, h: 28, cls: 'ic vcic' }) : h('span.xt', 'VC'), h('span', nm(x.name))); }
    if (x.type === 'VISIONCARD' && vcN.has(n)) { const [id, r] = vcN.get(n); return h('a.ilink', { href: `#/vc/${id}` }, r[2] ? img(r[2], '', { w: 21, h: 28, cls: 'ic vcic' }) : h('span.xt', 'VC'), h('span', nm(x.name))); }
    if (x.type === 'UNIT' && unN.has(n)) { const [id, r] = unN.get(n); return h('a.ilink', { href: `#/unit/${id}` }, r[7] ? img(r[7], '', { w: 42, h: 28, cls: 'uic' }) : h('span.xt', 'Unit'), h('span', nm(x.name))); }
    // last: the wiki icon of a key item or a material unit with no record of its own (ffbe-items.mjs: icon)
    if (x.icon) return h('span.ilink.dead', img(x.icon, '', { w: 28, h: 28, cls: 'ic' }), h('span', nm(x.name)));
    return null;
  };
  if (!d || !d.use?.exchangesFor?.length) return notFound('shop');
  const s = shops.find(x => x.id === key);
  const ev = s?.event ? await load(`data/events/${s.event}.json`) : null;
  const R = k => (k ? idx.byKey.get(k) : null);
  const offers = d.use.exchangesFor;
  const st = { type: null, q: '' };
  const list = h('ul.xlist');
  const count = h('p.status-line', { role: 'status' });
  const draw = () => {
    const hit = near(offers, st.q, x => both(x.name));
    const shown = offers.filter(x => (!st.type || x.type === st.type) && hit(x))
      .sort((a, b) => (a.server === b.server ? a.price - b.price : a.server === 'GL' ? -1 : 1));
    count.textContent = `${fmt.num(shown.length)} of ${fmt.num(offers.length)} offers`;
    list.replaceChildren(...shown.map(x => h('li.xrow',
      x.key ? h('a.ilink', { href: `#/item/${x.key}` }, itemIcon(R(x.key), 28), h('span', nm(x.name))) : otherLink(x) || h('span.ilink.dead', h('span.xt', TYPE_LABEL[x.type] || x.type), h('span', nm(x.name))),
      h('span.xprice', x.amount > 1 ? h('span', `×${fmt.num(x.amount)} for `) : null, h('b.num', fmt.num(x.price)), x.limit ? h('span.dim', ` limit ${fmt.num(x.limit)}`) : null, x.server === 'JP' ? pill('JP', 'red') : null))));
  };
  const types = [...new Set(offers.map(x => x.type))];
  const chipRow = h('div.chips.static', { role: 'group', 'aria-label': 'Offer type' });
  const chips = () => chipRow.replaceChildren(...types.map(t => h('button.chip', { type: 'button', 'aria-pressed': String(st.type === t), onclick() { st.type = st.type === t ? null : t; chips(); draw(); } },
    `${TYPE_LABEL[t] || t} ${offers.filter(x => x.type === t).length}`)));
  const input = h('input.search-in.local', { type: 'search', placeholder: 'Filter this shop', 'aria-label': 'Filter offers' });
  onInput(input, () => { st.q = input.value; draw(); }, 100);
  chips(); draw();

  const g = d.get || {};
  const earn = [
    g.missionTotal ? `${fmt.num(g.missionTotal)} quest rewards` : null,
    g.eventTotal ? `${fmt.num(g.eventTotal)} events` : null,
    g.exchange?.length ? `${g.exchange.length} other shops` : null,
    g.wiki?.length ? 'wiki-listed places' : null,
  ].filter(Boolean);
  const cheapest = [...offers].sort((a, b) => a.price - b.price)[0];
  return h('div.page.entity.even',
    archiveNote(),
    h('header.bhero.ev', ev?.banner ? bannerImg(ev.banner, `${ev.title} banner`, true) : h('div.shop-ic', itemIcon(R(key), 96)),
      h('div.bhero-info',
        h('p.eyebrow', `Exchange shop · ${d.server === 'JP' ? 'Japan' : 'Global'}`),
        h('h1.name.sm', `${d.name} shop`),
        ev ? h('p', 'Event: ', h('a', { href: `#/event/${ev.key}` }, ev.title), h('span.dim', ` · ${dateRange(ev.start, ev.end)}`)) : h('p.dim', 'Not tied to a single event.'),
        h('p', h('a.ilink', { href: `#/item/${key}` }, itemIcon(R(key), 28), h('span', `How to earn ${d.name}`)), earn.length ? h('span.dim', ` · ${earn.join(' · ')}`) : null))),
    h('div.answers.compact', null,
      quick('Offers', h('b.big', fmt.num(offers.length)), types.map(x => TYPE_LABEL[x] || x).join(', ')),
      cheapest ? quick('Cheapest', h('b.big', fmt.num(cheapest.price)), cheapest.name) : null,
      ev ? quick('Event', `${ev.type || 'Event'}:`, dateRange(ev.start, ev.end)) : null),
    section('stock', 'Stock and prices', 'gold',
      why(`Everything this shop offered for ${d.name}, cheapest first. Tap an entry for its own page.`),
      h('div.fbar.in', input), chipRow, count, list),
    sourcesBlock(d.sources, offers.some(x => x.limit) ? 'Shop stock and prices come from the FFBE Wiki.' : 'Shop stock and prices come from the game data (currency_exchange).'));
}

/* ---------- the item page's "Events" section ---------- */
