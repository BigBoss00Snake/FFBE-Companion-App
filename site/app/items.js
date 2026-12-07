// items.js: the item / equipment / materia browser and the generic item page.
// Data comes from tools/ffbe-items.mjs (index: data/items.json, detail: data/items/<key>.json).
// Hand-written pages (data/curated/*.json) are merged in by the build and drawn on top.
import { G, load, rows, h, img, rich, fmt, odds, store, edgeFade } from './core.js';
import { section, why, pill, mtag, stamp, quick, fold, jumpBar, favButton, sourcesBlock, archiveNote, notFound, remember, unitTile, filterPanel } from './views.js';
import { itemEventsSection, eventArt, eventIndex, shopIndex, bannerImg } from './events.js';
import * as O from './offline.js';

const cfg = () => G.cfg;
const KIND_LABEL = { item: 'Items', equip: 'Equipment', materia: 'Materia', currency: 'Shop currencies' };
const CAT_TONE = {
  'Summon ticket': 'nv', 'Coin & token': 'gold', Ticket: 'gold', Key: 'cyan', 'Awakening material': 'violet', 'Crafting material': 'green',
  Consumable: 'red', Weapon: 'red', Armor: 'blue', Accessory: 'cyan', Materia: 'green', Other: 'steel',
};

let indexP;
export function itemIndex() {
  return (indexP ??= load('data/items.json').then(ix => {
    const list = rows(ix);
    const byKey = new Map(list.map(r => [r.key = r.id, r]));
    return { list, byKey, built: ix?.built };
  }));
}

/* ---------- icons: the game's own art, or a tinted crystal when the wiki had none ---------- */
export function itemIcon(r, size = 40) {
  if (r?.icon) return img(r.icon, '', { w: size, h: size, cls: 'ic' });
  return h('span.ph-ic', { 'data-tone': CAT_TONE[r?.category] || 'steel', style: { width: `${size}px`, height: `${size}px` }, 'aria-hidden': 'true' });
}
function itemLink(r, fallbackName, extra) {
  if (!r) return h('span.ilink.dead', h('span.ph-ic', { 'data-tone': 'steel', 'aria-hidden': 'true' }), h('span', fallbackName), extra || null);
  return h('a.ilink', { href: `#/item/${r.key}` }, itemIcon(r, 28), h('span', r.name), extra || null);
}
const serverPill = s => (s === 'JP' ? pill('JP only', 'red', { title: 'Only released on the Japanese server' }) : null);

/* =========================================================
   Browser: ~12k entries, filtered client-side, drawn in batches
   ========================================================= */
