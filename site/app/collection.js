// collection.js: My Box's collection tracker (owner, 2026-12-17): "Missing", the units the reader doesn't have yet, and
// "Sets", every game series (FFBE, FFI, FFVII …) with how much of it the reader has and what is still missing.
// Every version is its own unit (all 22 Rains count; owner's choice): one entry per unit on the Units list (Brave Shift
// forms are part of their unit, story copies aren't listed). Owned = My box plus the imported save (copies.js), on
// this side (Official / Exvius Offline). Opened as #/box?view=missing and #/box?view=sets.
import { near } from './search-index.js';
import { load, rows, h, fmt, store, cmp, onInput } from './core.js';
import { eoUnits, uIcon, rarityChip } from './units.js';
import { why, pill } from './views.js';
import { isOffline, offlineReach } from './offline.js';
import { ownedUnitIds } from './copies.js';
import { nm, both } from './i18n.js';

const RANK = { 'NV+': 10, NV: 9, '7★': 7, '6★': 6, '5★': 5, '4★': 4, '3★': 3, '2★': 2, '1★': 1 };
const SORTS = {
  new: ['Newest first', (a, b) => cmp(b.released || b.releasedJp || (b.server === 'EO' ? '9999' : ''), a.released || a.releasedJp || (a.server === 'EO' ? '9999' : '')) || cmp(a.name, b.name)],
  name: ['Name A–Z', (a, b) => cmp(a.name, b.name)],
  rarity: ['Highest rarity', (a, b) => (RANK[b.maxRarity] || 0) - (RANK[a.maxRarity] || 0) || cmp(a.name, b.name)],
};
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const bar = (a, b, done) => h('span.cp-bar', { 'data-tone': done ? 'green' : null, role: 'img', 'aria-label': `${fmt.num(a)} of ${fmt.num(b)}` }, h('span.cp-bar-f', { style: { width: `${Math.min(100, pct(a, b))}%` } }));

// one unit card, as on the Units list; an owned one carries a tick
const card = (u, have) => h('a.utile.col-u', { href: `#/unit/${u.id}`, 'data-have': have ? '1' : null, title: have ? `${u.name}: in your collection` : `${u.name}: missing` },
  uIcon(u, 56), h('span.utile-n', nm(u.name)),
  h('span.utile-m', rarityChip(u.rarity), u.maxRarity !== u.rarity ? h('span.dim', `→${u.maxRarity}`) : null, u.server === 'JP' ? h('b.jp', ' JP') : null, u.server === 'EO' ? h('b.eo', ' EO') : null),
  have ? h('span.col-tick', { 'aria-hidden': 'true' }, '✓') : null);

// a grid drawn 120 at a time (well over a thousand units)
function grid(list, have) {
  const el = h('div.ugrid.col-grid');
  const batch = n => {
    const more = list.length > n ? h('button.more-btn', { type: 'button', onclick() { more.replaceWith(...batch(n + 120)); } }, `Show ${fmt.num(Math.min(120, list.length - n))} more of ${fmt.num(list.length - n)}`) : null;
    return [...list.slice(Math.max(0, n - 120), n).map(u => card(u, have(u.id))), more].filter(Boolean);
  };
  el.append(...batch(120));
  return el;
}

