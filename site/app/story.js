// story.js: the story tracker (Account > Story) and the story map (#/map).
// What there is to do comes from data/story.json and data/campaign.json (tools/<game>-story.mjs, <game>-save.mjs); what is done
// comes from the imported save (account.story) plus what the reader ticks by hand (kept on this device, "story.hand").
//
// Spoilers: a place the save has not opened is "???" everywhere (map, lists, search, "what to do next"), with no name, picture
// or reward. "Show future places" is off until the reader turns it on and confirms the warning ("story.spoil").
import { G, load, h, img, fmt, store, ask, onInput, asset, put } from './core.js';
import { section, why, quick, pill } from './views.js';
import { near } from './search-index.js';
import { elPic } from './bestiary.js';
import { scoped, isOffline, setMode } from './offline.js';
import { nm, asIs, LANG } from './i18n.js';

const pct = (a, b) => (b ? Math.floor((a / b) * 1000) / 10 : 0);
const HIDDEN = '???';
const townName = t => (LANG === 'ja' && t.ja) || t.n; // the game's own Japanese name

/* =========================================================
   The model: every place with what it holds, and the state of each thing
   ========================================================= */
let dataP = null;
const data = () => (dataP ??= Promise.all([load('data/campaign.json'), load('data/story.json'), load('data/items.json'), load('data/espers.json'), load('data/story-places.json').catch(() => null)]).then(([C, S, I, E, info]) => {
  if (!C || !S) { dataP = null; return null; }
  const places = new Map(), worlds = [], where = new Map();
  for (const w of C.worlds) {
    const W = { id: w.id, name: w.name, jpOnly: w.jpOnly, map: S.worlds[w.id] || '', regions: [], list: [], free: !S.worlds[w.id] };
    for (const r of w.regions) {
      const R = { id: r.id, name: r.name, w: W, ...S.regions[r.id], areas: [], list: [] };
      for (const s of r.subs) {
        const A = { id: s.id, name: s.name, r: R, w: W, ...S.areas[s.id], map: S.maps['area_' + s.id] ? 'area_' + s.id : '', list: [] };
        for (const [id, name, ms] of s.d) A.list.push({ id: 'd' + id, name, a: A, ms, ...S.d[id] });
        for (const [id, t] of Object.entries(S.towns)) if (t.a === s.id) A.list.push({ id: 't' + id, name: townName(t), en: t.n, town: id, a: A, ms: [], p: t.p, g: t.g, r: t.r });
        for (const p of A.list) { Object.assign(p, { qs: [], cs: [], es: [] }); places.set(p.id, p); }
        R.areas.push(A); R.list.push(...A.list);
      }
      W.regions.push(R); W.list.push(...R.list);
    }
    worlds.push(W);
  }
  const other = []; // side quests that start in no story place (event towns)
  for (const q of S.quests) { const p = places.get(q.p); if (p) p.qs.push(q); else other.push(q); q.at = p || null; q.town = p ? null : S.towns[q.p.slice(1)] || null; }
  const chests = S.chests.map(([ids, p, sw, silver, rw, note, m, no]) => ({ id: ids[0], ids, at: places.get(p), sw, silver, rw, note, m, no })).filter(c => c.at);
  for (const c of chests) { c.at.cs.push(c); where.set('c' + c.id, c.at); }
  for (const q of S.quests) if (q.at) where.set('q' + q.id, q.at);
  for (const [e, d] of Object.entries(S.espers)) { const p = places.get('d' + d); if (p) p.es.push({ id: e, name: E.rows[e][0], thumb: E.rows[e][2], at: p }); }
  // a town with nothing to do in it and no way in is a stage set of the game's, not a place to visit
  for (const W of worlds) for (const l of [W, ...W.regions, ...W.regions.flatMap(r => r.areas)]) l.list = l.list.filter(p => !p.town || p.g || p.qs.length || p.cs.length);
  const missionName = new Map(); for (const p of places.values()) for (const m of p.ms) missionName.set(m[0], [m[1], p]);
  return { C, S, I: I.rows, info: info || {}, missionName, worlds, places, other, chests, where, boxes: S.boxes, rounds: S.rounds };
}));

async function model(acc) {
  const D = await data();
  if (!D) return null;
  const st = acc?.story || null, on = new Set(Object.entries(st?.sw || {}).flatMap(([t, l]) => l.map(b => `${t}:${b}`)));
  const done = new Set(acc?.cleared?.m || []), chal = acc?.cleared?.c || {}, opened = new Set(st?.ch || []), books = new Set(st?.bk || []), seen = new Set(st?.t || []), espers = new Set((acc?.espers || []).map(e => e.id));
  let hand = store.get(scoped('story.hand'), {}) || {}, openMemo = new Map();
  const M = { ...D, acc, saved: !!st, get handN() { return Object.keys(hand).length; } };
  M.mission = id => done.has(id) || !!hand['m' + id];
  M.chal = m => (hand['h' + m[0]] ? m[2] : Math.min(m[2], chal[m[0]]?.length || 0));
  M.pips = m => (hand['h' + m[0]] ? Array.from({ length: m[2] }, (_, i) => i) : chal[m[0]] || []);
  M.quest = q => { // 0 to do, 1 in progress, 2 done
    const s = q.st.map(x => st?.q?.[x[0]] || 0), save = s.length && s.every(x => x === 2) ? 2 : s.some(Boolean) ? 1 : 0;
    return Math.max(save, hand['q' + q.id] || 0); };
  M.step = (q, x) => (M.quest(q) === 2 ? 2 : st?.q?.[x[0]] || 0);
  M.chest = c => on.has(c.sw) || c.ids.some(i => opened.has(i)) || !!hand['c' + c.id];
  M.box = b => on.has(b.sw) || !!hand['b' + b.id];
  M.key = b => !!(b.key && st?.k?.[b.key.slice(1)]) || (!M.box(b) && b.at.some(x => (x[0] === 'c' ? M.chest(D.chests.find(c => c.id === x.slice(1))) : M.quest(D.S.quests.find(q => q.id === x.slice(1))) === 2)));
  M.book = id => books.has(id);
  M.esper = e => espers.has(e.id) || !!hand['e' + e.id];
  M.round = id => !!(st?.col?.[id]) || !!hand['r' + id];
  M.town = p => !p.town || seen.has(p.town) || !!hand['t' + p.town];
  // from the save, so not to be unticked here
  M.fixed = k => { const id = k.slice(1); switch (k[0]) {
    case 'm': return done.has(id); case 'h': return false; case 'b': return on.has(D.boxes.find(b => b.id === id)?.sw); case 'e': return espers.has(id); case 'r': return !!st?.col?.[id]; case 't': return seen.has(id);
    case 'c': { const c = D.chests.find(x => x.id === id); return on.has(c.sw) || c.ids.some(i => opened.has(i)); }
    default: return false; } };
  M.mark = (k, v) => { hand = { ...hand }; if (v) hand[k] = v; else delete hand[k]; store.set(scoped('story.hand'), hand); openMemo = new Map(); dispatchEvent(new CustomEvent('story-change')); };
  M.clearHand = () => { hand = {}; store.set(scoped('story.hand'), hand); openMemo = new Map(); dispatchEvent(new CustomEvent('story-change')); };
  // a switch is on in the save, or a mission that turns it on is ticked
  const flips = k => on.has(k) || (D.S.opens[k] || []).some(M.mission), pass = g => !g || g.split('|').some(flips);
  // Open, as the game has it: the region's, the area's and the place's own switch are on. The first place of a later season has
  // no switch of its own, so it waits for one that has. Without the save's switches: also once the place before it is cleared.
  M.open = p => {
    if (openMemo.has(p)) return openMemo.get(p);
    openMemo.set(p, false);
    const { a } = p, first = D.worlds[0], gated = [a.r.g, a.g, p.g].filter(Boolean);
    let ok = p.ms.some(m => M.mission(m[0])) || (p.town && M.town(p)) || a.w.free;
    if (!ok && gated.every(pass)) ok = gated.length > 0 || a.w === first;
    if (!ok && !p.town) { const l = a.w.list.filter(x => !x.town), i = l.indexOf(p); ok = i > 0 && l[i - 1].ms.some(m => hand['m' + m[0]]); }
    openMemo.set(p, ok); return ok; };
  // a mission has its own switch too: an exploration, or a chest in it, that opens later in the story is not listed before
  M.missionOpen = id => M.mission(id) || pass(D.S.mg[id]);
  M.seeMission = id => M.spoil() || M.missionOpen(id);
  M.seeChest = c => M.spoil() || !c.m || M.chest(c) || M.missionOpen(c.m);
  M.spoil = () => store.get(scoped('story.spoil'), false) === true;
  M.show = p => M.spoil() || M.open(p);
  M.any = l => l.list.some(M.open); // a world, region or area with an open place
  M.showAny = l => M.spoil() || M.any(l);
  M.questOpen = q => (q.at ? M.open(q.at) && (!q.g || pass(q.g)) : pass(q.g) && (!q.town || pass(q.town.g))) || M.quest(q) > 0;
  M.name = l => (M.showAny(l) ? nm(l.name) : HIDDEN);
  M.pname = p => (M.show(p) ? nm(p.name) : HIDDEN);
  // what counts: only places the reader may see, so a total never gives away how much is still to come
  M.count = list => {
    const n = { m: [0, 0], h: [0, 0], q: [0, 0, 0], c: [0, 0], e: [0, 0], t: [0, 0] };
    for (const p of list) if (M.show(p)) {
      for (const m of p.ms) if (M.seeMission(m[0])) { n.m[1]++; if (M.mission(m[0])) n.m[0]++; n.h[1] += m[2]; n.h[0] += M.chal(m); }
      for (const q of p.qs) { const s = M.quest(q); if (!M.spoil() && !M.questOpen(q)) continue; n.q[1]++; if (s === 2) n.q[0]++; if (s === 1) n.q[2]++; }
      for (const c of p.cs) if (M.seeChest(c)) { n.c[1]++; if (M.chest(c)) n.c[0]++; }
      for (const e of p.es) { n.e[1]++; if (M.esper(e)) n.e[0]++; }
      if (p.town) { n.t[1]++; if (M.town(p)) n.t[0]++; }
    }
    return n; };
  M.left = p => { const n = M.count([p]); return { q: n.q[1] - n.q[0], c: n.c[1] - n.c[0], m: n.m[1] - n.m[0], h: n.h[1] - n.h[0], e: n.e[1] - n.e[0], t: n.t[1] - n.t[0] }; };
  M.state = p => { const n = M.count([p]), d = n.m[0] + n.h[0] + n.q[0] + n.c[0] + n.e[0] + n.t[0], t = n.m[1] + n.h[1] + n.q[1] + n.c[1] + n.e[1] + n.t[1]; return !M.open(p) ? 'far' : d >= t ? 'done' : d ? 'part' : 'none'; };
  return M;
}