export async function itemsView() {
  const { list } = await itemIndex();
  const off = O.isOffline(), reach = off ? await O.offlineReach() : null;
  const st = Object.assign({ kind: null, cat: null, server: null, has: null, eo: null, q: '', sort: 'name' }, store.get('items.filter', {}));
  const EO = { yes: 'Offline shop, summon or reward', no: 'No offline-only source' };
  const grid = h('div.igrid');
  const count = h('p.status-line', { role: 'status' });
  const sentinel = h('div.sentinel', { 'aria-hidden': 'true' });
  let shown = [], drawn = 0;
  const BATCH = 96;

  const save = () => store.set('items.filter', st);
  const norm = s => s.toLowerCase().normalize('NFKD');
  const HAS = { x: 'Exchangeable', c: 'Shop currency', v: 'From events', r: 'Known drop rate', q: 'Quest reward', k: 'Craftable', t: 'Trust reward', w: 'Wiki sources' };

  const apply = () => {
    const q = norm(st.q.trim());
    shown = list.filter(r => (!st.kind || r.kind === st.kind) && (!st.cat || r.category === st.cat) && (!st.server || r.server === st.server)
      && (!st.has || r.flags.includes(st.has)) && (!off || !st.eo || reach.items.has(r.key) === (st.eo === 'yes')) && (!q || norm(r.name).includes(q) || norm(r.type).includes(q)));
    const gl = (a, b) => (a.server === b.server ? 0 : a.server === 'GL' ? -1 : 1); // Global entries first: they have English names
    shown.sort(st.sort === 'cat' ? (a, b) => gl(a, b) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name) : (a, b) => gl(a, b) || a.name.localeCompare(b.name));
    grid.replaceChildren();
    drawn = 0;
    more();
    const bits = [st.kind && KIND_LABEL[st.kind], st.cat, st.server === 'JP' ? 'JP only' : st.server === 'GL' ? 'Global' : null, st.has && HAS[st.has], off && st.eo && EO[st.eo], st.q && `"${st.q}"`].filter(Boolean);
    count.replaceChildren(...[`${fmt.num(shown.length)} of ${fmt.num(list.length)}`, bits.length ? h('span.dim', ` · ${bits.join(' · ')}`) : null,
      bits.length ? h('button.linkbtn', { type: 'button', onclick() { Object.assign(st, { kind: null, cat: null, server: null, has: null, eo: null, q: '' }); input.value = ''; save(); fp.redraw(); apply(); } }, 'Clear') : null].filter(Boolean));
    if (!shown.length) grid.append(h('div.empty', h('p', 'Nothing matches these filters.'), h('p.dim', 'Clear a filter or try a shorter search.')));
  };
  const more = () => {
    const next = shown.slice(drawn, drawn + BATCH);
    drawn += next.length;
    grid.append(...next.map(r => h('a.itile', { href: `#/item/${r.key}`, 'data-tone': CAT_TONE[r.category] || 'steel' },
      itemIcon(r, 44),
      h('span.itile-n', r.name),
      h('span.itile-m', r.category, r.server === 'JP' ? h('b.jp', ' JP') : null, off && reach.items.has(r.key) ? h('b.eo', ' EO') : null))));
  };
  new IntersectionObserver(es => { if (es[0].isIntersecting && drawn < shown.length) more(); }, { rootMargin: '1200px' }).observe(sentinel);

  const counts = key => list.reduce((m, r) => (m[r[key]] = (m[r[key]] || 0) + 1, m), {});
  const catsFor = kind => [...new Set(list.filter(r => !kind || r.kind === kind).map(r => r.category))].sort();
  const kindCounts = counts('kind');
  const fp = filterPanel([
    { key: 'kind', label: 'Kind', opts: () => Object.keys(KIND_LABEL).filter(k => kindCounts[k]).map(k => [k, `${KIND_LABEL[k]} ${fmt.compact(kindCounts[k])}`]) },
    { key: 'cat', label: 'Category', opts: () => catsFor(st.kind).map(c => [c, c]) },
    { key: 'server', label: 'Server', opts: () => [['GL', 'Global'], ['JP', 'JP only']] },
    { key: 'has', label: 'Has', opts: () => Object.entries(HAS) },
    ...(off ? [{ key: 'eo', label: 'In Exvius Offline', opts: () => Object.entries(EO) }] : []),
  ], st, key => {
    if (key === 'kind' && st.cat && !catsFor(st.kind).includes(st.cat)) st.cat = null;
    fp.redraw(); save(); apply();
  }, { cap: 14 });

  const input = h('input.search-in.local', { type: 'search', placeholder: 'Filter by name or type', 'aria-label': 'Filter items', value: st.q, enterkeyhint: 'search' });
  input.value = st.q;
  let t;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { st.q = input.value; save(); apply(); }, 120); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
  const sort = h('select.sel', { 'aria-label': 'Sort', onchange(e) { st.sort = e.target.value; save(); apply(); } },
    h('option', { value: 'name' }, 'Name A–Z'), h('option', { value: 'cat' }, 'Category'));
  sort.value = st.sort;

  apply();

  return h('div.page',
    h('h1.page-title', 'Items, equipment & materia'),
    why(off ? 'Every item, with how to get it in Exvius Offline: its shops, summons, explorations, treasure chests, Clash of Wills, login rewards, and the quests and Vortex events it keeps. EO marks items with an offline shop, summon or reward.' : 'Every item in the Global and Japanese game data. Tap one for where to get it, the exchange prices, quest rewards, crafting, and any drop rate that was actually published.'),
    h('div.fbar', input, sort),
    fp.el, count, grid, sentinel,
    h('p.fine', 'From the aEnigmatic/ffbe (Global) and ffbe-jp (Japan) datamines plus the FFBE Wiki.'));
}

