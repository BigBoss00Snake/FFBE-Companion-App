// bestiary.js: every enemy of the game (#/bestiary) and one enemy's page (#/enemy/<species>): what it is, what it is weak to,
// what it drops and where it is met (owner, 2026-12-24). Also "Dropped by" for item pages. Data: tools/ffbe-bestiary.mjs.
import { near } from './search-index.js';
import { G, load, rows, h, img, fmt, store, cmp, endless, onInput, once, gameDesc } from './core.js';
import { section, why, pill, quick, fold, jumpBar, sourcesBlock, notFound, filterSheet } from './views.js';
import { elIcon, elLabel } from './units.js';
import { isOffline, HOW, span, bigNum, eoHref, eoPic } from './offline.js';
import { descBucket, groupFile } from './i18n-key.js';
import { norm } from './itemfx.js';
import { nm, both, LANG } from './i18n.js';

const list = once(() => load('data/bestiary.json').then(d => (d ? { races: d.races, all: ((by) => d.order.map(id => by.get(id)))(new Map(rows(d).map(r => [r.id, r]))) } : null)));
export const enemyPic = (id, has, n = 40) => (has ? img(`assets/monsters/${id}.webp`, '', { w: n, h: n, cls: 'ic foe-ic' }) : h('span.ph-ic.foe-ic', { 'aria-hidden': 'true' }));
const most = v => [v].flat().at(-1) || 0, least = v => [v].flat()[0] || 0;
const elements = () => (G.cfg.elements || []).map(e => e.id);
export const elPic = (e, n = 16) => (elIcon(e) ? img(elIcon(e), elLabel(e), { w: n, h: n }) : elLabel(e));