/* =========================================================
   Shared pieces
   ========================================================= */
const bar = (a, b) => h('span.cp-bar', { 'data-tone': a >= b ? 'green' : 'gold', role: 'img', 'aria-label': `${fmt.num(a)} of ${fmt.num(b)}` }, h('span.cp-bar-f', { style: { width: `${Math.min(100, pct(a, b))}%` } }));
function rewardEl(M, [key, n, name, recipe]) {
  const r = key && M.I[key], label = r ? nm(r[0]) : nm(name || 'Reward');
  const kids = [r?.[4] ? img(r[4], '', { w: 28, h: 28, cls: 'ic' }) : name === 'Lapis' && !key ? img(G.cfg.currency.premium.icon, '', { w: 28, h: 28, cls: 'ic' }) : null, recipe ? h('span.xt', 'Recipe') : null, h('span', asIs(label)), n > 1 ? h('span.mat-n', asIs(`×${fmt.num(n)}`)) : null];
  return key ? h('a.ilink', { href: '#/item/' + key }, kids) : h('span.ilink.dead', kids);
}
const plainName = (M, [key, , name]) => (key && M.I[key]?.[0]) || name || '';
const own = (en, ja) => asIs(LANG === 'ja' && ja ? ja : en); // the game's own text: English, or Japanese for Japanese readers

// Ticking is off until the reader turns it on (owner, 2026-12-31: a tap meant to read more changed the state). Until then a mark
// only shows how things stand, and a tap on the row opens what there is to know.
const editing = () => store.get(scoped('story.edit'), false) === true;
const editBox = () => { const i = h('input', { type: 'checkbox', checked: editing() || null, onchange() { store.set(scoped('story.edit'), i.checked); dispatchEvent(new CustomEvent('story-change', { detail: 'edit' })); } }); return h('label.st-edit', i, h('span', 'Let me tick things off by hand')); };
const follow = e => { if (editing() || e.target.closest('a, button, summary')) return; e.currentTarget.querySelector('a.ilink')?.click(); };

// a tick box. What the save says stays as it is; the rest can be ticked and unticked
function tick(M, key, isDone, label) {
  if (!editing()) return h('span.st-tick', { role: 'img', 'aria-label': isDone() ? 'Done' : 'To do', 'aria-checked': null, 'data-on': isDone() ? '' : null });
  const fixed = isDone() && M.fixed(key);
  const b = h('button.st-tick', { type: 'button', role: 'checkbox', 'aria-checked': String(isDone()), 'aria-label': label, 'aria-disabled': fixed ? 'true' : null, title: fixed ? 'From your save' : 'Tick or untick by hand',
    onclick(e) { e.preventDefault(); e.stopPropagation(); if (fixed) return; M.mark(key, isDone() ? 0 : 1); b.setAttribute('aria-checked', String(isDone())); b.closest('[data-state]')?.setAttribute('data-state', isDone() ? 'done' : 'none'); } });
  return b;
}
const QSTATE = [['none', 'To do'], ['part', 'In progress'], ['done', 'Done']];
function questTick(M, q) {
  if (!editing()) { const [k, l] = QSTATE[M.quest(q)]; return h('span.st-q', { 'data-state': k }, l); }
  const saveState = () => { const l = q.st.map(x => M.acc?.story?.q?.[x[0]] || 0); return l.length && l.every(x => x === 2) ? 2 : l.some(Boolean) ? 1 : 0; };
  const fixed = saveState() === 2, b = h('button.st-q', { type: 'button', 'aria-disabled': fixed ? 'true' : null, title: fixed ? 'From your save' : 'Tap to change: to do, in progress, done',
    onclick(e) { e.preventDefault(); e.stopPropagation(); if (fixed) return; const s = M.quest(q), next = s === 2 ? saveState() : s + 1; M.mark('q' + q.id, next > saveState() ? next : 0); paint(); b.closest('.st-row')?.setAttribute('data-state', QSTATE[M.quest(q)][0]); } });
  const paint = () => { const [k, l] = QSTATE[M.quest(q)]; b.dataset.state = k; put(b, l); };
  paint(); return b;
}
// "not reached yet": what stands in for a hidden place, with the way to turn spoilers on
export async function askSpoil(M) {
  if (M.spoil()) { store.set(scoped('story.spoil'), false); dispatchEvent(new CustomEvent('story-change', { detail: 'spoil' })); return; }
  if (await ask({ title: 'Spoiler warning', text: 'This shows places, quests, bosses and rewards you have not reached in the story yet. It can spoil the story for you. You can hide them again at any time.', yes: 'Show spoilers', no: 'Keep hidden' })) {
    store.set(scoped('story.spoil'), true); dispatchEvent(new CustomEvent('story-change', { detail: 'spoil' })); }
}
const spoilButton = M => h('button.btn.sm.ghost.st-spoil', { type: 'button', 'aria-pressed': String(M.spoil()), onclick() { askSpoil(M); } }, M.spoil() ? 'Hide future places' : 'Show future places');
const spoilNote = M => (M.spoil() ? h('p.st-warn', { role: 'note' }, 'Spoilers are on: places you have not reached yet are shown.') : null);