/* =========================================================
   Item page
   ========================================================= */
export async function itemView(key) {
  const [d, idx, events, ui] = await Promise.all([load(`data/items/${key}.json`), itemIndex(), load('data/events.json'), load('data/units.json')]);
  if (!d) return notFound('item');
  remember(`item:${key}`);
  const R = k => (k ? idx.byKey.get(k) : null);
  const me = R(key);
  const off = O.isOffline();
  // Offline mode shows only how to get it in Exvius Offline
  const g = off ? await O.offlineGet(d.get || {}) : d.get || {}, u = d.use || {};
  const unitsIdx = rows(ui);

  /* hero */
  const hero = h('header.hero.item', { 'data-tone': CAT_TONE[d.category] || 'steel' },
    h('div.hero-stage.item', h('div.hero-glow', { 'aria-hidden': 'true' }), me?.icon ? img(me.icon, d.name, { cls: 'item-ic', w: 69, h: 69, eager: true }) : itemIcon(me, 96)),
    h('div.hero-info',
      h('p.eyebrow', [d.category, d.type && d.type !== d.category ? d.type : null, d.equip?.rarity ? `${d.equip.rarity}★` : null].filter(Boolean).join(' · ')),
      h('h1.name', d.name),
      d.nameJp ? h('p.dim', { lang: 'ja' }, d.nameJp) : null,
      h('div.chips.static', serverPill(d.server), d.equip?.twoHanded ? pill('Two-handed', 'steel') : null,
        d.materia?.unique ? pill('Unique', 'steel') : null, d.priceSell ? pill(`Sells for ${fmt.num(d.priceSell)} Gil`, 'steel', { icon: cfg().currency.soft.icon }) : null),
      d.desc ? h('blockquote.desc', d.desc) : null,
      d.effects?.length ? h('ul.effects', d.effects.map(e => h('li', rich(e)))) : null,
      // what each granted skill does (the line above only names it)
      d.grants?.length ? h('div.grants', d.grants.map(g => h('div.grant',
        h('p.ab-h', h('span.ab-n', g.name), pill(g.type, g.type === 'Passive' ? 'steel' : g.type === 'Magic' ? 'violet' : 'cyan'), g.mp ? h('span.dim', ` · ${g.mp} MP`) : null,
          g.from === 'wiki' ? h('span.inf', { title: 'The game data has no English text for this effect: the wording is from the wiki' }, 'Wiki text') : null),
        g.effects.length ? h('ul.effects', g.effects.map(e => h('li', rich(e)))) : h('p.dim', 'Its effect text is not in the game data or on the wiki.')))) : null,
      d.equip ? equipStats(d.equip) : null,
      d.server === 'JP' ? h('p.fine', 'Japan-only entry: the datamine has no English name, so it is shown as in the game.') : null),
    favButton('item', key, d.name));

  /* quick answers */
  const cheapest = [...(g.exchange || [])].sort((a, b) => a.price - b.price)[0];
  const answers = h('div.answers', { role: 'list' },
    quick('Ways to get', h('b.big', String(countWays(g))), waysLine(g)),
    cheapest ? quick('Cheapest exchange', h('b.big', fmt.num(cheapest.price)), `${cheapest.shopName}${cheapest.amount > 1 ? ` · ×${cheapest.amount}` : ''}`) : null,
    g.rates?.length ? quick('Best published rate', h('b.big', `${Math.max(...g.rates.map(r => r.pct))}%`), g.rates.find(r => r.pct === Math.max(...g.rates.map(x => x.pct)))?.page) : quick('Drop rate', 'Not published', 'FFBE never showed most drop rates'),
    u.exchangesFor?.length ? quick('Exchanges for', h('b.big', fmt.num(u.exchangesFor.length)), 'things in its shop') : null,
    u.awakenTotal ? quick('Used to awaken', h('b.big', fmt.num(u.awakenTotal)), 'unit steps') : null);

  /* how-to-get sections, in order of how useful the numbers are */
  const secs = [];
  if (O.isOffline()) secs.push(await O.itemSection(key, d.name));
  if (d.curated && !off) secs.push(...curatedSections(d.curated, events, unitsIdx));
  if (g.exchange?.length) {
    // each shop with its event banner (or its currency), linked to the shop page
    const shops = new Map((await shopIndex()).map(s => [s.id, s]));
    const evIdx = new Map((await eventIndex()).map(e => [e.id, e]));
    secs.push(section('exchange', 'Exchange', 'gold',
      why('The exchange shops that sold this, newest first. Tap a shop for its full stock; the price is in that shop\'s currency, per purchase.'),
      h('ul.evlist', fold([...g.exchange].sort((a, b) => (a.server === b.server ? (shops.get(b.shop)?.start || '').localeCompare(shops.get(a.shop)?.start || '') || a.price - b.price : a.server === 'GL' ? -1 : 1)).map(x => {
        const s = shops.get(x.shop);
        const ev = s?.event ? evIdx.get(s.event) : null;
        const href = s ? `#/shop/${x.shop}` : null;
        return h('li.evitem.shoprow',
          h(href ? 'a.evban' : 'span.evban', href ? { href, 'aria-hidden': 'true', tabindex: '-1' } : {},
            s?.banner ? bannerImg(s.banner, '') : h('span.ban.ban-ph.curplate', itemIcon(R(x.shop), 48), h('span.bp-s', `${x.shopName} shop`))),
          h('div.evbody',
            href ? h('a.get-t', { href }, `${x.shopName} shop`) : h('span.get-t', `${x.shopName} shop`),
            h('p.get-m', [ev ? ev.title : s ? 'Not tied to a single event' : null, ev?.start ? fmt.date(ev.start, true) : null, x.server === 'JP' ? 'Japan' : null].filter(Boolean).join(' · ')),
            h('div.pills', h('span.pill.costpill', { 'data-tone': 'gold' }, itemIcon(R(x.shop), 18), h('b', fmt.num(x.price)), ` ${x.shopName}`), x.amount > 1 ? pill(`gives ×${fmt.num(x.amount)}`, 'steel') : null,
              R(x.shop) ? h('a.linkbtn', { href: `#/item/${x.shop}` }, `How to earn ${x.shopName}`) : null)));
      }), 8, 'shops'))));
  }
  await eventArt();
  const evSec = itemEventsSection(g);
  if (evSec) secs.push(evSec);
  if (g.rates?.length) secs.push(section('rates', 'Published drop rates', 'nv',
    why('Rates the game listed in an event\'s reward table. Each row is one draw or chest; "in 10" is the chance of at least one over 10 tries.'),
    h('div.tbl-wrap', h('table.tbl.ratetbl', h('caption.sr', 'Published rates'),
      h('thead', h('tr', h('th', { scope: 'col' }, 'Where'), h('th', { scope: 'col' }, 'Amount'), h('th', { scope: 'col' }, 'Rate'), h('th', { scope: 'col' }, 'In 10'))),
      h('tbody', g.rates.map(r => h('tr',
        h('th', { scope: 'row' }, h('span.rt-p', r.page), r.section || r.context ? h('span.rt-c', [r.section, r.context].filter(Boolean).join(' · ')) : null),
        h('td', `×${fmt.num(r.amount)}`), h('td.best', `${r.pct}%`), h('td', fmt.pct(odds.atLeastOne(r.pct / 100, 10))))))))));
  if (g.missions?.length) secs.push(section('quests', 'Quest rewards', 'cyan',
    why(`Fixed rewards for clearing a quest or one of its missions, Global quests first. ${g.missionTotal > g.missions.length ? `Showing ${g.missions.length} of ${fmt.num(g.missionTotal)} (${fmt.num(g.missionTotalGl ?? 0)} on Global).` : ''}`),
    h('ul.qlist', fold(g.missions.map(m => h('li.qrow',
      h('span.q-t', m.quest, m.server === 'JP' ? pill('JP', 'red') : null),
      h('span.q-w', m.where),
      h('span.q-h', m.how, m.cost ? h('span.dim', ` · ${m.cost}`) : null),
      h('b.q-n', `×${fmt.num(m.n)}`))), 10, 'quest rewards'))));
  if (g.recipes?.length) secs.push(section('craft', 'Crafting', 'violet',
    g.recipes.map(r => h('div.recipe',
      h('p.ab-h', itemLink(R(r.book), r.bookName), r.count > 1 ? pill(`makes ×${r.count}`, 'violet') : null, r.time ? h('span.dim', ` ${fmtTime(r.time)}`) : null),
      h('div.mats', r.mats.map(m => itemLink(R(m.key), m.name, h('b.mat-n', ` ×${fmt.num(m.n)}`)))),
      r.from ? h('p.dim', `Recipe from: ${r.from}`) : null))));
  if (g.trust?.length) secs.push(section('trust', 'Trust rewards', 'green',
    why('Earned by maxing a unit\'s trust (TMR) or super trust (STMR).'),
    h('ul.names', g.trust.map(t => { const own = unitsIdx.find(x => x.id === String(t.uid)); return h('li', own ? h('a', { href: `#/unit/${own.id}` }, t.unit) : t.unit, h('span.dim', ` · ${t.kind}`)); }))));
  if (g.wiki?.length) secs.push(section('wiki', 'Other sources (wiki)', 'steel',
    stamp('FFBE Wiki "How to obtain" · drop rates not published by the game', '2026-11-30'),
    g.wiki.map(grp => h('div.wgrp', h('h3.sub', grp.group),
      grp.lines.length ? h('ul.wl', fold(grp.lines.map(l => h('li', l)), 10, 'places')) : null,
      grp.table ? h('div.tbl-wrap', h('table.tbl.wtbl', grp.table.head ? h('thead', h('tr', grp.table.head.map(c => h('th', { scope: 'col' }, c)))) : null,
        h('tbody', grp.table.rows.map(r => h('tr', r.map(c => h('td', c))))))) : null))));
  if (!secs.length) secs.push(section('none', 'How to get', 'steel', h('p.ab-t', 'No source is recorded for this entry in the datamine or the wiki. It may have come from a bundle, a login reward, or content that was never released on this server.')));
  if (off && g.missions?.length) secs.find(x => x.id === 'quests')?.querySelector('.why')?.prepend('The offline app keeps every quest. ');

  /* used for */
  const uses = [];
  if (u.exchangesFor?.length) uses.push(section('buys', `What it buys (${u.exchangesFor.length})`, 'gold',
    h('p.why', 'This is a shop currency. Everything its shop offered, cheapest first. ', h('a', { href: `#/shop/${key}` }, 'Open the shop page')),
    h('ul.xlist', fold([...u.exchangesFor].sort((a, b) => (a.server === b.server ? a.price - b.price : a.server === 'GL' ? -1 : 1)).map(x => h('li.xrow',
      x.key ? itemLink(R(x.key), x.name) : h('span.ilink.dead', h('span.xt', x.type === 'UNIT' ? 'Unit' : x.type === 'VISIONCARD' ? 'Vision Card' : x.type.toLowerCase()), h('span', x.name)),
      h('span.xprice', h('b.num', fmt.num(x.price)), x.amount > 1 ? ` · ×${fmt.num(x.amount)}` : ''), x.server === 'JP' ? pill('JP', 'red') : null)), 15, 'offers'))));
  if (u.awaken?.length) uses.push(section('awaken', 'Awakening', 'violet',
    why(`Units that need it to awaken. ${u.awakenTotal > u.awaken.length ? `Showing ${u.awaken.length} of ${fmt.num(u.awakenTotal)}.` : ''}`),
    h('ul.qlist', fold(u.awaken.map(a => { const own = unitsIdx.find(x => x.id === String(a.uid)); return h('li.qrow', h('span.q-t', own ? h('a', { href: `#/unit/${own.id}` }, a.unit) : a.unit), h('span.q-h', a.from), h('b.q-n', `×${fmt.num(a.n)}`)); }), 10, 'units'))));
  if (u.craftInto?.length) uses.push(section('crafts', `Crafting material for (${u.craftTotal})`, 'green',
    h('div.mats', fold(u.craftInto.map(c => itemLink(R(c.key), c.name, h('b.mat-n', ` ×${c.n}`))), 24, 'recipes'))));

  const nav = [['exchange', 'Exchange'], ['events', 'Events'], ['rates', 'Rates'], ['quests', 'Quests'], ['craft', 'Craft'], ['trust', 'Trust'], ['wiki', 'Wiki'], ['buys', 'Buys'], ['awaken', 'Awaken'], ['crafts', 'Used in'], ['sources', 'Sources']]
    .filter(([id]) => [...secs, ...uses].some(s => s.id === id) || id === 'sources');
  if (off) nav.unshift(['eo-src', 'Offline']);
  else if (d.curated) nav.unshift(['get', 'Events']);
  return h('div.page.entity.item-page',
    archiveNote(), hero, answers, jumpBar(nav),
    h('div.cols',
      h('div.col-main', secs),
      h('aside.col-side', uses.length ? uses : section('use', 'Used for', 'steel', h('p.dim', 'Nothing in the data uses it as a material or currency.')))),
    h('div.cols-end', sourcesBlock(d.sources, 'Exact numbers come from the game data. The wiki adds places such as chests and monster drops, without rates.')));
}

