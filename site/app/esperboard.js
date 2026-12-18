// esperboard.js: an esper's skill board as the game draws it, and what its nodes give.
//   - the board grows with the star rank; a node needs every node before it (data: tools/esper-board.mjs, art: tools/ffbe-esper-art.py)
//   - My plan: learn and unlearn nodes to try things out, kept on this device (one plan per esper, on each side)
//   - From your save: the nodes your esper has learned, read from an imported save (Exvius Offline side), never changed here
// stats.js and the My Box page count a board through nodesOn() and boardGives().
import { h, img, rich, fmt, store, asset, put, STATS } from './core.js';
import { pill, fold } from './views.js';
import { readAccount } from './save.js';
import { isOffline, scoped } from './offline.js';

const KIND = { stat: ['Stat', 'cyan'], ability: ['Ability', 'gold'], magic: ['Magic', 'violet'], passive: ['Passive', 'green'], resist: ['Resist', 'red'] };
const stars = n => '★'.repeat(n);
const short = n => n.label.replace(/ \([^()]*[\u3040-\u30ff\u4e00-\u9fff][^()]*\)$/, '').replace(' resist ', ' ').replace(/ \[Stat Break (I+)\]/, ' $1');

/* ---------- which nodes are on ---------- */
// a save keeps a board as a string of hex digits read from the left: node bit 0 is the first digit's highest bit
export const bitOn = (mask, bit) => !!(parseInt(mask?.[bit >> 2] || '0', 16) & (8 >> (bit & 3)));
export const savedEsper = id => (readAccount()?.espers || []).find(e => String(e.id) === String(id)) || null;
const plans = () => store.get(scoped('esper.plans'), {}) || {};
export const planOf = id => new Set(plans()[id] || []);
function keepPlan(id, set) { const p = plans(); if (set.size) p[id] = [...set]; else delete p[id]; store.set(scoped('esper.plans'), p); }
// mode: true = every node, 'plan' = my plan, 'save' = learned in the save, else none. Never past the rank.
export function nodesOn(d, mode, rank = 3) {
  const list = (d?.board || []).filter(n => n.kind !== 'root' && (n.star || 1) <= rank);
  if (mode === true) return list;
  if (mode === 'plan') { const p = planOf(d.id); return list.filter(n => p.has(n.id)); }
  if (mode === 'save') { const s = savedEsper(d.id); return s?.board ? list.filter(n => bitOn(s.board, n.bit)) : []; }
  return [];
}
// what those nodes add: to the esper's own stats and resistances, and "all stats gained from espers" in percent
const FROM_ESPER = /^Increase all stats gained from espers by (\d+)%$/;
// name: an esper, so lines about that one only ("all stats gained from Shiva") count for it
export const esperBoost = (text, name) => +(FROM_ESPER.exec(text)?.[1] || 0) + (name ? +((/^Increase all stats gained from (.+?) by (\d+)%/.exec(text) || [])[1]?.toLowerCase() === name.toLowerCase() ? /(\d+)%/.exec(text)[1] : 0) : 0);
export function boardGives(nodes) {
  const g = { stats: {}, resist: {}, boost: 0, sp: 0, open: 0 };
  for (const n of nodes) {
    g.sp += n.cost; g.open += n.open || 0;
    if (n.stat) g.stats[n.stat] = (g.stats[n.stat] || 0) + n.v;
    if (n.el) g.resist[n.el] = (g.resist[n.el] || 0) + n.v;
    if (n.kind === 'passive') for (const t of n.skill?.effects || []) g.boost += esperBoost(t);
  }
  return g;
}
// an esper's own stat at a level, along the game's growth curve
export function esperStat(R, k, lv) {
  const [a, b] = R?.stats?.[k] || [0, 0], n = R?.levels || 1, l = Math.min(n, Math.max(1, lv || n));
  return Math.floor(a + (b - a) * (R.curve?.length ? (R.curve[l - 1] ?? R.curve.at(-1)) / (R.curve.at(-1) || 1) : n > 1 ? (l - 1) / (n - 1) : 1));
}
// a unit gets 1% of its esper's stats (board included), more with "all stats gained from espers" (FFBE Wiki, Espers:
// Siren at 3★ Lv 60 with everything learned gives HP 98, MP 91, ATK 63, DEF 75, MAG 109, SPR 132)
export const unitShare = (esperStat, boost) => Math.floor(esperStat * (100 + boost) / 10000);