/* ---------- everything in one place: missions, side quests, chests, espers ---------- */
const matches = (state, filter) => filter === 'all' || state === filter || (filter === 'none' && state === 'part');
function questRow(M, q, withPlace) {
  const s = M.quest(q), locked = !M.questOpen(q);
  const body = h('div.st-b');
  const fill = () => { if (body.childElementCount) return; body.append(
    q.pre ? h('p.st-need', h('b', 'Needed first:'), ' ', asIs(q.pre)) : '',
    h('ol.st-steps', q.st.map(x => h('li', { 'data-state': QSTATE[M.step(q, x)][0] }, x[4] ? h('b.st-goal', asIs(x[4])) : x[1] && x[1] !== q.n ? h('b.st-goal', asIs(x[1])) : null, x[2] ? h('p.st-say', own(x[2], x[3])) : null, x[5] ? h('p.st-how', h('span.st-tag', 'How'), asIs(x[5])) : null))),
    q.rw.length ? h('div.st-rw', h('span.st-tag', 'Reward'), q.rw.map(r => rewardEl(M, r))) : ''); };
  const det = h('details.st-row.st-quest', { 'data-state': QSTATE[s][0], ontoggle() { if (det.open) fill(); } },
    h('summary', questTick(M, q), h('span.st-n', own(q.n, q.ja), withPlace ? h('span.st-at', q.at ? asIs(M.pname(q.at)) : asIs(q.town ? nm(townName(q.town)) : '')) : null), locked ? pill('Not open yet', 'steel') : null, h('span.st-more', { 'aria-hidden': 'true' })), body);
  return det;
}
const chestRow = (M, c) => h('li.st-row.st-chest', { 'data-state': M.chest(c) ? 'done' : 'none', onclick: follow }, tick(M, 'c' + c.id, () => M.chest(c), 'Already opened'),
  h('span.st-n', c.rw.map(r => rewardEl(M, r)), c.silver ? pill('Magic Key', 'steel', { title: 'A silver chest: it takes a Magic Key to open' }) : null, c.no && M.info[c.at.id]?.mp?.some(m => m[0] === 'c') ? h('span.st-hint', c.no[0] === 's' ? `Blue number ${c.no.replace(/s/g, '').split(',').join(' / ')} on the chest map` : `Number ${c.no.split(',').join(' / ')} on the chest map`) : null, c.note ? h('span.st-hint', asIs(c.note)) : null));
// what the game and the wiki say about a mission, fetched when the first one is opened
let missionsP = null;
const missionInfo = () => (missionsP ??= load('data/story-missions.json').catch(() => { missionsP = null; return null; }));
const thingEl = (M, [key, n, name, recipe]) => (key?.[0] === 'u' ? h('a.ilink', { href: '#/unit/' + key.slice(1) }, h('span', asIs(nm(name)))) : rewardEl(M, [key, n, name, recipe]));
const foeEl = ([id, name]) => (id ? h('a', { href: '#/enemy/' + id }, asIs(nm(name))) : h('span', asIs(nm(name))));
const inLang = ([en, ja, es, id]) => asIs({ ja, es, id }[LANG] || en); // texts that carry their own translations
const span2 = v => asIs([v].flat().map(n => fmt.num(n)).join('–'));
const bossEl = ([id, name, lv, hp, weak]) => h('li', foeEl([id, name]), lv ? h('span.dim', 'Lv ', span2(lv)) : null, hp ? h('span.dim', 'HP ', span2(hp)) : null, weak ? h('span.st-weak', h('span.dim', 'Weak to'), weak.map(e => elPic(e, 18))) : null);
const lootEl = (M, [k, n]) => (k ? h('a', { href: (k[0] === 'u' ? '#/unit/' + k.slice(1) : '#/item/' + k) }, asIs(nm(k[0] === 'u' ? n || k : M.I[k]?.[0] || n || k))) : h('span', asIs(nm(n))));
const GRADE = ['', 'Beginner', 'Intermediate', 'Advanced'], RANK = ['', 'D', 'C', 'B', 'A', 'S'];
async function roundBody(id, body) {
  const D = await missionInfo(), o = D?.o?.[id];
  put(body, ...(o ? [o.bo ? line('Boss', h('ul.st-boss', o.bo.map(i => bossEl(D.f[i])))) : null, o.wi ? line('With the boss', commas(o.wi.map(i => foeEl(D.f[i])))) : null, o.mo ? line('Enemies', commas(o.mo.map(i => foeEl(D.f[i])))) : null].filter(Boolean) : [h('p.dim', D ? 'The enemies of this round are not on record.' : 'The details did not load. Check the connection and try again.')]));
}
const roundRow = (M, id, rw) => { const body = h('div.st-b'), det = h('details', { ontoggle() { if (det.open && !body.childElementCount) roundBody(id, body); } },
  h('summary', tick(M, 'r' + id, () => M.round(id), 'Boss beaten'), h('span.st-n.st-round', h('b', GRADE[id[0]], asIs(` ${RANK[+id.slice(1, 3)]}-${+id.slice(3)}`)), rw.map(r => rewardEl(M, r))), h('span'), h('span.st-more', { 'aria-hidden': 'true' })), body);
  return h('li.st-row.st-mission', { 'data-state': M.round(id) ? 'done' : 'none' }, det); };
const line = (label, kids) => h('div.st-fact', h('span.st-tag', label), h('span.st-fact-l', kids));
const commas = l => l.flatMap((x, i) => (i ? [asIs(LANG === 'ja' ? '、' : ', '), x] : [x]));
async function missionBody(M, m, body) {
  const D = await missionInfo(), o = D?.m[m[0]];
  if (!o) { put(body, h('p.dim', D ? 'Nothing more is on record for this mission.' : 'The details did not load. Check the connection and try again.')); return; }
  const won = new Set(M.pips(m));
  put(body, h('p.st-facts', o.e ? h('span', 'Energy ', h('b', asIs(fmt.num(o.e)))) : null, o.b ? h('span', 'Battles ', h('b', asIs(fmt.num(o.b)))) : null, o.x ? h('span', 'Rank EXP ', h('b', asIs(fmt.num(o.x)))) : null, o.g ? h('span', 'Gil ', h('b', asIs(fmt.num(o.g)))) : null),
    o.c ? h('ul.st-chal', o.c.map(([t, r], i) => h('li', { 'data-on': won.has(i) ? '' : null }, h('span.st-chal-m', { role: 'img', 'aria-label': won.has(i) ? 'Done' : 'To do' }), h('span', inLang(D.t[t])), r ? thingEl(M, r) : null))) : null,
    o.r ? line('Reward', o.r.map(r => thingEl(M, r))) : null, o.bo ? line('Boss', h('ul.st-boss', o.bo.map(i => bossEl(D.f[i])))) : null, o.mo ? line('Enemies', commas(o.mo.map(i => foeEl(D.f[i])))) : null,
    o.dr ? line('Drops', commas(o.dr.map(i => lootEl(M, D.d[i])))) : null, o.st ? line('Only by stealing', commas(o.st.map(i => lootEl(M, D.d[i])))) : null);
}
const missionRow = (M, m, nx) => {
  const pips = () => { const set = new Set(M.pips(m)), dots = Array.from({ length: m[2] }, (_, i) => h('i', { class: set.has(i) ? 'on' : null })), label = `${set.size} of ${m[2]} challenges`;
    if (!editing()) return h('span.cp-pips.st-pips', { role: 'img', 'aria-label': label }, dots);
    return h('button.cp-pips.st-pips', { type: 'button', title: 'Challenges won. Tap to mark them all', 'aria-label': label, onclick(e) { e.preventDefault(); e.stopPropagation(); if ((M.acc?.cleared?.c?.[m[0]]?.length || 0) >= m[2]) return; const all = M.chal(m) >= m[2]; M.mark('h' + m[0], all ? 0 : 1); this.replaceWith(pips()); } }, dots); };
  const body = h('div.st-b'), det = h('details', { ontoggle() { if (det.open) missionBody(M, m, body); } },
    h('summary', tick(M, 'm' + m[0], () => M.mission(m[0]), 'Cleared'), h('span.st-n', m[1], m[3] === 'x' ? h('span.dim.small', ' · exploration') : null, nx === m[0] ? h('span.cp-m-nx', ' up next') : null), m[2] ? pips() : h('span'), h('span.st-more', { 'aria-hidden': 'true' })), body);
  return h('li.st-row.st-mission', { 'data-state': M.mission(m[0]) ? 'done' : 'none', class: nx === m[0] ? 'next' : null }, det);
};

