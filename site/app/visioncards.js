// visioncards.js: every Vision Card (Global + Japan) with its art, stats, abilities and where it came from.
// Data: data/visioncards.json + data/visioncards/<id>.json (built by tools/ffbe-extras.mjs).
import { load, rows, h, img, rich, fmt, store, STATS, onInput } from './core.js';
import { section, why, pill, quick, fold, jumpBar, sourcesBlock, archiveNote, notFound, remember, filterSheet, getCard, plateArt, getGroup, sideCol } from './views.js';
import { shopCards } from './events.js';
import { nm, both, LANG } from './i18n.js';

let idxP;
export const vcIndex = () => (idxP ??= load('data/visioncards.json').then(ix => rows(ix)));
const KINDS = { summon: 'Summon pools', shop: 'Exchange shops', quest: 'Quest rewards', awaken: 'Unit awakening' };
const srvPill = s => pill(s === 'JP' ? 'Japan' : 'Global', s === 'JP' ? 'red' : 'blue');

export function vcArt(r, w = 96, eager) {
  return r?.icon ? img(r.icon, '', { w, h: Math.round(w * 4 / 3), cls: 'vcart', eager })
    : h('span.vcart.vc-ph', { style: { width: `${w}px`, height: `${Math.round(w * 4 / 3)}px` }, 'aria-hidden': 'true' }, h('span', 'VC'));
}

/* =========================================================
   Browser
   ========================================================= */
export async function vcsView() {
  const list = await vcIndex();
  const st = Object.assign({ server: null, kind: null, stat: null, unit: null, q: '' }, store.get('vc.filter', {}));
  const grid = h('div.vcgrid'), count = h('p.status-line', { role: 'status' });
  const save = () => store.set('vc.filter', st);
  let nShown = 0; // for the filter sheet's "Show N vision cards"
  const apply = () => {
    const q = st.q.trim().toLowerCase();
    const shown = list.filter(v => (!st.server || v.server === st.server) && (!st.kind || v.kinds.split(',').includes(st.kind))
      && (!st.stat || v.top.split(' ').some(x => x.startsWith(`${st.stat}+`))) && (!st.unit || (st.unit === 'yes' ? !!v.units || /awaken|unit/i.test(v.acquisition) : !v.units && !/awaken|unit/i.test(v.acquisition)))
      && (!q || both(v.name).includes(q)))
      .sort((a, b) => (a.server === b.server ? 0 : a.server === 'GL' ? -1 : 1) || Number(b.id) - Number(a.id));
    count.textContent = `${fmt.num(shown.length)} of ${fmt.num(list.length)} vision cards`;
    nShown = shown.length;
    grid.replaceChildren(...(shown.length ? shown.map(v => h('a.vctile', { href: `#/vc/${v.id}` },
      vcArt(v, 120),
      h('span.vct-n', nm(v.name)),
      h('span.vct-m', v.top || 'No stat bonus', v.server === 'JP' ? h('b.jp', ' JP') : null))) : [h('div.empty', h('p', 'No vision card matches these filters.'))]));
  };
  const fp = filterSheet([
    { key: 'server', label: 'Server', opts: () => [['GL', 'Global'], ['JP', 'Japan only']] },
    { key: 'kind', label: 'Where from', opts: () => Object.entries(KINDS) },
    { key: 'stat', label: 'Main stat', opts: () => STATS.map(s => [s, s]) },
    { key: 'unit', label: 'Unit card', opts: () => [['yes', 'Tied to a unit'], ['no', 'General']] },
  ], st, () => { save(); apply(); }, () => nShown, { noun: 'vision cards' });
  const input = h('input.search-in.local', { type: 'search', placeholder: 'Filter vision cards by name', 'aria-label': 'Filter vision cards', enterkeyhint: 'search' });
  input.value = st.q;
  onInput(input, () => { st.q = input.value; save(); apply(); });
  apply();
  return h('div.page',
    h('h1.page-title', 'Vision Cards'),
    why('Every vision card in the Global and Japanese game data, newest first. Open one for its stats and abilities at each level, and every recorded way to get it.'),
    h('div.fbar.fs-bar', input, fp.button), fp.bar, count, grid,
    h('p.fine', 'Art, ability text and how-to-obtain notes from the FFBE Wiki; stats, levels and sources from the aEnigmatic datamines.'));
}