/* ---------- the board ---------- */
// the game's own spacing, in its pixels: tiles 160 square, 128 apart along a row, rows 112 apart and shifted by half a tile
const DX = 128, DY = 112;
const at = n => [(n.x - n.y / 2) * DX, n.y * DY];
const LINK = { r: [64, 0], l: [-64, 0], rt: [30, -54], lt: [-30, -54], rb: [30, 54], lb: [-30, 54] }; // a link's middle, from the tile it leaves
const ui = n => `url("${asset(`assets/ui/esper/${n}.webp`)}")`;

// d: the esper's file; rank: the star rank on show; onRank(n): the page follows; onLearn(now): what is learned changed:
// now = { mode, nodes (learned, at this rank), gives (boardGives), level, count } for the page's stats and resistances
export function esperBoard(d, { rank, onRank, onLearn }) {
  const byId = new Map(d.board.map(n => [n.id, n])), root = d.board.find(n => n.kind === 'root');
  const kids = new Map(); for (const n of d.board) if (n.parent) (kids.get(n.parent) || kids.set(n.parent, []).get(n.parent)).push(n);
  const mine = savedEsper(d.id), maxRank = d.ranks.length;
  let mode = mine?.board ? 'save' : 'plan', plan = planOf(d.id), undo = [], sel = null, zoom = 0, only = false;
  const shown = () => d.board.filter(n => (n.star || 1) <= rank);
  const on = n => n.kind === 'root' || (mode === 'plan' ? plan.has(n.id) : !!mine?.board && bitOn(mine.board, n.bit));

  const tabs = h('div.esb-tabs', { role: 'tablist', 'aria-label': 'Board' }), rankEl = h('div.esb-rank', { role: 'group', 'aria-label': 'Star rank' });
  const bar = h('div.esb-bar'), acts = h('div.esb-acts'), info = h('div.esb-info', { role: 'status' }), gives = h('div.esb-gives'), skills = h('div');
  const map = h('div.esb-map'), view = h('div.esb-view', { tabindex: '0', role: 'group', 'aria-label': `${d.name}'s skill board` }, map);
  const zoomEl = h('div.esb-zoom', [['−', 'Zoom out', -1], ['Fit', 'Fit the board', 0], ['+', 'Zoom in', 1]].map(([t, label, z]) => h('button.chip.sm', { type: 'button', 'aria-label': label, onclick() { setZoom(z); } }, t)));
  const el = h('div.esb', h('div.esb-top', tabs, rankEl), bar, h('div.esb-stage', view, zoomEl), info, acts, gives, skills);

  /* size: the whole board fits the panel where tiles stay readable; otherwise (phones) it scrolls, starting at the middle */
  let W = 0, H = 0, x0 = 0, y0 = 0, scale = 0, placed = false; // placed: the esper was put in the middle of a panel that has a size
  const fit = () => Math.min(0.8, (view.clientWidth || 700) / W);
  function size(centre) {
    const u = zoom || Math.max(fit(), 0.46);
    if (u === scale && !centre && map.offsetWidth >= view.clientWidth) return;
    const mx = (view.scrollLeft + view.clientWidth / 2) / ((scale || u) * W), my = (view.scrollTop + view.clientHeight / 2) / ((scale || u) * H);
    scale = u; placed ||= view.clientWidth > 0;
    map.style.setProperty('--u', `${u}px`);
    // the map is at least as wide as the panel (--ox centres a small board), so the circle behind it is not cut at its edges
    const wide = Math.max(W * u, view.clientWidth || 0);
    map.style.setProperty('--ox', `${(wide - W * u) / 2}px`);
    map.style.width = `${wide}px`; map.style.height = `${H * u}px`;
    const cx = centre ? -x0 / W : mx, cy = centre ? -y0 / H : my;
    view.scrollTo({ left: cx * W * u - view.clientWidth / 2, top: cy * H * u - view.clientHeight / 2 });
  }
  function setZoom(z) {
    zoom = z === 0 ? fit() : Math.max(Math.min(fit(), 0.46), Math.min(1.1, scale * (z > 0 ? 1.25 : 0.8)));
    size(z === 0);
  }
  new ResizeObserver(() => { if (view.clientWidth) size(!placed); }).observe(view);

  /* learning in the plan: a node brings every node before it; unlearning one takes the nodes after it along */
  const path = n => { const out = []; for (let x = n; x && x.kind !== 'root'; x = byId.get(x.parent)) out.push(x.id); return out; };
  const after = n => [n.id, ...(kids.get(n.id) || []).flatMap(after)];
  function change(fn) { undo.push([...plan]); if (undo.length > 50) undo.shift(); fn(); keepPlan(d.id, plan); draw(); }
  const toggle = n => change(() => { if (plan.has(n.id)) after(n).forEach(x => plan.delete(x)); else path(n).forEach(x => plan.add(x)); });

  const cell = new Map(); // node id -> its button, kept between draws so focus stays
  let built = 0;
  function build() { // the nodes of this rank
    if (built === rank) return;
    built = rank; cell.clear();
    const list = shown(), P = list.map(at), xs = P.map(p => p[0]), ys = P.map(p => p[1]);
    x0 = Math.min(...xs) - 72; y0 = Math.min(...ys) - 72; W = Math.max(...xs) + 72 - x0; H = Math.max(...ys) + 72 - y0;
    const pos = (x, y) => ({ left: `calc(${x - x0} * var(--u) + var(--ox, 0px))`, top: `calc(${y - y0} * var(--u))` });
    const links = [], tiles = [];
    for (const n of list) {
      const [x, y] = at(n);
      if (n.kind === 'root') continue;
      const p = byId.get(n.parent), [px, py] = p ? at(p) : [0, 0], dir = (x > px ? 'r' : 'l') + (y < py ? 't' : y > py ? 'b' : '');
      if (p && Math.abs(x - px) <= DX && Math.abs(y - py) <= DY) links.push(h('span.esb-link', { 'data-to': n.id, 'data-dir': dir, style: pos(px + LINK[dir][0], py + LINK[dir][1]), 'aria-hidden': 'true' }));
      const b = h('button.esn', { type: 'button', title: [n.label, ...(n.skill?.effects || [])].join('\n'), style: pos(x, y), onclick() { sel = n; if (mode === 'plan') toggle(n); else drawInfo(); }, onmouseenter() { sel = n; drawInfo(); }, onfocus() { sel = n; drawInfo(); } });
      cell.set(n.id, b); tiles.push(b);
    }
    const face = d.ranks[rank - 1]?.face || d.thumb;
    put(map, h('span.esb-circle', { style: { ...pos(0, 0), 'background-image': ui('circle') }, 'aria-hidden': 'true' }), links,
      h('span.esb-me', { style: pos(0, 0) }, face ? img(face, `${d.name} at ${stars(rank)}`, { w: 128, h: 128, eager: true }) : null, h('span.esb-frame', { style: { 'background-image': ui('portrait') }, 'aria-hidden': 'true' })),
      tiles);
    if (sel && !cell.has(sel.id)) sel = null;
    scale = 0; zoom = 0; placed = false; size(true);
  }
  function drawTiles() {
    for (const [id, b] of cell) {
      const n = byId.get(id), yes = on(n), ready = on(byId.get(n.parent) || root), e = yes ? '-on' : '';
      b.className = `esn${yes ? ' on' : ready ? ' ready' : ''}${sel === n ? ' sel' : ''}`;
      b.setAttribute('aria-label', `${n.label}, ${n.cost} SP, ${n.star}★${yes ? ', learned' : ''}`);
      if (mode === 'plan') b.setAttribute('aria-pressed', String(yes)); else b.removeAttribute('aria-pressed');
      put(b, h('span.esn-a', { style: { 'background-image': [ui(`info${e}`), ui(`frame${n.open ? '-gold' : ''}-${n.open ? 3 : n.star}${e}`), ui(`tile-${n.tile}${e}`)].join(',') }, 'aria-hidden': 'true' }),
        h('span.esn-l', { style: { '--fs': String(Math.max(15, Math.min(22, 240 / short(n).length)).toFixed(1)) } }, short(n)), yes ? null : h('span.esn-c', fmt.num(n.cost)),
        n.open && !yes && !(mode === 'save' && bitOn(mine?.open, n.bit)) ? h('span.esn-k', { style: { 'background-image': ui('lock') }, 'aria-hidden': 'true' }) : null);
    }
    for (const l of map.querySelectorAll('.esb-link')) { const n = byId.get(l.dataset.to), yes = on(n); l.className = `esb-link${yes ? ' on' : on(byId.get(n.parent)) ? ' ready' : ''}`; l.style.backgroundImage = ui(`link-${l.dataset.dir}${yes ? '-on' : ''}`); }
  }
  function drawInfo() {
    for (const [id, b] of cell) b.classList.toggle('sel', id === sel?.id);
    const n = sel;
    if (!n) { put(info, h('p.dim', mode === 'plan' ? 'Tap a node to learn it; the nodes before it are learned too. Tap it again to take it off.' : 'Tap a node to see what it gives.')); return; }
    const yes = on(n), need = path(n).filter(x => x !== n.id && !on(byId.get(x)));
    put(info,
      n.skill?.icon ? img(n.skill.icon, '', { w: 44, h: 44, cls: 'esb-ic' }) : h('span.esb-ic.esb-tile', { style: { 'background-image': ui(`tile-${n.tile}-on`) }, 'aria-hidden': 'true' }),
      h('div', h('p.ab-h', h('span.ab-n', n.label), pill(...KIND[n.kind]), h('span.dim', `${stars(n.star)} · ${n.cost} SP${n.skill?.mp ? ` · ${n.skill.mp} MP` : ''}`), yes ? pill(mode === 'plan' ? 'In your plan' : 'Learned', 'green') : null),
        n.skill?.effects?.length ? h('ul.effects', n.skill.effects.map(e => h('li', rich(e)))) : n.stat ? h('p.ab-t', rich(`${d.name}'s ${n.stat} +${fmt.num(n.v)}: a unit gets 1% of it.`)) : n.el ? h('p.ab-t', rich(`${n.el} resistance +${n.v}%.`)) : null,
        n.open && !yes ? h('p.fine', `Opening it takes ${n.open} Galvanite, then its SP.`) : null,
        !yes && need.length ? h('p.fine', `Comes after ${need.map(x => byId.get(x).label).reverse().join(', ')}.`) : null));
  }
  function drawTop() {
    put(tabs, [['plan', 'My plan'], ['save', 'From your save']].map(([m, t]) => h('button.chip', { type: 'button', role: 'tab', 'aria-selected': String(mode === m), 'aria-pressed': String(mode === m), onclick() { mode = m; if (m === 'save' && mine?.rank && mine.rank !== rank) onRank(Math.min(maxRank, mine.rank)); else draw(); } }, t)));
    put(rankEl, d.ranks.map(r => h('button.chip', { type: 'button', 'aria-pressed': String(r.rank === rank), 'aria-label': `${r.rank} star`, onclick() { if (r.rank !== rank) onRank(r.rank); } }, stars(r.rank))));
    const list = shown().filter(n => n.kind !== 'root' && on(n)), all = shown().length - 1, g = boardGives(list), given = d.ranks.slice(0, rank).reduce((a, r) => a + r.sp, 0);
    const plate = (k, v, x) => h('span.esb-plate', h('b', k), h('span', v), x ? h('small', x) : null);
    put(bar, mode === 'plan'
      ? [plate('SP', fmt.num(g.sp), g.sp > given ? `${fmt.num(g.sp - given)} more than levels give: magicite adds SP` : `of ${fmt.num(given)} from levels at ${stars(rank)}`), plate('Nodes', `${list.length} / ${all}`), g.open ? plate('Galvanite', String(g.open)) : null]
      : mine ? [plate('Yours', `${stars(mine.rank)} Lv ${mine.level}`), mine.board ? plate('Nodes', `${list.length} / ${all}`) : null, mine.sp != null ? plate('SP left', fmt.num(mine.sp)) : null] : null);
    put(acts, mode === 'plan' ? [
      h('button.btn.sm', { type: 'button', disabled: list.length === all || null, onclick() { change(() => shown().forEach(n => n.kind !== 'root' && plan.add(n.id))); } }, `Learn all at ${stars(rank)}`),
      mine?.board ? h('button.btn.sm', { type: 'button', onclick() { change(() => { plan = new Set(d.board.filter(n => n.kind !== 'root' && bitOn(mine.board, n.bit)).map(n => n.id)); }); } }, 'Copy from my save') : null,
      h('button.btn.sm', { type: 'button', disabled: !plan.size || null, onclick() { change(() => { plan = new Set(); }); } }, 'Clear'),
      h('button.btn.sm', { type: 'button', disabled: !undo.length || null, onclick() { plan = new Set(undo.pop()); keepPlan(d.id, plan); draw(); } }, 'Undo')]
      : !isOffline() ? h('p.ab-t', 'Saves belong to the Exvius Offline side: switch to it at the top to see what your esper has learned.')
        : !readAccount() ? h('p.ab-t', h('a', { href: '#/account?tab=save' }, 'Import your save'), ` to see what your ${d.name} has learned.`)
          : !mine ? h('p.ab-t', `Your save does not have ${d.name} yet.`)
            : !mine.board ? h('p.ab-t', 'This save was read before the app knew about boards: ', h('a', { href: '#/account?tab=save' }, 'import it again'), ' to see it.')
              : h('button.btn.sm', { type: 'button', onclick() { undo.push([...plan]); plan = new Set(d.board.filter(n => n.kind !== 'root' && bitOn(mine.board, n.bit)).map(n => n.id)); keepPlan(d.id, plan); mode = 'plan'; draw(); } }, 'Plan from here'));
    // what it adds up to
    const R = d.ranks[rank - 1], lv = mode === 'save' && mine ? Math.min(R.levels, mine.level || 1) : R.levels, stat = k => esperStat(R, k, lv);
    const full = mode === 'plan' || (mine?.board && rank === mine.rank);
    put(gives, full ? [
      h('p.fg-l', `A unit with ${d.name} at ${stars(rank)} Lv ${lv} gets`),
      h('div.esb-stats', STATS.map(k => h('span.esb-stat', { title: `${d.name}'s ${k}: ${fmt.num(Math.floor(stat(k)))}${g.stats[k] ? ` + ${fmt.num(g.stats[k])} from the board` : ''}` }, h('b', k), h('span.num', `+${fmt.num(unitShare(stat(k) + (g.stats[k] || 0), g.boost))}`), g.stats[k] ? h('small', `board +${fmt.num(g.stats[k])}`) : null))),
      h('div.pills', g.boost ? pill(`Stats from espers +${g.boost}%`, 'gold') : null, Object.entries(g.resist).map(([e, v]) => pill(`${e} resist +${v}%`, 'red')))] : null);
  }
  function drawSkills() {
    const list = shown().filter(n => n.skill).sort((a, b) => a.star - b.star || a.cost - b.cost), have = list.filter(on), word = mode === 'plan' ? 'In your plan' : 'Learned';
    const row = n => h('li.ab', { class: n.skill.icon ? null : 'noicon' }, n.skill.icon ? img(n.skill.icon, '', { w: 36, h: 36, cls: 'ab-ic' }) : null, h('div.ab-body',
      h('p.ab-h', h('button.esb-find', { type: 'button', title: 'Show it on the board', onclick() { find(n); } }, h('span.ab-n', n.label)), pill(...KIND[n.kind]), h('span.dim', `${stars(n.star)} · ${n.cost} SP${n.skill.mp ? ` · ${n.skill.mp} MP` : ''}`), on(n) ? pill(word, 'green') : null),
      n.skill.effects.length ? h('ul.effects', n.skill.effects.map(e => h('li', rich(e)))) : null));
    put(skills, h('div.esb-sk', h('h3.sub', `Skills at ${stars(rank)} (${have.length} of ${list.length} ${mode === 'plan' ? 'in your plan' : 'learned'})`),
      h('button.chip.sm', { type: 'button', 'aria-pressed': String(only), disabled: !have.length && !only || null, onclick() { only = !only; drawSkills(); } }, mode === 'plan' ? 'Only my plan' : 'Only learned')),
    h('ul.abs', fold((only ? have : list).map(row), 8, 'skills')));
  }
  function find(n) {
    sel = n; drawInfo();
    const b = cell.get(n.id); view.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (b) view.scrollTo({ left: b.offsetLeft - view.clientWidth / 2, top: b.offsetTop - view.clientHeight / 2, behavior: 'smooth' });
  }
  function draw() {
    build(); drawTop(); drawTiles(); drawInfo(); drawSkills();
    const nodes = shown().filter(n => n.kind !== 'root' && on(n)), top = d.ranks[rank - 1].levels;
    // your own esper counts at its level, at the star rank you have it at; everything else at the rank's last level
    onLearn?.({ mode, nodes, gives: boardGives(nodes), count: nodes.length, level: mode === 'save' && mine?.rank === rank ? Math.min(top, mine.level || 1) : top });
  }
  draw();
  return { el, setRank(n) { if (n !== rank) { rank = n; draw(); } } };
}