/* ---------- what there is to know about a place: its story, its marked maps, its shops ---------- */
const MAPNAME = { c: 'Chest map', q: 'Side quest map', e: 'Enemy map' };
function placeInfo(M, p) {
  const o = M.info[p.id] || {}, after = [...new Set((p.g || '').split('|').flatMap(k => M.S.opens[k] || []))].map(id => M.missionName.get(id)).filter(x => x && (M.spoil() || M.show(x[1])))[0];
  const fold = (title, n, fill) => { const box = h('div.st-in'), d = h('details.st-fold', { ontoggle() { if (d.open && !box.childElementCount) put(box, fill()); } }, h('summary', h('span', title), n ? h('span.dim', asIs(String(n))) : null, h('span.st-more', { 'aria-hidden': 'true' })), box); return d; };
  const pic = ([k, file, w, hh]) => { const b = h('button.gd-map', { type: 'button', 'aria-expanded': 'false', title: 'Tap to enlarge', onclick() { b.setAttribute('aria-expanded', String(b.classList.toggle('big'))); } }, img('assets/maps/wiki/' + file, MAPNAME[k], { w, h: hh })); return h('figure.gd-fig', b, h('figcaption', MAPNAME[k])); };
  const say = { ja: o.ja, es: o.es, id: o.id }[LANG] || o.d || o.ja, sells = (o.sh || []).filter(x => x[1]), makes = (o.sh || []).filter(x => !x[1]);
  const kids = [say ? h('p.st-about', asIs(say)) : null, after ? h('p.st-after', h('span.st-tag', 'Opens after'), asIs(nm(after[0]))) : null,
    o.mp ? fold('Marked maps', o.mp.length, () => [h('div.st-maps', o.mp.map(pic)), h('p.fine', 'Maps from the FFBE Wiki (CC BY-SA).')]) : null,
    sells.length ? fold('Shops', sells.length, () => sells.map(([n, l]) => h('div.st-shop', h('h4.st-ah', n), h('ul.st-goods', l.map(([key, name, recipe, gil]) => h('li', rewardEl(M, [key, 1, name, recipe]), gil ? h('span.st-gil', `${fmt.num(gil)} gil`) : null)))))) : null,
    makes.length ? h('p.st-after', h('span.st-tag', 'Crafting'), commas(makes.map(x => h('span', x[0])))) : null,
    o.ga ? fold('Gathering points', o.ga.length, () => h('ul.st-goods', o.ga.map(([key, name]) => h('li', rewardEl(M, [key, 1, name]))))) : null].filter(Boolean);
  return kids.length ? h('div.st-know', kids) : null;
}
const esperRow = (M, e) => h('li.st-row', { 'data-state': M.esper(e) ? 'done' : 'none', onclick: follow }, tick(M, 'e' + e.id, () => M.esper(e), 'Owned'), h('span.st-n', h('a.ilink', { href: '#/esper/' + e.id }, img(e.thumb, '', { w: 32, h: 32 }), h('span', nm(e.name)))));

// kind: all | q | c | m; filter: all | none | part | done
export function placeBody(M, p, { kind = 'all', filter = 'all', hit = null, nx = null, info = true } = {}) {
  if (!M.show(p)) return [h('p.dim', 'You have not reached this place yet. Keep playing the story to uncover it.')];
  const out = [], sec = (title, n, list) => list.length && out.push(h('div.st-sec', h('h3.sub', title, h('span.dim', ' ', n)), list));
  const want = k => kind === 'all' || kind === k, ok = (x, s) => matches(s, filter) && (!hit || hit(x));
  const n = M.count([p]);
  if (want('q')) { const l = p.qs.filter(q => (M.spoil() || M.questOpen(q)) && ok(q, QSTATE[M.quest(q)][0])); sec('Side quests', `${n.q[0]}/${n.q[1]}`, l.map(q => questRow(M, q))); }
  if (want('c')) { const l = p.cs.filter(c => M.seeChest(c) && ok(c, M.chest(c) ? 'done' : 'none')); if (l.length) sec('Chests', `${n.c[0]}/${n.c[1]}`, [h('ul.st-list', l.map(c => chestRow(M, c)))]); }
  if (want('m')) { const l = p.ms.filter(m => M.seeMission(m[0]) && ok(m, M.mission(m[0]) && M.chal(m) >= m[2] ? 'done' : M.mission(m[0]) ? 'part' : 'none')); if (l.length) sec('Missions', `${n.m[0]}/${n.m[1]}`, [h('ul.st-list', l.map(m => missionRow(M, m, nx)))]); }
  if (kind === 'all') { const l = p.es.filter(e => ok(e, M.esper(e) ? 'done' : 'none')); if (l.length) sec('Espers', `${n.e[0]}/${n.e[1]}`, [h('ul.st-list', l.map(e => esperRow(M, e)))]); }
  if (kind === 'all' && p.town && !hit && matches(M.town(p) ? 'done' : 'none', filter)) out.unshift(h('ul.st-list', h('li.st-row', { 'data-state': M.town(p) ? 'done' : 'none' }, tick(M, 't' + p.town, () => M.town(p), 'Visited'), h('span.st-n', 'Visited this town'))));
  if (kind === 'all' && !hit && info) { const k = placeInfo(M, p); if (k) out.unshift(k); }
  if (!hit && filter !== 'done' && (p.ms.some(m => !M.seeMission(m[0])) || p.qs.some(q => !M.spoil() && !M.questOpen(q)))) out.push(h('p.st-far', h('b', HIDDEN), ' ', 'More opens here later in the story.'));
  return out;
}
const mapHref = p => `#/map?w=${p.a.w.id}&a=${p.a.id}&p=${p.id}`;
const COUNTS = [['q', 'Side quests'], ['c', 'Chests'], ['m', 'Missions'], ['h', 'Challenges']];
function counters(n, kind = 'all') {
  return h('span.st-counts', COUNTS.filter(([k]) => n[k][1] && (kind === 'all' || kind === k || (kind === 'm' && k === 'h'))).map(([k, l]) => h('span', { 'data-full': n[k][0] >= n[k][1] ? '' : null }, h('span.st-cl', l), h('b', asIs(`${fmt.num(n[k][0])}/${fmt.num(n[k][1])}`)))));
}
const sum = (n, kind) => (kind === 'all' ? [n.q[0] + n.c[0] + n.m[0] + n.h[0] + n.e[0] + n.t[0], n.q[1] + n.c[1] + n.m[1] + n.h[1] + n.e[1] + n.t[1]] : kind === 'm' ? [n.m[0] + n.h[0], n.m[1] + n.h[1]] : [n[kind][0], n[kind][1]]);

/* =========================================================
   Account > Story
   ========================================================= */
const KINDS = [['all', 'Everything'], ['q', 'Side quests'], ['c', 'Chests'], ['m', 'Missions'], ['k', 'Vault strongboxes'], ['r', 'Recipes'], ['e', 'Espers'], ['o', 'Colosseum']];
const FILTERS = [['all', 'All'], ['none', 'Still to do'], ['part', 'In progress'], ['done', 'Done']];