function countWays(g) {
  return (g.exchange?.length || 0) + (g.eventTotal || 0) + (g.missionTotal || 0) + (g.recipes?.length || 0) + (g.trust?.length || 0) + (g.rates?.length || 0) + (g.wiki?.reduce((s, x) => s + x.lines.length + (x.table?.rows.length || 0), 0) || 0);
}
function waysLine(g) {
  return [g.exchange?.length && `${g.exchange.length} shop${g.exchange.length > 1 ? 's' : ''}`, g.missionTotal && `${fmt.num(g.missionTotal)} quest reward${g.missionTotal > 1 ? 's' : ''}`,
    g.eventTotal && `${fmt.num(g.eventTotal)} event${g.eventTotal > 1 ? 's' : ''}`, g.recipes?.length && 'craftable', g.trust?.length && 'trust reward', g.wiki?.length && 'wiki places'].filter(Boolean).join(' · ') || 'none recorded';
}
function fmtTime(s) {
  if (s >= 3600) return `${Math.round(s / 360) / 10} h`;
  if (s >= 60) return `${Math.round(s / 60)} min`;
  return `${s} s`;
}
function equipStats(e) {
  const st = e.stats || {};
  const main = ['HP', 'MP', 'ATK', 'DEF', 'MAG', 'SPR'].filter(k => st[k]);
  const extra = [];
  const pairs = (o, label) => o && Object.entries(o).forEach(([k, v]) => extra.push(`${label} ${k} ${v}%`));
  pairs(st.element_resist, 'Resist'); pairs(st.status_resist, 'Resist'); pairs(st.status_inflict, 'Inflict');
  if (st.element_inflict) extra.push(`Element: ${[].concat(st.element_inflict).join(', ')}`);
  if (e.variance) extra.push(`Damage range ${Math.round(e.variance[0] * 100)}%–${Math.round(e.variance[1] * 100)}%`);
  if (e.accuracy) extra.push(`Accuracy +${e.accuracy}%`);
  if (e.requirements) extra.push(`Requires: ${[].concat(e.requirements).join(' ')}`);
  return h('div.estats', main.map(k => h('span.es', h('span.es-k', k), h('b', `+${st[k]}`))), extra.length ? h('p.dim', extra.join(' · ')) : null);
}