export async function collectionView(view) {
  const off = isOffline();
  const ui = await load('data/units.json');
  const shift = ui?.shiftOf || {}, copies = new Set(ui?.copies || []), order = Object.keys(ui?.gameWords || {});
  const all = [...rows(ui).filter(u => !shift[u.id] && !copies.has(u.id)), ...(off ? await eoUnits() : [])];
  // a save can hold a unit by its Brave Shift id: it counts for its unit
  const owned = new Set([...ownedUnitIds()].map(id => shift[id] || id));
  const have = id => owned.has(id);
  const reach = off ? await offlineReach() : null;
  /* how each unit is got, for the "How you get them" sets and the Missing tab's filter (owner, 2026-12-17: units given
     through the mailbox were nowhere to be found). Offline: the offline app's own sources (unit-sources.json: "Free unit"
     is a copy to claim from the mailbox). Official: the game's acquisition groups. A unit can be in several. */
  const HOW_OFF = [['Free unit', 'Free in the mailbox'], ['Login reward', 'Login rewards'], ['Login streak', 'Login rewards'], ['Quest reward', 'Quest rewards'],
    ['Clash of Wills', 'Clash of Wills'], ['Summon bonus', 'Summon bonuses'], ['Shop', 'Shops and exchanges'], ['Trust Coin shop', 'Shops and exchanges']];
  const usrc = off ? (await load('data/offline/unit-sources.json')) || {} : {};
  const howOf = u => {
    if (!off) return String(u.acquisition || '').split(/,\s*/).filter(Boolean);
    const kinds = new Set((usrc[u.id] || []).map(r => r[0]));
    const out = [...new Set(HOW_OFF.filter(([k]) => kinds.has(k)).map(([, t]) => t))];
    if (reach.pool.has(u.id)) out.push('In summons');
    if (reach.story.has(u.id)) out.push('Story');
    if (u.server === 'EO') out.push('Only in Exvius Offline');
    return out;
  };
  const HOW_ORDER = off ? ['Free in the mailbox', 'Login rewards', 'Quest rewards', 'Clash of Wills', 'Summon bonuses', 'Story', 'Shops and exchanges', 'In summons', 'Only in Exvius Offline']
    : ['Reward Units', 'Story Units', 'Story / event', 'Raid Summon', 'Star Quartz Units', 'Standard Summon', 'Rare Summon'];
  const canGet = u => u.server === 'EO' || reach.pool.has(u.id) || reach.other.has(u.id) || reach.story.has(u.id);
  const st = Object.assign({ server: '', show: 'missing', sort: 'new', q: '', setSort: 'series', reach: true, group: 'series', how: '' }, store.get('box.collect', {}));
  const save = () => store.set('box.collect', st);
  if (!off && st.server === 'EO') st.server = ''; // a choice only the Offline side has
  if (st.how && !HOW_ORDER.includes(st.how)) st.how = ''; // a group of the other side
  const body = h('div');

  // which units count: the server, and on the Offline side only those the offline app gives out (on by default)
  const SERVERS = [['', 'All'], ['GL', 'Global'], ['JP', 'Japan only'], ...(off ? [['EO', 'Only in Exvius Offline']] : [])];
  const pool = () => all.filter(u => (!st.server || u.server === st.server) && (!off || !st.reach || canGet(u)));
  const chips = () => h('div.col-chips', { role: 'group', 'aria-label': 'Which units count' },
    SERVERS.map(([v, t]) => h('button.chip', { type: 'button', 'aria-pressed': String(st.server === v), onclick() { st.server = v; save(); draw(); } }, t)),
    off ? h('label.col-reach', h('input', { type: 'checkbox', checked: st.reach, onchange(e) { st.reach = e.target.checked; save(); draw(); } }), ' Only units Exvius Offline gives out') : null);
  const total = (list, label) => {
    const n = list.filter(u => have(u.id)).length;
    return h('div.col-total', h('div.col-total-h', h('b.big', `${fmt.num(n)} / ${fmt.num(list.length)}`), h('span', `${label} · ${pct(n, list.length)}%`)), bar(n, list.length, n === list.length && n > 0));
  };
  const none = () => (owned.size ? null : h('p.col-empty', 'Your collection is empty so far: add the units you own in the Units tab, or ', off ? h('a', { href: '#/account?tab=save' }, 'import your game save') : 'import a box file', '. The tracker reads both.'));

  const missingTab = () => {
    const list = pool();
    const input = h('input.search-in.local', { type: 'search', placeholder: 'Name or game: Rain, FFVII…', 'aria-label': 'Search the collection', value: st.q, enterkeyhint: 'search' });
    onInput(input, () => { st.q = input.value; save(); put(); });
    const sort = h('select.sel', { 'aria-label': 'Sort', onchange(e) { st.sort = e.target.value; save(); draw(); } }, Object.entries(SORTS).map(([k, [t]]) => h('option', { value: k }, t)));
    sort.value = SORTS[st.sort] ? st.sort : 'new';
    const how = h('select.sel', { 'aria-label': 'How to get it', onchange(e) { st.how = e.target.value; save(); put(); } }, h('option', { value: '' }, 'Any way to get it'), HOW_ORDER.map(t => h('option', { value: t }, t)));
    how.value = st.how;
    const SHOW = [['missing', 'Missing'], ['owned', 'Owned'], ['all', 'All']];
    const show = h('div.col-chips', { role: 'group', 'aria-label': 'Show' }, SHOW.map(([v, t]) => h('button.chip', { type: 'button', 'aria-pressed': String(st.show === v), onclick() { st.show = v; save(); draw(); } }, t)));
    const out = h('div');
    const put = () => {
      const qq = st.q.trim().toLowerCase();
      const hit = near(list, st.q, u => both(u.name, u.origin), u => both(u.name));
      const s = list.filter(u => (st.show === 'all' || (st.show === 'owned') === have(u.id)) && (!st.how || howOf(u).includes(st.how)) && hit(u)).sort(SORTS[st.sort]?.[1] || SORTS.new[1]);
      out.replaceChildren(h('p.status-line', { role: 'status' }, `${fmt.num(s.length)} ${st.show === 'owned' ? 'owned' : st.show === 'all' ? 'units' : 'missing'}${st.how ? ` · ${st.how}` : ''}${qq ? ` · matching "${st.q}"` : ''}`),
        s.length ? grid(s, have) : h('div.empty', h('p', st.show === 'missing' && !qq ? 'Nothing missing here: you have every one of them.' : 'No unit matches.')));
    };
    put();
    return [none(), total(list, 'units in your collection'), chips(), h('div.fbar.col-bar', input, show, how, sort), out];
  };

  // sets: one per game series, FFBE first, then the numbered games in the game's own order, then the rest by size
  const setsTab = () => {
    const by = new Map();
    const byHow = st.group === 'how';
    for (const u of pool()) for (const k of (byHow ? howOf(u) : [u.origin || 'Other'])) (by.get(k) || by.set(k, []).get(k)).push(u);
    const rank = k => (byHow ? (HOW_ORDER.indexOf(k) >= 0 ? HOW_ORDER.indexOf(k) : 100) : k === 'FFBE' ? -1 : order.indexOf(k) >= 0 ? order.indexOf(k) : 1000);
    const sets = [...by].map(([name, list]) => ({ name, list, n: list.filter(u => have(u.id)).length }));
    const SET_SORTS = { series: [byHow ? 'Usual order' : 'Series order', (a, b) => rank(a.name) - rank(b.name) || b.list.length - a.list.length || cmp(a.name, b.name)],
      most: ['Most complete', (a, b) => pct(b.n, b.list.length) - pct(a.n, a.list.length) || b.n - a.n || cmp(a.name, b.name)],
      least: ['Least complete', (a, b) => pct(a.n, a.list.length) - pct(b.n, b.list.length) || b.list.length - a.list.length || cmp(a.name, b.name)],
      size: ['Largest', (a, b) => b.list.length - a.list.length || cmp(a.name, b.name)] };
    sets.sort((SET_SORTS[st.setSort] || SET_SORTS.series)[1]);
    const sort = h('select.sel', { 'aria-label': 'Sort sets', onchange(e) { st.setSort = e.target.value; save(); draw(); } }, Object.entries(SET_SORTS).map(([k, [t]]) => h('option', { value: k }, t)));
    sort.value = SET_SORTS[st.setSort] ? st.setSort : 'series';
    const done = sets.filter(s => s.n === s.list.length).length;
    const row = s => {
      const miss = s.list.filter(u => !have(u.id)).sort(SORTS.new[1]), got = s.list.filter(u => have(u.id)).sort(SORTS.new[1]);
      const inner = h('div.col-set-in');
      const d = h('details.col-set', { 'data-done': s.n === s.list.length ? '1' : null, ontoggle() {
        if (!d.open || inner.childElementCount) return;
        inner.append(...[
          ...(miss.length ? [h('h4.sub', `Missing (${fmt.num(miss.length)})`), grid(miss, have)] : [h('p.dim', 'Complete: you have every unit of this set.')]),
          ...(got.length ? [h('h4.sub', `Owned (${fmt.num(got.length)})`), grid(got, have)] : [])]);
      } },
      h('summary.col-set-h', h('span.col-set-n', nm(s.name), ui.gameWords?.[s.name] && ui.gameWords[s.name] !== s.name ? h('span.dim', ` ${ui.gameWords[s.name].replace(/^\S+\s/, '')}`) : null),
        h('span.col-set-c', `${fmt.num(s.n)} / ${fmt.num(s.list.length)}`), s.n === s.list.length && s.n ? pill('Complete', 'green') : h('span.dim.col-set-p', `${pct(s.n, s.list.length)}%`),
        bar(s.n, s.list.length, s.n === s.list.length && s.n > 0)),
      inner);
      return d;
    };
    const groupBy = h('div.col-chips', { role: 'group', 'aria-label': 'Sets by' }, [['series', 'By series'], ['how', 'By how you get them']].map(([v, t]) =>
      h('button.chip', { type: 'button', 'aria-pressed': String(st.group === v), onclick() { st.group = v; save(); draw(); } }, t)));
    return [none(), total(pool(), 'units across every set'), chips(), groupBy,
      byHow ? h('p.dim.small', off ? 'From the offline app\'s own sources. "Free in the mailbox" are the units it lets you claim once from the mailbox; a unit can be in more than one set.' : 'The game\'s own groups for how a unit was given; a unit can be in more than one.') : null,
      h('div.fbar.col-bar', h('p.status-line', `${fmt.num(sets.length)} sets · ${fmt.num(done)} complete`), sort),
      h('div.col-sets', sets.map(row))];
  };

  const draw = () => body.replaceChildren(...(view === 'sets' ? setsTab() : missingTab()).flat().filter(Boolean));
  draw();
  return [why(view === 'sets'
    ? 'Every game series is a set: FFBE\'s own units, each Final Fantasy, and every crossover. Open a set for the units you have and the ones still missing. Every version of a unit counts on its own (all of Rain\'s versions).'
    : 'The units you don\'t have yet, from My box and your imported save together. Every version of a unit counts on its own. Tap a unit for how to get it.'), body];
}