export async function storyPanel(acc, extra = {}) {
  const M = await model(acc);
  if (!M) return h('p.dim', 'The story data did not load. Check the connection and reload the page.');
  const root = h('div.st');
  let kind = store.get(scoped('story.kind'), 'all'), filter = store.get(scoped('story.filter'), 'all'), query = '';
  if (!KINDS.some(k => k[0] === kind)) kind = 'all'; if (!FILTERS.some(k => k[0] === filter)) filter = 'all';
  const all = () => M.worlds.filter(w => !w.free).flatMap(w => w.list); // the seasons; Story Events have their own chip
  const cur = () => M.worlds.filter(w => !w.free && M.any(w) && w.list.some(p => M.open(p) && p.ms.some(m => !M.mission(m[0]))))[0] || M.worlds[0];
  let world = cur().id;
  const nextMission = () => { for (const w of M.worlds) if (!w.free) for (const p of w.list) if (M.open(p)) for (const m of p.ms) if (m[3] !== 'x' && !M.mission(m[0]) && M.missionOpen(m[0])) return [m, p]; return null; };

  /* ---------- the numbers ---------- */
  const stats = h('div.answers.cp-answers');
  const drawStats = () => {
    const n = M.count(all()), qs = M.other.filter(q => M.questOpen(q)), qd = n.q[0] + qs.filter(q => M.quest(q) === 2).length, qt = n.q[1] + qs.length, qp = n.q[2] + qs.filter(q => M.quest(q) === 1).length, bd = M.boxes.filter(M.box).length;
    const small = M.spoil() ? 'in the whole story' : 'in places you have reached';
    put(stats, quick('Story missions', h('b.big', asIs(`${fmt.num(n.m[0])}/${fmt.num(n.m[1])}`)), small), quick('Side quests', h('b.big', asIs(`${fmt.num(qd)}/${fmt.num(qt)}`)), qp ? `${fmt.num(qp)} in progress` : small),
      quick('Chests', h('b.big', asIs(`${fmt.num(n.c[0])}/${fmt.num(n.c[1])}`)), small), quick('Vault strongboxes', h('b.big', asIs(fmt.num(bd))), 'opened'), quick('Challenges', h('b.big', asIs(`${fmt.num(n.h[0])}/${fmt.num(n.h[1])}`)), small)); };

  /* ---------- what to do next: only things that can be done now ---------- */
  const next = h('ul.st-next');
  let nextAll = false;
  const drawNext = () => {
    const l = [], add = (tag, tone, text, at, href) => l.push(h('li', h('a.st-go', { href }, pill(tag, tone), h('span.st-go-t', text), at ? h('span.st-go-at', at) : null)));
    const nm1 = nextMission();
    if (nm1) add('Story', 'gold', asIs(nm1[0][1]), asIs([nm1[1].a.w.name, nm1[1].a.name, nm1[1].name].map(nm).join(' › ')), mapHref(nm1[1]));
    const open = all().filter(M.open), qs = open.flatMap(p => p.qs).filter(M.questOpen);
    for (const q of qs) if (M.quest(q) === 1) add('In progress', 'cyan', own(q.n, q.ja), asIs(nm(q.at.name)), mapHref(q.at));
    for (const b of M.boxes) if (!M.box(b) && M.key(b)) add('Strongbox', 'violet', h('span', 'You have ', asIs(nm(plainName(M, b.need[0]))), ': open its strongbox'), b.v ? asIs(nm(b.v)) : null, '#/item/' + (b.rw[0]?.[0] || b.key));
    for (const q of qs) if (!M.quest(q)) add('Side quest', 'green', own(q.n, q.ja), asIs(nm(q.at.name)), mapHref(q.at));
    for (const p of open) { const n = M.left(p).c; if (n) add('Chests', 'steel', `${n} ${n === 1 ? 'chest' : 'chests'} left`, asIs(nm(p.name)), mapHref(p)); }
    for (const p of open) for (const e of p.es) if (!M.esper(e)) add('Esper', 'red', nm(e.name), asIs(nm(p.name)), '#/esper/' + e.id);
    const show = nextAll ? l : l.slice(0, 6);
    put(next, l.length ? show : h('li.dim', 'Everything in the places you have reached is done.'),
      l.length > 6 ? h('li', h('button.more-btn', { type: 'button', onclick() { nextAll = !nextAll; drawNext(); } }, nextAll ? 'Show fewer' : `Show all ${l.length}`)) : null); };

  /* ---------- the lists ---------- */
  const list = h('div.st-out'), worldChips = h('div.fg-chips.cp-worlds', { role: 'group', 'aria-label': 'World' });
  const input = h('input.search-in.local', { type: 'search', placeholder: 'Find a quest, a chest item or a place', 'aria-label': 'Find a quest, a chest item or a place', autocomplete: 'off', enterkeyhint: 'search' });
  const chips = (all2, get, set, label) => { const box = h('div.fg-chips', { role: 'group', 'aria-label': label }); const draw = () => put(box, all2.map(([k, l]) => h('button.chip', { type: 'button', 'aria-pressed': String(get() === k), onclick() { set(k); draw(); drawList(); } }, l))); draw(); return box; };
  const kindChips = chips(KINDS, () => kind, k => { kind = k; store.set(scoped('story.kind'), k); }, 'What to list');
  const filterChips = chips(FILTERS, () => filter, k => { filter = k; store.set(scoped('story.filter'), k); }, 'State');

  const nowOpen = new Set();
  const placeRow = (p, o) => {
    const body = h('div.cp-reg-b'), head = h('span.st-ph');
    const drawHead = () => { const n = M.count([p]); put(head, h('span.cp-reg-t', asIs(M.pname(p))), p.town && M.show(p) ? pill('Town', 'cyan') : null, M.show(p) ? counters(n, kind) : null, M.show(p) ? bar(...sum(n, kind)) : null); };
    const fill = () => put(body, p.p && p.a.map && M.show(p) ? h('p.st-tomap', h('a.btn.xs', { href: mapHref(p) }, 'Show on the map')) : null, placeBody(M, p, { kind, filter, nx: nextMission()?.[0][0], ...o }));
    const det = h('details.st-place', { 'data-state': M.state(p), open: o?.hit || nowOpen.has(p.id) || null, ontoggle() { if (det.open) { nowOpen.add(p.id); if (!body.childElementCount) fill(); } else nowOpen.delete(p.id); } }, h('summary', head), body);
    det.refresh = () => { drawHead(); det.dataset.state = M.state(p); };
    drawHead(); if (o?.hit || nowOpen.has(p.id)) fill();
    return det; };
  // a place is listed when it has something of the chosen kind in the chosen state
  const holds = p => { if (!M.show(p)) return false; if (filter === 'all') return sum(M.count([p]), kind)[1] > 0; return placeBody(M, p, { kind, filter, info: false }).some(x => !x.matches('.st-far')); };
  const tree = W => {
    if (!M.showAny(W)) return [h('p.dim', 'You have not reached this part of the story yet.')];
    const out = [];
    for (const R of W.regions) {
      if (!M.showAny(R)) continue;
      const ps = R.list.filter(holds); if (!ps.length) continue;
      const n = M.count(R.list), s = sum(n, kind);
      out.push(h('div.st-region', h('h3.st-rh', h('span', asIs(M.name(R))), h('span.st-rn', asIs(`${pct(...s)}%`))), R.areas.map(A => { const l = ps.filter(p => p.a === A); return l.length ? [R.areas.length > 1 && A.name !== R.name ? h('h4.st-ah', asIs(M.name(A))) : null, l.map(p => placeRow(p))] : null; })));
    }
    const hidden = W.list.filter(p => !M.show(p)).length;
    if (!out.length) out.push(h('p.dim', 'Nothing here in this state.'));
    if (hidden) out.push(h('p.st-far', h('b', HIDDEN), ' ', 'More places open up as you play the story.'));
    return out; };
  const flat = (rowsOf, empty) => { const l = rowsOf.filter(Boolean); return l.length ? [h('ul.st-list.st-flat', l)] : [h('p.dim', empty)]; };
  const byName = (l, text) => { if (!query) return () => true; const f = near(l, query, text); return f; };
  const keyWhere = b => { const at = b.at.map(x => M.where.get(x)).filter(Boolean); // where its key is: hidden until that place is reached
    if (at.length) return at.some(M.show) ? [h('span', 'Key: '), at.filter(M.show).map((p, i) => [i ? ', ' : '', h('a', { href: mapHref(p) }, asIs(nm(p.name)))])] : 'Key: in a place you have not reached yet';
    if (!b.w) return 'Where its key is found is not on record.';
    const bare = b.w.replace(/ - Exploration$/, ''), p = [...M.places.values()].find(x => (x.en || x.name) === bare); return p && !M.show(p) ? 'Key: in a place you have not reached yet' : b.by ? h('span', `After ${b.by[0]}, talk to ${b.by[1]} in Madam's Manor`) : h('span', 'Key: ', asIs(nm(b.w))); };
  const boxRows = () => { const f = byName(M.boxes, b => b.rw.concat(b.need).map(r => plainName(M, r)).join(' '));
    return flat(M.boxes.map(b => { const s = M.box(b) ? 'done' : M.key(b) ? 'part' : 'none', known = M.spoil() || s !== 'none' || !b.at.length || b.at.some(x => M.where.get(x) && M.open(M.where.get(x)));
      if (!matches(s, filter) || !f(b) || (query && !known)) return null;
      return h('li.st-row', { 'data-state': s, onclick: follow }, tick(M, 'b' + b.id, () => M.box(b), 'Already opened'), h('span.st-n', known ? (b.rw.length ? b.rw.map(r => rewardEl(M, r)) : h('span', 'Contents not on record')) : h('b', HIDDEN), s === 'part' ? pill('You have the key', 'gold') : null,
        h('span.st-hint', asIs(b.need.map(r => nm(plainName(M, r))).join(', ')), b.v ? [' · ', asIs(nm(b.v))] : null), s === 'done' ? null : h('span.st-hint', keyWhere(b)))); }), 'Nothing here in this state.'); };
  const recipeRows = () => { const l = []; for (const c of M.chests) for (const r of c.rw) if (r[3]) l.push({ r, at: c.at, how: 'Chest', got: () => M.book(r[4]) || M.chest(c), open: M.open(c.at) && M.seeChest(c) }); for (const q of M.S.quests) for (const r of q.rw) if (r[3]) l.push({ r, at: q.at, q, how: 'Side quest', got: () => M.book(r[4]) || M.quest(q) === 2, open: M.questOpen(q) });
    const f = byName(l, x => plainName(M, x.r)), see = x => M.spoil() || x.open || x.got();
    return flat(l.filter(see).filter(x => matches(x.got() ? 'done' : 'none', filter) && f(x)).map(x => h('li.st-row', { 'data-state': x.got() ? 'done' : 'none' }, h('span.st-dot', { role: 'img', 'aria-label': x.got() ? 'Owned' : 'Missing' }), h('span.st-n', rewardEl(M, x.r), h('span.st-hint', x.how, ' · ', x.at ? h('a', { href: mapHref(x.at) }, asIs(nm(x.at.name))) : asIs(x.q?.town ? nm(townName(x.q.town)) : ''), x.q ? [' · ', own(x.q.n, x.q.ja)] : null)))), 'Nothing here in this state.'); };
  const esperRows = () => { const l = all().flatMap(p => p.es), f = byName(l, e => e.name); return flat(l.map(e => { if (!M.show(e.at) || !matches(M.esper(e) ? 'done' : 'none', filter) || !f(e)) return null; const r = esperRow(M, e); r.querySelector('.st-n').append(h('span.st-hint', h('a', { href: mapHref(e.at) }, asIs(nm(e.at.name))))); return r; }), 'Nothing here in this state.'); };
  const roundRows = () => { const f = byName(M.rounds, r => `${GRADE[r[0][0]]} ${RANK[+r[0].slice(1, 3)]}-${+r[0].slice(3)}`);
    return flat(M.rounds.map(([id, rw]) => (matches(M.round(id) ? 'done' : 'none', filter) && f([id, rw]) ? roundRow(M, id, rw) : null)), 'Nothing here in this state.'); };
  const FLAT = { k: ['Each strongbox in a vault takes its own numbered key. The keys are in chests and side quest rewards.', boxRows], r: ['Recipes that come from a chest or a side quest.', recipeRows], e: ['Espers fought in the story.', esperRows], o: ['Beat the boss of a round for its reward.', roundRows] };

  const drawList = () => {
    const f = FLAT[kind];
    worldChips.hidden = !!f || !!query;
    if (f) { put(list, why(f[0]), f[1]()); return; }
    if (query) { // every world at once: the places whose name fits, and the quests and chests that do
      const things = []; for (const p of M.worlds.flatMap(w => w.list)) if (M.show(p)) { things.push({ p, name: p.name, alt: p.en }); if (kind !== 'c' && kind !== 'm') for (const q of p.qs) if (M.spoil() || M.questOpen(q)) things.push({ p, x: q, name: q.n, alt: q.ja }); if (kind !== 'q' && kind !== 'm') for (const c of p.cs) if (M.seeChest(c)) for (const r of c.rw) things.push({ p, x: c, name: plainName(M, r) }); if (kind === 'm' || kind === 'all') for (const m of p.ms) if (M.seeMission(m[0])) things.push({ p, x: m, name: m[1] }); }
      const fit = near(things, query, t => `${t.name} ${t.alt || ''} ${LANG === 'en' ? '' : nm(t.name)}`, t => t.name), got = new Map();
      for (const t of things) if (fit(t)) { const g = got.get(t.p) || { whole: false, xs: new Set() }; if (t.x) g.xs.add(t.x); else g.whole = true; got.set(t.p, g); }
      const l = [...got].map(([p, g]) => { const o = { hit: g.whole ? () => true : x => g.xs.has(x) }; return placeBody(M, p, { kind, filter, ...o }).length ? placeRow(p, o) : null; }).filter(Boolean);
      const ev = kind === 'all' || kind === 'q' ? M.other.filter(q => (M.spoil() || M.questOpen(q)) && matches(QSTATE[M.quest(q)][0], filter)) : [], efit = near(ev, query, q => `${q.n} ${q.ja}`, q => q.n), el = got.size ? ev.filter(q => q.n.toLowerCase().includes(query.toLowerCase())) : ev.filter(efit);
      put(list, l.slice(0, 40), el.map(q => questRow(M, q, true)), l.length + el.length ? (l.length > 40 ? h('p.dim', `Showing the first 40 of ${l.length} places.`) : null) : h('p.dim', M.spoil() ? 'Nothing found.' : 'Nothing found in the places you have reached.'));
      return; }
    put(worldChips, M.worlds.map(W => h('button.chip', { type: 'button', 'aria-pressed': String(W.id === world), onclick() { world = W.id; drawList(); } }, asIs(M.name(W)))), kind === 'all' || kind === 'q' ? h('button.chip', { type: 'button', 'aria-pressed': String(world === 'x'), onclick() { world = 'x'; drawList(); } }, 'Event side quests') : null);
    if (world === 'x' && kind !== 'all' && kind !== 'q') world = cur().id;
    if (world === 'x') { const l = M.other.filter(q => (M.spoil() || M.questOpen(q)) && matches(QSTATE[M.quest(q)][0], filter)); put(list, l.length ? l.map(q => questRow(M, q, true)) : h('p.dim', 'Nothing here in this state.')); return; }
    put(list, tree(M.worlds.find(w => w.id === world))); };
  onInput(input, () => { query = input.value.trim(); drawList(); });

  const hand = h('p.st-hand'), tools = h('div.st-tools'), warn = h('div');
  const drawTools = () => { put(tools, h('a.btn.gold', { href: '#/map' }, 'Open the story map'), spoilButton(M), editBox()); put(warn, spoilNote(M));
    put(hand, M.handN ? [h('span', `${fmt.num(M.handN)} ticked by hand, on top of your save.`), ' ', h('button.linkbtn', { type: 'button', async onclick() { if (await ask({ title: 'Clear what you ticked by hand?', text: 'What your save says stays as it is.', yes: 'Clear', no: 'Cancel' })) M.clearHand(); } }, 'Clear')] : null); };
  const draw = () => { drawTools(); drawStats(); drawNext(); drawList(); };
  // a tick changes the numbers around it, not the list under the reader's finger; clearing or spoilers draw everything
  const change = e => { if (!root.isConnected) { removeEventListener('story-change', change); return; } if (e.detail === 'spoil' || e.detail === 'edit' || !M.handN) { draw(); return; } drawTools(); drawStats(); drawNext(); for (const d of root.querySelectorAll('.st-place')) d.refresh(); };
  addEventListener('story-change', change);
  draw();
  root.append(tools, warn, ...(acc && !M.saved ? [h('aside.status.reimp', { role: 'note' }, h('p.status-h', h('span.status-dot', { 'aria-hidden': 'true' }), 'Import your save again'), h('p', 'This save was read before the story tracker existed. Import it once more to see your side quests, chests and keys.'))] : []),
    stats, section('c-next', 'What to do next', 'gold', why('Only things you can do now, in places you have already reached.'), next),
    section('c-story', 'Story tracker', 'cyan', why('Tap a place to see its side quests, chests and missions. What your save has is marked already. To mark the rest yourself, turn on ticking by hand.'), kindChips, h('div.st-find', input), filterChips, worldChips, list, hand));
  return root;
}