/* =========================================================
   Vision card page
   ========================================================= */
export async function vcView(id) {
  const d = await load(`data/visioncards/${id}.json`);
  if (!d) return notFound('vision card');
  remember(`vc:${id}`);
  const shops = d.get.filter(g => g.kind === 'shop'), quests = d.get.filter(g => g.kind === 'quest'), awaken = d.get.filter(g => g.kind === 'awaken');
  const lvMax = d.skills.reduce((m, s) => Math.max(m, s.level), 0);

  const hero = h('header.hero.vch',
    h('div.vch-art', vcArt(d, 192, true)),
    h('div.hero-info',
      h('p.eyebrow', ['Vision Card', d.acquisition, d.maxLevel ? `max level ${d.maxLevel}` : null].filter(Boolean).join(' · ')),
      // a Japan-only card: the English name in the title (Exvius Offline's, or our own translation shown as
      // "English (日本語)"), the Japanese and where the English came from under it (owner, 2026-12-10)
      h('h1.name.sm', d.jpName && String(d.name).endsWith(` (${d.jpName})`) ? d.name.slice(0, -(d.jpName.length + 3)) : d.name),
      d.jpName ? h('p.dim', 'Japanese name: ', h('span', { lang: 'ja' }, d.jpName), String(d.name).endsWith(` (${d.jpName})`) ? ' · our own translation' : ' · English from Exvius Offline') : null,
      d.nameJp && d.nameJp !== d.jpName ? h('p.dim', { lang: 'ja' }, d.nameJp) : null,
      h('div.chips.static', srvPill(d.server), d.stats.map(s => pill(`${s.k} +${s.max}`, 'gold'))),
      d.desc ? h('p.desc', LANG === 'ja' && d.descJp ? d.descJp : d.desc) : null,
      LANG !== 'ja' && d.descJp && d.descJp !== d.desc ? h('details.jp-orig', h('summary.small.dim', d.descOwn ? 'Original Japanese (the English above is our own translation)' : 'Original Japanese'), h('p.small.dim', { lang: 'ja' }, d.descJp)) : null,
      d.music ? h('p.dim.small', `Music: ${d.music}`) : null));

  const answers = h('div.answers', { role: 'list' },
    quick('Max stats', d.stats.length ? d.stats.map(s => `${s.k}+${s.max}`).join(' ') : 'None', d.maxLevel ? `at level ${d.maxLevel}` : null),
    quick('Abilities', h('b.big', String(d.skills.length)), lvMax ? `last at level ${lvMax}` : null),
    quick('Ways to get', h('b.big', String(d.get.length + d.how.length)), [shops.length ? `${shops.length} shop${shops.length > 1 ? 's' : ''}` : null, quests.length ? `${quests.length} quest${quests.length > 1 ? 's' : ''}` : null, awaken.length ? 'awakening' : null].filter(Boolean).join(', ') || 'see below'));

  const stats = d.stats.length ? section('stats', 'Stats', 'gold',
    why('What the card adds to the unit that equips it, at level 1 and at its max level.'),
    h('div.tbl-wrap', h('table.tbl', h('caption.sr', 'Stats by level'),
      h('thead', h('tr', h('th', { scope: 'col' }, 'Stat'), h('th', { scope: 'col' }, 'Level 1'), h('th', { scope: 'col' }, d.maxLevel ? `Level ${d.maxLevel}` : 'Max'))),
      h('tbody', d.stats.map(s => h('tr', h('th', { scope: 'row' }, s.k), h('td', `+${s.min}`), h('td.best', `+${s.max}`))))))) : null;

  const abilities = section('abilities', 'Abilities', 'violet',
    why('Each ability unlocks at the level shown. A line marked "Only for" works only on those units: a series, a type, men or women, or one unit.'),
    d.skills.length ? h('ol.vcsk', d.skills.map(s => h('li.vcsk-i',
      h('span.vcsk-lv', h('small', 'Lv'), String(s.level)),
      h('div', h('p.ab-n', nm(s.name)), h('ul.effects', s.effects.map(e => {
        const m = e.match(/^\[([^\]]+)\]\s*(.*)$/);
        // a requirement, or ("[3 turns cooldown …]") a note on the line itself
        return h('li', m ? [h('span.req', /cooldown|turns?\b|\bonce\b|per battle|max \d+ time/i.test(m[1]) ? m[1] : `Only for: ${/^(fe)?male$/i.test(m[1]) ? `${m[1]} units` : m[1]}`), ' ', rich(m[2])] : rich(e));
      })))))) : h('p.dim', 'This card has no abilities.'));

  // How to get, as on unit and item pages: unit awakenings (the unit's picture, linked to it), shops (their banner or
  // currency, linked to the shop), then quest rewards and the wiki's notes
  const awakenCards = awaken.map(g => getCard({ tag: 'Unit awakening', tone: 'nv', href: g.uid ? `#/unit/${g.uid}` : null, title: g.unit,
    art: plateArt(g.icon ? img(g.icon, '', { w: 84, h: 57, cls: 'uic' }) : null, g.unit),
    badges: [pill(g.server === 'JP' ? 'Japan' : 'Global', g.server === 'JP' ? 'red' : 'blue')],
    meta: `Awakening it to EX${g.step} gives the card${g.n > 1 ? ` ×${g.n}` : ''}` }));
  const shopCardsOut = await shopCards(shops.filter(g => g.shop).map(g => ({ shop: g.shop, shopName: g.shopName, price: g.price, amount: g.amount, server: g.server })));
  const anyWay = awakenCards.length || shopCardsOut.length || quests.length || d.how.length;
  const how = section('get', 'How to get', 'nv',
    why('From the game data first (unit awakenings, exchange shops, quests), then the wiki\'s notes, which cover summon pools and bundles. Tap a card for its page.'),
    getGroup('Unit awakenings', awakenCards, 6, 'units'),
    getGroup('Shops', shopCardsOut, 6, 'shops'),
    quests.length ? h('div.htg-grp', h('h3.sub.htg-h', `Quest rewards (${quests.length})`), h('ul.qlist', fold(quests.map(q => h('li.qrow', h('span.q-t', q.quest || 'Quest', q.server === 'JP' ? h('b.jp', ' JP') : null), h('span.q-w', q.where), h('span.q-n', `×${q.n}`))), 8, 'quests'))) : null,
    d.how.length ? h('div.htg-grp', h('h3.sub.htg-h', 'Wiki notes'), h('ul.wl', d.how.map(l => h('li', l)))) : null,
    !anyWay ? h('p.dim', 'No source is recorded for this card.') : null);

  const units = d.units.length ? section('units', 'Made for', 'cyan',
    why('The unit this card belongs to: awakening it gives the card.'),
    h('ul.names', d.units.map(u => h('li', u.uid ? h('a', { href: `#/unit/${u.uid}` }, u.name) : u.name)))) : null;

  const nav = [['get', 'How to get'], d.stats.length ? ['stats', 'Stats'] : null, ['abilities', 'Abilities'], d.units.length ? ['units', 'Unit'] : null, ['sources', 'Sources']].filter(Boolean);
  return h('div.page.entity',
    archiveNote(), hero, answers, jumpBar(nav),
    h('div.cols', h('div.col-main', how, abilities), sideCol(stats, units)),
    h('div.cols-end', sourcesBlock(d.sources, 'Stats, levels, shops, quests and awakening rewards come from the game data; art, ability wording and notes from the wiki.')));
}
