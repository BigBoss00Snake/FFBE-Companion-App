// expeditions.js: every expedition in the Global game data, by rank: cost, time, party size, reward and bonuses.
// Data: data/expeditions.json (built by tools/ffbe-extras.mjs).
import { load, h, fmt, store, img, onInput } from './core.js';
import { why, pill, filterSheet } from './views.js';
import { itemIcon } from './items.js';
import { nm, both } from './i18n.js';

const RANKS = ['S', 'A', 'B', 'C', 'D'];
// each rank is its own framed panel, its gem in the rank badge's colour (owner, 2026-12-10: each rank in its own box,
// the expeditions as smaller boxes inside)
const TONE = { S: 'gold', A: 'violet', B: 'blue', C: 'green', D: 'steel' };
const time = x => (x.hours ? `${fmt.num(x.hours)} h` : `${x.seconds} s`);

// Each rank folds open and shut from its heading (owner, 2026-12-10: "make the different rank boxes collapsable so that it
// is easier to navigate"); the ranks you closed stay closed (store ex.closed). A <details> panel styled as the menu window.
const closed = () => new Set(store.get('ex.closed', []));
function rankBox(r, n, body) {
  return h('details.sec.exrank', { id: `rank-${r}`, 'data-tone': TONE[r] || 'steel', open: !closed().has(r),
    ontoggle(e) { const c = closed(); e.currentTarget.open ? c.delete(r) : c.add(r); store.set('ex.closed', [...c]); } },
    h('summary.sh', h('span.gem', { 'aria-hidden': 'true' }), h('span.sh-t', `Rank ${r}`),
      h('span.count', { 'aria-label': `${n} expeditions` }, String(n)),
      // a clear button at the end of the heading: "Collapse" when open, "Expand" when shut (owner, 2026-12-10: the bare
      // chevron was hard to see); the word comes from CSS, the <summary> itself tells screen readers the state
      h('span.fold-btn', { 'aria-hidden': 'true' }, h('span.fold-lbl'), h('span.fold-ch'))),
    body);
}
// every reward shows its picture: an item, a unit (its icon) or a reward with no page (the wiki icon of its name)
const rewardPic = x => (x.reward.icon ? img(x.reward.icon, '', { w: 28, h: 28, cls: 'ex-ic' }) : null);

export async function expeditionsView() {
  const d = await load('data/expeditions.json');
  if (!d) return h('div.page', h('div.empty', h('p', 'Expedition data is not built yet.')));
  const st = Object.assign({ rank: null, reward: null, q: '' }, store.get('ex.filter', {}));
  const list = h('div.exlist'), count = h('p.status-line', { role: 'status' });
  const save = () => store.set('ex.filter', st);
  const TYPES = { UNIT: 'Unit', ITEM: 'Item', KEYITEM: 'Key item', RECIPE: 'Recipe' };
  let nShown = 0; // for the filter sheet's "Show N expeditions"
  const apply = () => {
    const q = st.q.trim().toLowerCase();
    const shown = d.list.filter(x => (!st.rank || x.rank === st.rank) && (!st.reward || x.reward.type === st.reward) && (!q || both(x.name).includes(q) || (x.reward.name || '').toLowerCase().includes(q)));
    count.textContent = `${fmt.num(shown.length)} of ${fmt.num(d.list.length)} expeditions`;
    nShown = shown.length;
    list.replaceChildren(...RANKS.filter(r => shown.some(x => x.rank === r)).map(r => rankBox(r, shown.filter(x => x.rank === r).length,
      h('ul.rowlist', shown.filter(x => x.rank === r).map(x => h('li.exrow',
        h('span.exr', { 'data-r': x.rank }, x.rank),
        h('div.ex-b',
          h('p.ex-t', nm(x.name)),
          h('p.get-m', [`${fmt.num(x.cost)} cost`, time(x), `${x.units} unit${x.units > 1 ? 's' : ''}`, x.relics ? `${x.relics} relic${x.relics > 1 ? 's' : ''}` : null, x.required ? `needs ${x.required}` : null].filter(Boolean).join(' · ')),
          h('div.pills',
            x.unitBonus ? pill(`+${x.unitBonus.bonus}% with ${x.unitBonus.value} units`, 'cyan') : null,
            x.statBonus.length ? pill(`Stat bonus: ${x.statBonus.join('/')}`, 'steel') : null,
            x.itemBonus.map(b => pill(`+${b.bonus}% with ${b.n} ${b.name}`, 'violet', { icon: b.icon })))),
        h('div.ex-rw',
          x.reward.item ? h('a.ilink', { href: `#/item/${x.reward.item}` }, itemIcon({ icon: x.reward.icon }, 28), h('span', nm(x.reward.name)))
            : x.reward.unit ? h('a.ilink', { href: `#/unit/${x.reward.unit}${x.reward.form ? `?form=${encodeURIComponent(x.reward.form)}` : ''}` }, rewardPic(x), h('span', nm(x.reward.name)))
            : h('span.ilink.dead', rewardPic(x) || h('span.xt', TYPES[x.reward.type] || x.reward.type), h('span', nm(x.reward.name))),
          x.reward.n > 1 ? h('b.num', ` ×${fmt.num(x.reward.n)}`) : null)))))));
    if (!shown.length) list.append(h('div.empty', h('p', 'No expedition matches these filters.')));
  };
  const fp = filterSheet([
    { key: 'rank', label: 'Rank', opts: () => RANKS.map(r => [r, `Rank ${r}`]) },
    { key: 'reward', label: 'Reward', opts: () => Object.entries(TYPES) },
  ], st, () => { save(); apply(); }, () => nShown, { noun: 'expeditions' });
  const input = h('input.search-in.local', { type: 'search', placeholder: 'Filter by name or reward', 'aria-label': 'Filter expeditions' });
  input.value = st.q;
  onInput(input, () => { st.q = input.value; save(); apply(); });
  const setAll = open => { list.querySelectorAll('details.exrank').forEach(dt => { dt.open = open; }); store.set('ex.closed', open ? [] : RANKS); };
  const foldAll = h('span.ex-fold', h('button.btn.ghost.xs', { type: 'button', onclick: () => setAll(true) }, 'Expand all'), h('button.btn.ghost.xs', { type: 'button', onclick: () => setAll(false) }, 'Collapse all'));
  apply();
  return h('div.page',
    h('h1.page-title', 'Expeditions'),
    why('Every expedition in the Global game data, by rank: what it costs, how long it takes, how many units it needs, its listed reward, and which units, items or stats raise its success bonus.'),
    h('div.fbar.fs-bar', input, fp.button), fp.bar, h('div.ex-tools', count, foldAll), list,
    h('p.fine', 'From the aEnigmatic/ffbe datamine (expeditions.json).'));
}