/* =========================================================
   The map (#/map?w=<world>&r=<region>&a=<area>&p=<place>): world > region > area, on the game's own pictures
   ========================================================= */
export async function mapView(_, params) {
  if (!isOffline()) return h('div.page', h('div.empty', h('h1.page-title', 'Story map'), h('p', 'The story map follows your progress in Exvius Offline, so it lives on the Exvius Offline side.'), h('p', h('button.btn', { type: 'button', onclick() { setMode('offline'); } }, 'Switch to Exvius Offline'))));
  const { readAccount } = await import('./save.js');
  const M = await model(readAccount());
  if (!M) return h('div.page', h('p.dim', 'The story data did not load. Check the connection and reload the page.'));
  const get = k => params?.get?.(k), place0 = M.places.get(get('p')), area0 = place0?.a || M.worlds.flatMap(w => w.regions.flatMap(r => r.areas)).find(a => a.id === get('a'));
  let W = area0?.w || M.worlds.find(w => w.id === get('w')) || M.worlds[0], R = area0?.r || W.regions.find(r => r.id === get('r')) || null, A = area0 || null, P = place0 || null;
  const crumbs = h('nav.mp-crumbs', { 'aria-label': 'Where you are on the map' }), chips = h('div.fg-chips.cp-worlds', { role: 'group', 'aria-label': 'World' }), side = h('div.mp-side', { 'aria-live': 'polite' }), inner = h('div.mp-in'), stage = h('div.mp-stage', { tabindex: '0', role: 'group', 'aria-label': 'Map: drag to move, scroll or pinch to zoom' }, inner);
  const zoomBtn = (l, label, f) => h('button.mp-z', { type: 'button', 'aria-label': label, title: label, onclick: () => f() }, asIs(l));
  const V = { x: 0, y: 0, k: 1, w: 1, h: 1, min: 1 };
  const put2 = () => { // keep the picture inside the frame, or centred when it is smaller
    const cw = stage.clientWidth, ch = stage.clientHeight, w = V.w * V.k, hh = V.h * V.k;
    V.x = w <= cw ? (cw - w) / 2 : Math.min(0, Math.max(cw - w, V.x)); V.y = hh <= ch ? (ch - hh) / 2 : Math.min(0, Math.max(ch - hh, V.y));
    inner.style.transform = `translate(${V.x}px, ${V.y}px) scale(${V.k})`; inner.style.setProperty('--k', V.k); if (V.k !== named) labels(); };
  // names that would lie over each other wait until the map is nearer: the chosen place first, then towns, then what is left to do
  let named = 0;
  const labels = () => { named = V.k; const pins = [...inner.querySelectorAll('.mp-pin')], rank = b => (b.hasAttribute('aria-current') ? 0 : b.dataset.state === 'far' ? 4 : b.hasAttribute('data-town') ? 1 : b.dataset.state === 'done' ? 3 : 2), took = pins.map(b => [b.at[0] * V.k - 14, b.at[1] * V.k - 14, 28, 28, b]);
    for (const b of pins.sort((x, y) => rank(x) - rank(y))) { const n = b.querySelector('.mp-n'); b.nw ??= n.offsetWidth; b.nh ??= n.offsetHeight; if (!b.nw) { named = 0; return; } const r = [b.at[0] * V.k - b.nw / 2, b.at[1] * V.k + 16, b.nw, b.nh, b], hit = took.some(t => t[4] !== b && r[0] < t[0] + t[2] && t[0] < r[0] + r[2] && r[1] < t[1] + t[3] && t[1] < r[1] + r[3]); b.classList.toggle('quiet', hit); if (!hit) took.push(r); } };
  const zoom = (f, px = stage.clientWidth / 2, py = stage.clientHeight / 2) => { const k = Math.min(Math.max(V.min * 5, 1.4), Math.max(V.min, V.k * f)), r = k / V.k; V.x = px - (px - V.x) * r; V.y = py - (py - V.y) * r; V.k = k; put2(); };
  // the frame opens on the places that matter (the chosen one, or every open one), as near as they all fit
  let focus = [], sized = false;
  const fit = () => { const cw = stage.clientWidth, ch = stage.clientHeight; if (!cw || !ch) return; V.min = Math.min(cw / V.w, ch / V.h);
    const pts = focus.length ? focus : [[0, 0], [V.w, V.h]], xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const near = Math.max(cw / V.w, ch / V.h) * 1.4, all = Math.min((cw - 150) / Math.max(1, x1 - x0), (ch - 130) / Math.max(1, y1 - y0)); V.k = Math.max(V.min, Math.min(near, all)); V.x = cw / 2 - (x0 + x1) / 2 * V.k; V.y = ch / 2 - (y0 + y1) / 2 * V.k; put2(); };

  /* ---------- moving the map: drag, pinch, wheel, arrow keys ---------- */
  const ptr = new Map(); let moved = 0, gap = 0;
  stage.addEventListener('pointerdown', e => { if (e.target.closest('.mp-zoom')) return; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; gap = 0; });
  stage.addEventListener('pointermove', e => { const a = ptr.get(e.pointerId); if (!a) return;
    const dx = e.clientX - a[0], dy = e.clientY - a[1]; moved += Math.abs(dx) + Math.abs(dy); ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (moved > 6 && !stage.hasPointerCapture(e.pointerId)) stage.setPointerCapture(e.pointerId); // only once it is a drag: a tap still reaches its pin
    if (ptr.size === 1) { V.x += dx; V.y += dy; put2(); } else if (ptr.size === 2) { const [p, q] = [...ptr.values()], r = stage.getBoundingClientRect(), g = Math.hypot(p[0] - q[0], p[1] - q[1]); if (gap) zoom(g / gap, (p[0] + q[0]) / 2 - r.left, (p[1] + q[1]) / 2 - r.top); gap = g; } });
  for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, e => { ptr.delete(e.pointerId); gap = 0; });
  stage.addEventListener('click', e => { if (moved > 6 && e.detail) /* detail 0: Enter on a pin, after an earlier drag */ { e.stopPropagation(); e.preventDefault(); } }, true);
  stage.addEventListener('wheel', e => { e.preventDefault(); const r = stage.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  stage.addEventListener('keydown', e => { const d = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]; if (d) { V.x += d[0]; V.y += d[1]; put2(); } else if (e.key === '+' || e.key === '=') zoom(1.3); else if (e.key === '-') zoom(1 / 1.3); else return; e.preventDefault(); });
  stage.addEventListener('focusin', e => { const b = e.target.closest('.mp-pin'); if (!b || !b.matches(':focus-visible')) return; stage.scrollTo(0, 0); V.x = stage.clientWidth / 2 - b.at[0] * V.k; V.y = stage.clientHeight / 2 - b.at[1] * V.k; put2(); }); // the pin under the keyboard is brought into view

  const lineOf = (pts, cls) => { const el = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); el.setAttribute('points', pts.map(p => p.join(',')).join(' ')); el.setAttribute('class', cls); return el; };
  // a pin on the picture. far: not reached, so "???" and nothing else
  const pin = (at, { name, state, left = 0, town, far, cur, go }) => { const b = h('button.mp-pin', { type: 'button', 'data-state': state, 'data-town': town ? '' : null, 'aria-current': cur ? 'true' : null, style: { left: at[0] + 'px', top: at[1] + 'px' }, onclick: go },
    h('span.mp-dot', { 'aria-hidden': 'true' }, far ? asIs('?') : left ? asIs(left > 99 ? '99+' : String(left)) : state === 'done' ? asIs('✓') : null), h('span.mp-n', asIs(far ? HIDDEN : name)), h('span.sr', far ? 'Not reached yet' : left ? `${left} left to do` : 'All done')); b.at = at; return b; };
  const todo = list => list.reduce((n, p) => { if (!M.open(p) && !M.spoil()) return n; const l = M.left(p); return n + l.q + l.c + l.m + l.e; }, 0);
  const groupState = l => { if (!M.any(l)) return 'far'; const s = l.list.filter(M.open).map(M.state); return s.every(x => x === 'done') ? 'done' : s.some(x => x !== 'none') ? 'part' : 'none'; };

  const go = (w, r = null, a = null, p = null) => { W = w; R = r; A = a; P = p; const q = new URLSearchParams({ w: W.id, ...(R && !A ? { r: R.id } : {}), ...(A ? { a: A.id } : {}), ...(P ? { p: P.id } : {}) }); const to = '#/map?' + q; if (location.hash !== to) history.pushState(null, '', to); draw(); }; // each level is a step for Back
  const enter = r => { if (r.areas.length === 1 || !r.m) go(r.w, r, r.areas.find(M.showAny) || r.areas[0]); else go(r.w, r); };
  const farNote = () => { put(side, h('h2.mp-h', asIs(HIDDEN)), h('p', 'You have not reached this place yet. Keep playing the story to uncover it.'), h('p', spoilButton(M))); reveal(); };
  const reveal = () => { if (matchMedia('(max-width: 899px)').matches) side.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  const pick = p => { P = p; history.replaceState(null, '', mapHref(p)); inner.querySelectorAll('.mp-pin').forEach(b => (b.id === 'pin-' + p.id ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'))); labels(); drawSide(); reveal(); };

  let filter = 'none';
  const drawSide = () => {
    if (P && M.show(P)) {
      const n = M.count([P]), all = placeBody(M, P, { filter }), know = all[0]?.matches('.st-know') ? all.shift() : null, body = all;
      put(side, h('h2.mp-h', asIs(nm(P.name)), P.town ? pill('Town', 'cyan') : null), !M.open(P) ? pill('Not reached yet', 'steel') : null, counters(n), bar(...sum(n, 'all')), know,
        h('div.fg-chips.mp-f', { role: 'group', 'aria-label': 'State' }, [['none', 'Still to do'], ['all', 'All']].map(([k, l]) => h('button.chip', { type: 'button', 'aria-pressed': String(filter === k), onclick() { filter = k; drawSide(); } }, l))),
        body.length ? body : h('p.st-alldone', 'Everything here is done.'));
      return; }
    // no place chosen: the places (or areas) on this map, so everything also works without the picture
    const l = A ? A.list : R ? R.areas : W.regions, title = A || R || W;
    const n = M.count(title.list), row = x => { const place = !!A, see = place ? M.show(x) : M.showAny(x), left = place ? todo([x]) : todo(x.list);
      return h('li', h('button.mp-row', { type: 'button', 'data-state': place ? M.state(x) : groupState(x), onclick() { if (!see) return farNote(); if (place) pick(x); else if (x.areas) enter(x); else go(W, x.r, x); } }, h('span.st-dot', { 'aria-hidden': 'true' }), h('span.mp-rn', asIs(see ? nm(x.name) : HIDDEN)), h('span.mp-rl', !see ? null : left ? `${fmt.num(left)} left` : 'Done'))); };
    const seen = l.filter(x => (A ? M.show(x) : M.showAny(x))), far = l.length - seen.length;
    put(side, h('h2.mp-h', asIs(M.name(title))), M.showAny(title) ? [counters(n), bar(...sum(n, 'all'))] : null, h('ul.mp-list', seen.map(row), far ? row(l.find(x => !(A ? M.show(x) : M.showAny(x)))) : null)); };

  const drawMap = () => {
    const name = A ? A.map : R ? R.m : W.map, size = M.S.maps[name], see = A ? M.showAny(A) : R ? M.showAny(R) : M.showAny(W);
    stage.hidden = !size || !see; zooms.hidden = stage.hidden;
    put(none, stage.hidden ? (see ? 'There is no map picture for this part. Its places are in the list.' : 'You have not reached this part of the story yet.') : null);
    if (stage.hidden) { inner.replaceChildren(); return; }
    [V.w, V.h] = size; inner.style.width = V.w + 'px'; inner.style.height = V.h + 'px';
    const pic = h('img.mp-pic', { src: asset(`assets/maps/${name}.webp`), alt: '', draggable: 'false', width: V.w, height: V.h }), kids = [pic]; focus = [];
    if (A) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'mp-ways'); svg.setAttribute('viewBox', `0 0 ${V.w} ${V.h}`); svg.setAttribute('aria-hidden', 'true');
      for (const p of A.list) if (p.r?.length > 1 && M.show(p)) svg.append(lineOf(p.r, M.open(p) ? 'on' : 'off'));
      kids.push(svg);
      for (const p of A.list) if (p.p && p.p[0] <= V.w && p.p[1] <= V.h && p.p[0] > 0 && !A.list.some(t => t.town && t !== p && !p.town && t.p && t.p[0] === p.p[0] && t.p[1] === p.p[1])) { const far = !M.show(p); const b = pin(p.p, { name: nm(p.name), state: M.state(p), left: far ? 0 : todo([p]), town: p.town, far, cur: P === p, go: () => (far ? farNote() : pick(p)) }); b.id = 'pin-' + p.id; kids.push(b); }
      const on = l => l.filter(p => p.p && p.p[0] > 0 && p.p[0] <= V.w && p.p[1] <= V.h).map(p => p.p); focus = P?.p ? on([P]) : on(A.list.filter(M.open)); if (!focus.length) focus = on(A.list);
    } else for (const x of R ? R.areas : W.regions) if (x.p && x.p[0] > 0) { const far = !M.showAny(x); kids.push(pin(x.p, { name: nm(x.name), state: groupState(x), left: far ? 0 : todo(x.list), far, go: () => (far ? farNote() : x.areas ? enter(x) : go(W, R, x)) })); if (!far) focus.push(x.p); }
    inner.replaceChildren(...kids); named = 0; sized = false; fit(); requestAnimationFrame(() => { fit(); sized = stage.clientWidth > 0; }); };
  const drawNav = () => {
    const step = (label, f, cur) => (cur ? h('span', { 'aria-current': 'location' }, asIs(label)) : h('button.linkbtn', { type: 'button', onclick: f }, asIs(label)));
    const l = [step(M.name(W), () => go(W), !R)]; if (R && (R.m || !A || R.areas.length === 1)) l.push(step(M.name(R), () => go(W, R), !A || R.areas.length === 1)); if (A && R.areas.length > 1) l.push(step(M.name(A), null, true));
    put(crumbs, l.flatMap((x, i) => (i ? [h('span.mp-sep', { 'aria-hidden': 'true' }, asIs('›')), x] : [x])), A && !R.m && R.areas.length > 1 ? h('span.mp-sibs', R.areas.filter(a => a !== A && M.showAny(a)).map(a => h('button.chip', { type: 'button', onclick() { go(W, R, a); } }, asIs(nm(a.name))))) : null);
    put(chips, M.worlds.map(w => h('button.chip', { type: 'button', 'aria-pressed': String(w === W), onclick() { if (M.showAny(w)) go(w); else farNote(); } }, asIs(M.name(w))))); };
  const top = h('div.mp-tools'), warn = h('div'), none = h('p.dim.mp-none'), zooms = h('div.mp-zoom', zoomBtn('+', 'Zoom in', () => zoom(1.4)), zoomBtn('−', 'Zoom out', () => zoom(1 / 1.4)), zoomBtn('⤢', 'Show the whole map', () => { V.k = V.min; put2(); }));
  const drawTop = () => { put(top, h('a.btn.sm', { href: '#/account?tab=story' }, 'Story tracker'), spoilButton(M), editBox()); put(warn, spoilNote(M)); };
  function draw() { drawTop(); drawNav(); drawMap(); drawSide(); }
  const page = h('div.page.mppage', h('div.mp-top', h('h1.page-title', 'Story map'), top), warn, chips, crumbs, h('div.mp-grid', h('div.mp-frame', stage, zooms, none), side),
    h('p.mp-key', h('span', { 'data-state': 'none' }, 'Not started'), h('span', { 'data-state': 'part' }, 'Something left to do'), h('span', { 'data-state': 'done' }, 'All done'), h('span', { 'data-state': 'far' }, 'Not reached yet')));
  const change = e => { if (!page.isConnected) { removeEventListener('story-change', change); return; } if (e.detail === 'edit') { drawSide(); return; } if (e.detail === 'spoil') { if (P && !M.show(P)) P = null; draw(); return; } const k = [V.x, V.y, V.k]; drawTop(); drawMap(); cancelRefit = () => { [V.x, V.y, V.k] = k; put2(); }; cancelRefit(); requestAnimationFrame(() => cancelRefit()); };
  let cancelRefit = null;
  addEventListener('story-change', change);
  new ResizeObserver(() => { if (stage.clientWidth && !sized) { fit(); sized = true; } else if (stage.clientWidth) { const c = [(stage.clientWidth / 2 - V.x) / V.k, (stage.clientHeight / 2 - V.y) / V.k]; V.min = Math.min(stage.clientWidth / V.w, stage.clientHeight / V.h); V.k = Math.max(V.k, V.min); V.x = stage.clientWidth / 2 - c[0] * V.k; V.y = stage.clientHeight / 2 - c[1] * V.k; put2(); } }).observe(stage);
  draw();
  return page;
}