export async function bestiaryView() {
  const D = await list();
  if (!D) return h('div.page', h('h1.page-title', 'Bestiary'), h('div.empty', h('p', 'The enemy list could not be loaded.')));
  // the offline app adds fights of its own: enemies met only there are left out on the Official side
  const all = D.all.filter(m => isOffline() || !m.eo), st = Object.assign({ boss: null, race: null, weak: null, met: null, q: '', sort: 'book' }, store.get('bestiary.filter', {}));
  const grid = h('div.igrid.bstgrid'), count = h('p.status-line', { role: 'status' }), sentinel = h('div.sentinel', { 'aria-hidden': 'true' }), tabs = h('div.itabs', { role: 'group', 'aria-label': 'Kind of enemy' });
  const text = new Map(all.map(m => [m, norm(`${both(m.name)} ${m.nameJp || ''} ${m.also}`)])), kinds = [[null, 'All', all.length], ['1', 'Bosses', all.filter(m => m.boss).length], ['0', 'Regular enemies', all.filter(m => !m.boss).length]];
  const SORT = { book: null, name: (a, b) => cmp(a.name, b.name), hp: (a, b) => most(b.hp) - most(a.hp), places: (a, b) => b.places - a.places };
  let shown = [], drawn = 0;
  const save = () => store.set('bestiary.filter', st);
  const more = () => {
    const next = shown.slice(drawn, drawn + 80); drawn += next.length;
    grid.append(...next.map(m => h('a.itile.bst', { href: `#/enemy/${m.id}`, 'data-tone': m.boss ? 'red' : 'steel' }, enemyPic(m.id, m.pic, 44), h('span.itile-n', nm(m.name)),
      h('span.itile-m', [m.races.map(i => D.races[i]).join(', ') || null, m.lv ? `Lv ${span(m.lv)}` : null].filter(Boolean).map((x, i) => [i ? ' · ' : '', h('span', x)])))));
  };
  const recheck = endless(sentinel, () => drawn < shown.length && (more(), true));
  const apply = () => {
    const q = norm(st.q).split(' ').filter(Boolean);
    const pass = m => (st.boss == null || String(m.boss) === st.boss) && (st.race == null || m.races.includes(+st.race)) && (!st.weak?.length || st.weak.every(e => m.weak.includes(e))) && (!st.met || (st.met === 'drops' ? m.drops : m.places));
    shown = all.filter(m => pass(m) && q.every(w => text.get(m).includes(w)));
    if (q.length && !shown.length) shown = all.filter(pass).filter(near(all, st.q, m => text.get(m))); // misspelt, or spaced another way
    if (SORT[st.sort]) shown.sort(SORT[st.sort]);
    else if (q.length) { const nq = norm(st.q), rank = m => { const n = norm(nm(m.name)); return n === nq ? 0 : n.startsWith(nq) ? 1 : 2; }; shown.sort((a, b) => rank(a) - rank(b)); }
    grid.replaceChildren(); drawn = 0; more(); recheck();
    count.replaceChildren(...[`${fmt.num(shown.length)} of ${fmt.num(all.length)} enemies`, st.q ? h('span.dim', ` · matching "${st.q}"`) : null].filter(Boolean));
    if (!shown.length) grid.append(h('div.empty', h('p', 'No enemy matches.'), h('p.dim', 'Clear a filter or try a shorter search.')));
    tabs.replaceChildren(...kinds.map(([k, l, n]) => h('button.itab', { type: 'button', 'aria-pressed': String((st.boss ?? null) === k), onclick() { st.boss = k; save(); apply(); } }, h('b', l), h('span', fmt.num(n)))));
  };
  const fp = filterSheet([{ title: 'Enemy', groups: [
    { key: 'race', label: 'Race', opts: () => D.races.map((r, i) => [String(i), r]) },
    { key: 'weak', label: 'Weak to', multi: true, opts: () => elements().map(e => [e, elLabel(e)]) },
    { key: 'met', label: 'Shows', opts: () => [['places', 'Has a known place'], ['drops', 'Drops something']] }] }], st, () => { save(); apply(); }, () => shown.length, { noun: 'enemies' });
  const input = h('input.search-in.local', { type: 'search', placeholder: 'Enemy name: Cactuar, Behemoth, Ultima Weapon…', 'aria-label': 'Search enemies by name', value: st.q, enterkeyhint: 'search' });
  onInput(input, () => { st.q = input.value; save(); apply(); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
  const sort = h('select.sel', { 'aria-label': 'Sort', onchange(e) { st.sort = e.target.value; save(); apply(); } }, [['book', 'Bestiary order'], ['name', 'Name A–Z'], ['hp', 'Most HP'], ['places', 'Met in most places']].map(([v, l]) => h('option', { value: v }, l)));
  sort.value = st.sort in SORT ? st.sort : 'book';
  apply();
  return h('div.page', h('h1.page-title', 'Bestiary'),
    why('Every enemy in the game: its weak points, what it drops and where to find it. Tap one for its page.'),
    tabs, h('div.fbar.fs-bar', input, fp.button, sort), fp.bar, count, grid, sentinel);
}

/* ---------- one enemy ---------- */
export async function enemyView(id) {
  const d = (await load(groupFile('bestiary', id)))?.[id];
  if (!d) return notFound('enemy');
  const off = isOffline(), at = d.at.filter(a => off || !a[7]), drops = d.drops.filter(x => off || !x.o);
  const weak = elements().filter(e => d.res[e] < 0), strong = elements().filter(e => d.res[e] > 0);
  // its own size on the stage, small ones a little larger: never blown up more than twice
  const [w, t] = d.idle || [96, 96], k = Math.min(2, 260 / w, 240 / t);
  const pic = d.idle ? img(`assets/monsters/idle/${id}.webp`, d.name, { cls: 'foe-idle', w: Math.round(w * k), h: Math.round(t * k), eager: true }) : enemyPic(id, d.pic, 96);
  const hero = h('header.hero.item.foe-hero', { 'data-tone': d.boss ? 'red' : 'steel' },
    h('div.hero-stage.item', h('div.hero-glow', { 'aria-hidden': 'true' }), pic),
    h('div.hero-info',
      h('p.eyebrow', d.races.length ? d.races.map((r, i) => [i ? ' · ' : '', h('span', r)]) : 'Enemy'),
      h('h1.name', nm(d.name)),
      d.nameJp && d.nameJp !== d.name && LANG !== 'ja' ? h('p.dim', h('span', 'Japanese name:'), ' ', h('span', { lang: 'ja' }, d.nameJp), d.own ? [' · ', h('span', 'our own translation')] : null) : null,
      d.boss ? h('div.chips.static', pill('Boss', 'red')) : null,
      d.desc ? gameDesc('blockquote.desc', `b${id}`, d.desc) : null,
      d.also.length ? h('p.small', h('span.dim', 'Also met as:'), ' ', d.also.slice(0, 8).map((n, i) => [i ? ', ' : '', nm(n)])) : null));
  const best = drops.filter(x => x.how !== 's' && x.how !== 'S')[0] || drops[0];
  const answers = h('div.answers.compact', null,
    d.lv ? quick('Level', h('b.big', span(d.lv))) : null,
    d.hp ? quick('HP', h('b.big', span(d.hp, bigNum))) : null,
    weak.length ? quick('Weak to', h('span.foe-els', weak.map(e => elPic(e, 24)))) : null,
    best ? quick('Drops', h('b.big', fmt.num(drops.length)), 'different items') : null,
    at.length ? quick('Found in', h('b.big', fmt.num(at.length)), at.length === 1 ? 'place' : 'places') : null);
  const cell = e => { const v = d.res[e] || 0; return h('li.foe-el', { 'data-v': v < 0 ? 'weak' : v > 0 ? 'strong' : null }, elPic(e, 28), h('b', v ? `${v > 0 ? '+' : ''}${v}%` : '0%'), h('span', v < 0 ? 'Weak' : v >= 100 ? 'Immune' : v > 0 ? 'Resists' : 'Normal')); };
  const defence = d.lv ? section('defence', 'Weak points and resistances', 'violet',
    d.resVaries ? why('These change from fight to fight. Here are the most common ones.') : null,
    h('ul.foe-elgrid', elements().map(cell)),
    d.immune.length ? h('p.foe-imm', h('b', 'Immune to:'), ' ', d.immune.map((x, i) => [i ? ', ' : '', h('span', x)])) : h('p.foe-imm.dim', 'No full immunity to a status effect.')) : null;
  const drop = x => { const href = eoHref(x), many = Array.isArray(x.n) || x.n > 1; return h('li', h(href ? 'a.loot' : 'span.loot', href ? { href } : {}, h('span.loot-ic', eoPic(x)),
    h('span.loot-t', h('b', nm(x.name), many ? h('span.num', ` ×${span(x.n)}`) : null), h('span.loot-d', h('span', `${span(x.pct)}%`), HOW[x.how] ? h('b.loot-h', HOW[x.how]) : null, x.places > 1 ? h('span', `${fmt.num(x.places)} places`) : null)))); };
  const loot = drops.length ? section('drops', 'Drops', 'gold',
    why('The percentage is the chance recorded for that item; how the game picks between several items is not recorded.'),
    h('ul.loots', fold(drops.map(drop), 24, 'drops'))) : null;
  const row = ([name, area, ev, q, lv, hp, boss, , quests]) => h('li.qrow',
    h('span.q-t', ev && (off || !ev.startsWith('eo-')) ? h('a', { href: `#/event/${ev}` }, nm(name)) : h('span', nm(name)), boss && !d.boss ? pill('Boss', 'red') : null),
    area ? h('span.q-w', nm(area)) : null,
    quests.length ? h('span.q-h', quests.slice(0, 4).map((x, i) => [i ? ', ' : '', nm(x)]), q > 4 ? h('span', ` and ${fmt.num(q - Math.min(4, quests.length))} more`) : null) : null,
    h('b.q-n.foe-qn', lv ? `Lv ${span(lv)}` : '', h('span', `${span(hp || 0, bigNum)} HP`)));
  const map = at.filter(a => !a[2]), events = at.filter(a => a[2]);
  const where = section('where', 'Where to find it', 'cyan',
    at.length ? null : h('p.ab-t', 'It is in the game\'s bestiary, but no quest we have on record uses it.'),
    map.length ? [h('h3.sub', `Quests and maps (${fmt.num(map.length)})`), h('ul.qlist', fold(map.map(row), 10, 'places'))] : null,
    events.length ? [h('h3.sub', `Events (${fmt.num(events.length)})`), h('ul.qlist', fold(events.map(row), 10, 'events'))] : null);
  return h('div.page.entity.foe-page', h('nav.hb-crumb', { 'aria-label': 'Bestiary' }, h('a', { href: '#/bestiary' }, 'Bestiary'), h('span', ' › '), h('span', nm(d.name))), hero, answers,
    jumpBar([defence ? ['defence', 'Weak points'] : null, loot ? ['drops', 'Drops'] : null, ['where', 'Where to find it'], ['sources', 'Sources']].filter(Boolean)),
    defence, loot, where,
    sourcesBlock([{ label: 'Exvius Offline by Elvlin: battle tables and monster packs', url: 'https://github.com/Elvlin/exvius-offline' }],
      `Name and description from the game's own bestiary. Levels, drops and places from the game's battle tables, as the Exvius Offline app keeps them${off ? ', with the fights it rebuilt itself' : '; fights that app rebuilt itself are left out here'}.`));
}

/* ---------- "Dropped by" on an item's page: [group nodes], how many ways, and the best chance ---------- */
export async function droppedBy(key) {
  const d = (await load(`data/drops/${String(descBucket(key)).padStart(2, '0')}.json`))?.[key], off = isOffline();
  const by = (d?.by || []).filter(x => off || !x[6]), at = (d?.at || []).filter(x => off || !x[5]);
  if (!by.length && !at.length) return null;
  const foe = ([id, name, pic, how, n, pct, , places, first]) => h('li', h('a.loot.by', { href: `#/enemy/${id}` }, h('span.loot-ic', enemyPic(id, pic, 40)),
    h('span.loot-t', h('b', nm(name)), h('span.loot-d', h('span', `${span(pct)}%`), HOW[how] ? h('b.loot-h', HOW[how]) : null, most(n) > 1 ? h('span', `×${span(n)}`) : null, h('span', places > 1 ? `${fmt.num(places)} places` : nm(first))))));
  const place = ([name, area, ev, q, pct, , who, whoN]) => h('li.qrow',
    h('span.q-t', ev && (off || !ev.startsWith('eo-')) ? h('a', { href: `#/event/${ev}` }, nm(name)) : h('span', nm(name))),
    area ? h('span.q-w', nm(area)) : null,
    h('span.q-h', h('span', `${fmt.num(q)} quest${q > 1 ? 's' : ''}`), who.length ? [' · ', who.map((x, i) => [i ? ', ' : '', nm(x)]), whoN > who.length ? h('span', ` and ${fmt.num(whoN - who.length)} more`) : null] : null),
    h('b.q-n', `${span(pct)}%`));
  return { ways: by.length || at.length, best: by.reduce((a, x) => (most(x[5]) > most(a?.[5] ?? 0) ? x : a), null), nodes: [
    by.length ? h('div.htg-grp', h('h3.sub.htg-h', `Dropped by (${fmt.num(by.length)})`), why('The chance recorded for this item on that enemy. How the game picks between several items is not recorded.'), h('ul.loots.bys', fold(by.map(foe), 12, 'enemies'))) : null,
    at.length ? h('div.htg-grp', h('h3.sub.htg-h', `Where it drops (${fmt.num(at.length)})`), h('ul.qlist', fold(at.map(place), 8, 'places'))) : null].filter(Boolean) };
}

/* ---------- Lapis (#/item/lapis): no list of every source, the general ways are enough (owner, 2026-12-24).
   Amounts from the FFBE Wiki's Lapis page, as in the Handbook's guide to summoning ---------- */
export async function lapisView() {
  const off = isOffline(), pic = G.cfg.currency.premium.icon, s = G.cfg.summon.multi;
  const table = (id, title, tone, body) => section(id, title, tone, h('ul.qlist', body.map(([t, x, n]) => h('li.qrow', h('span.q-t', t), x ? h('span.q-h', x) : null, h('b.q-n', n)))));
  const earn = table('how', 'How to get it', 'nv', [
    ['Clear the story', 'First clear of each quest. Season 1 gives 41,040 in all, Season 2 gives 69,150', 'Varies'],
    ['Quest missions', off ? 'The small goals of a quest. The offline app pays them again each time you replay it' : 'The small goals of a quest, once each', 'Varies'],
    ['Daily quests', 'Complete 7 in a day', '50 a day'],
    ['Arena', 'Take part once a day', '40 a day'],
    ['Rewards Wheel', '7 spins a day', `0–${fmt.num(1050)} a day`],
    ['Expeditions', 'Collect 35 Relics in a week', '100 a week'],
    ['Rank up', 'Each new rank, until rank 300', '100'],
    ['Gold trophies', '12,500 in all', '500 each']]);
  const spend = table('usage', 'What it is for', 'cyan', [
    [`${s.pulls === 11 ? '10+1' : s.pulls} summon`, 'The best value for most summons', fmt.num(s.cost)],
    ['One rare summon', null, '500'],
    ['Daily rare summon', 'On the featured summon, once a day', '250'],
    ['Refill energy or orbs', 'All your energy, or the orbs of the Arena, Colosseum or raids', '100'],
    ['More room', 'Unit and item slots, in steps', '100'],
    ['Continue a lost battle', 'Not worth it for most battles: try again instead', '100']]);
  return h('div.page.entity',
    h('header.hero.item', { 'data-tone': 'cyan' }, h('div.hero-stage.item', h('div.hero-glow', { 'aria-hidden': 'true' }), img(pic, 'Lapis', { cls: 'item-ic', w: 138, h: 138, eager: true })),
      h('div.hero-info', h('p.eyebrow', 'Currency'), h('h1.name', nm('Lapis')),
        h('p.ab-t', 'The game\'s premium currency, mostly spent on summons. Nearly everything you do gives some, so this page lists the main ways instead of every quest.'),
        h('p.hero-acts', h('a.btn.sm', { href: '#/banners' }, 'Summons'), h('a.btn.sm', { href: '#/events' }, 'Events'), off ? h('a.btn.sm', { href: '#/shops' }, 'Lapis bundles') : null))),
    h('div.answers.compact', null, quick('10+1 summon', h('b.big', fmt.num(s.cost)), 'Lapis'), quick('Most you can hold', h('b.big', fmt.num(1200000))), quick('You start with', h('b.big', '200'), 'after the tutorial')),
    h('div.lapis-cols', earn, spend),
    h('p', h('a.ilink', { href: '#/handbook/summoning' }, h('span', 'Read more in the Handbook: Summoning and Lapis'))),
    sourcesBlock([{ label: 'FFBE Wiki: Lapis', url: 'https://exvius.fandom.com/wiki/Lapis', read: '2026-12-17' }], 'Amounts as the original game gave them.'));
}