/* ---------- the hand-written overlay (event rewards with running totals) ---------- */
function curatedSections(it, events, units) {
  const per = it.uses?.[0]?.n || 1;
  const src = (it.howToGet || []).map(g => ({ ...g, ev: g.event ? events?.[g.event] : null, total: g.times ? g.amount * g.times : null }));
  const dated = [...src].sort((a, b) => ((a.ev?.start || '9999') < (b.ev?.start || '9999') ? -1 : 1));
  let running = 0;
  dated.forEach(g => { if (g.total && g.ev?.start) { running += g.total; g.running = running; } });
  const known = src.reduce((s, g) => s + (g.total || 0), 0);
  const row = g => h('li.get',
    h('div.get-head', mtag(g.method), g.listedOnly ? h('span.inf', 'Amount not recorded') : null),
    g.ev?.art ? h('span.get-art', img(g.ev.art, '', { w: 640, h: 240 })) : null,
    h('div.get-body',
      g.ev ? h('a.get-t', { href: `#/event/${g.event}` }, g.ev.name) : h('span.get-t', g.label),
      g.ev ? h('p.get-m', [g.ev.kind, g.ev.server, g.ev.start ? `${fmt.date(g.ev.start, true)}${g.ev.end ? ' – ' + fmt.date(g.ev.end, true) : ''}` : null].filter(Boolean).join(' · ')) : null,
      h('div.pills',
        g.amount ? pill(g.times ? `×${fmt.num(g.amount)} · ${g.times} time${g.times > 1 ? 's' : ''}` : `×${fmt.num(g.amount)} each`, 'gold') : null,
        g.total ? pill(`= ${fmt.num(g.total)}`, 'cyan') : null,
        g.total && it.uses?.[0]?.short ? pill(`${(g.total / per).toFixed(g.total % per ? 1 : 0)} × ${it.uses[0].short}`, 'steel') : null,
        g.cost ? pill(`${fmt.num(g.cost.n)} ${g.cost.currency}`, 'steel', { icon: g.cost.icon }) : null,
        g.method === 'shop' && g.limit == null && g.cost ? pill('No limit', 'green') : null),
      h('p.get-x', rich(g.text)),
      g.running ? h('p.running', 'Running total by then: ', h('b.num', fmt.num(g.running))) : null));
  const out = [section('get', 'Event rewards, by date', 'nv',
    it.provenance ? stamp(it.provenance.text, it.provenance.read) : null,
    why(`Hand-checked event and ranking rewards (these aren't in the quest data). Recorded total: ${fmt.num(known)}${it.uses?.[0]?.short ? `, about ${Math.floor(known / per)} × ${it.uses[0].short}` : ''}. Unlimited shops and unrecorded amounts are left out of the running total.`),
    h('ul.gets', dated.map(row)))];
  if (it.uses?.length) out.push(section('nvplus', 'What it does', 'cyan',
    it.uses.map(x => h('div.use', h('p.ab-h', h('span.ab-n', x.label), pill(`×${x.n}`, 'gold')), h('p.ab-t', rich(x.text)))),
    it.usedBy ? [h('h3.sub', 'Units with a page here'), h('div.start-row', it.usedBy.units.map(id => units.find(x => x.id === id)).filter(Boolean).map(unitTile))] : null));
  if (it.jpNote) out.push(section('jp', it.jpNote.title, 'red', h('p.ab-t', it.jpNote.text)));
  return out;
}
