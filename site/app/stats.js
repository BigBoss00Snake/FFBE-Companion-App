// stats.js: a unit copy's stats from every source, kept apart so a page can show where each point comes from.
//   total = (base + pots + doors + EX) × (1 + passive %)  +  equipment × (1 + equipment boost %)  +  flat passives
//           + esper (1% of its stats, plus its board's stat nodes)  +  vision card
// Caps (FFBE Wiki, Effect Stacking, "Stack Caps", as of 2023-05): passive % +400% a stat, +600% for an NV+ unit (Azure Pearl
// page); equipment boosts (Doublehand, True Doublehand, the dual wield "equipment ATK" passives) +400% with one weapon and
// with two. The game raised them over time: one weapon 300% until August 2020, two weapons 100%, then 200%, until March 2023. Passives come from the unit's own skills (at its star, level and
// EX, with its enhancements), its equipment and its materia. A condition the page can check against the gear
// (a weapon type, one or two weapons, unarmed, a named item) is checked; anything else ("when HP drops below") is
// listed as not counted.
import { G, load, STATS } from './core.js';
import { parseLine, condTest, vcLine, whoFits, readMore, AILMENTS } from './fx.js';
import { rulesData, reqOk } from './partyrules.js';
import { nodesOn, boardGives, esperBoost, esperStat, unitShare } from './esperboard.js';

export const PASSIVE_CAP = 400, PASSIVE_CAP_PLUS = 600, BOOST_CAP = 400;
export const passiveCap = f => (f === 'NV+' ? PASSIVE_CAP_PLUS : PASSIVE_CAP);
// the limits of the battle bonuses (same wiki table); LB gauge in crystals a turn
export const MORE_CAP = { lbTurn: 12, lbFill: 1000, lbDmg: 300, evadeP: 100, evadeM: 100, kill: 300, killOver: 50, ail: 100, mpCost: 80, jump: 800, evoke: 300 };
const WEAPON_SLOTS = ['1', '2'];
const isShield = t => /shield/i.test(t || '');
export { parseLine };

/* ---------- the gear a build wears, for checking conditions ---------- */
// items: [{ slot, name, type, twoHanded, el: [elements it inflicts] }]
function gearFacts(items) {
  const weapons = items.filter(i => WEAPON_SLOTS.includes(i.slot) && i.cat === 'Weapon');
  const shield = items.some(i => isShield(i.type));
  return { weapons, shield, items };
}
// true / false when the condition can be checked against the gear, null when it can't
export const condHolds = (cond, g) => condTest(cond)(g);

/* ---------- the unit's own passives at a form, level and EX ---------- */
// a form's place in the star order (sorting copies, skills unlocked at a rarity); shared with save.js and team.js
export const FORM_RANK = { '1★': 1, '2★': 2, '3★': 3, '4★': 4, '5★': 5, '6★': 6, '7★': 7, NV: 8, 'NV+': 9 };
function skillOpen(s, copy, cap) {
  const r = String(s.rarity || '');
  const nv = copy.f === 'NV' || copy.f === 'NV+';
  let ok;
  if (/^NV\+(\d)$/.test(r)) ok = nv && (copy.ex || 0) >= +r.slice(3);
  else ok = (+r || 0) <= Math.min(7, FORM_RANK[copy.f] || 7);
  // the level it is learned at (an NV unit's own skills are listed at 7; it learns them on the way to its cap)
  return ok && (!s.level || (copy.lv || cap) >= s.level);
}
// the unit's enhancements (from a save: [skill, node] pairs; the save map names each node [name, step])
function enhancedEffects(u, copy, upMap) {
  const by = new Map();
  for (const [, nid] of copy.up || []) { const x = upMap?.[nid]; if (x) by.set(x[0], Math.max(by.get(x[0]) || 0, x[1] || 0)); }
  const out = new Map();
  for (const e of u.enhancements || []) { const plus = by.get(e.skill); if (!plus) continue; const st = (e.steps || []).filter(s => s.plus <= plus).at(-1); if (st) out.set(e.skill, { plus: st.plus, effects: st.effects || [] }); }
  return out;
}

/* ---------- the parts of a total ---------- */
const lin = (pair, lv, cap) => (Array.isArray(pair) ? (lv >= cap ? pair[1] : lv <= 1 ? pair[0] : Math.round(pair[0] + (pair[1] - pair[0]) * (lv - 1) / Math.max(1, cap - 1))) : +pair || 0);

// the unit's own passives that are open on this copy, enhanced where the copy is: [{ src, kind: 'unit', t }]
export function unitLines(u, copy, cap, upMap) {
  const lv = Math.min(cap, Math.max(1, copy.lv || cap)), lines = [], enh = enhancedEffects(u, copy, upMap);
  for (const s of u.skills || []) {
    if (s.type !== 'Passive' || !skillOpen(s, { ...copy, lv }, cap)) continue;
    const e = enh.get(s.name);
    for (const t of e?.effects || s.effects || []) lines.push({ src: e ? `${s.name} +${e.plus}` : s.name, kind: 'unit', t });
  }
  return lines;
}
// a vision card's passives at its level: [{ src, who, t }] (who: the units a line works for, null for everyone)
export const vcLines = (vc, lv) => (vc.skills || []).filter(x => (x.level || 1) <= lv).flatMap(x => (x.effects || []).map(t => vcLine(t)).filter(Boolean).map(l => ({ src: `${vc.name} (${x.name})`, ...l })));

/**
 * compute({ u, f, copy, build, cap, items: Map key -> item file, esper: file, vc: file, upMap })
 * enh: Map id -> weapon enhancement (data/weapon-enh.json); build.en: { slot: [up to 3 ids] }
 * copy: { f, ex, lv, pots[6], doors[6], up }   build: { eq: {slot: id}, en, mat: [ids], es: { id, r, lv, board }, vc, vclv }
 * -> { stats: { HP: { total, base, pot, door, ex, pct, pctPts, gear, boost, boostPts, flat, esper, vc, parts: [...] } },
 *      res: { Fire: { total, parts } }, notCounted: [{ src, text }], capped: { pct: [stats], boost: [stats] } }
 * parts: { kind: base|pot|door|ex|passive|gear|boost|flat|esper|vc, src: label, v } (v in points; for passive and boost
 * also pct). Every number a page shows is in parts, so the breakdown and the total always agree.
 */
export function compute({ u, f, copy, build, cap, items, esper, vc, upMap, cats, rules, enh }) {
  const lv = Math.min(cap, Math.max(1, copy.lv || cap));
  const b = build || {};
  // the gear
  const worn = Object.entries(b.eq || {}).map(([slot, id]) => { const it = items.get('e' + id); return it ? { slot, id, it } : null; }).filter(Boolean);
  const facts = gearFacts(worn.map(({ slot, it }) => ({ slot, name: it.name, type: it.equip?.type || it.type, cat: it.category, twoHanded: !!it.equip?.twoHanded, el: it.equip?.stats?.element_inflict ? [].concat(it.equip.stats.element_inflict) : [] })));
  const mats = (b.mat || []).filter(Boolean).map(id => items.get('m' + id)).filter(Boolean);

  const unfit = []; // bonuses on its gear and card that are not for this unit
  // every passive line, with where it came from
  const lines = unitLines(u, copy, cap, upMap);
  const itemLines = (it, kind) => {
    const out = [];
    for (const t of it.effects || []) if (!/^Grant '/.test(t)) out.push({ src: it.name, kind, t });
    for (const g of it.grants || []) if (g.type === 'Passive') {
      const ok = reqOk(rules, g.req, u); // a bonus only some units get
      for (const t of g.effects || []) if (ok) out.push({ src: `${it.name} (${g.name})`, kind, t }); else if (parseLine(t)) unfit.push({ src: `${it.name} (${g.name})`, text: `${t} (${ok === false ? 'not for this unit' : 'only for a group the data doesn\'t name'})` });
    }
    return out;
  };
  for (const { slot, it } of worn) {
    lines.push(...itemLines(it, 'gear'));
    // what the weapon got in Steel Castle Melfikya: passives like any other
    if (it.category === 'Weapon') for (const id of b.en?.[slot] || []) { const e = enh?.get(id); if (e) for (const t of e.fx) lines.push({ src: `${it.name} (${e.name})`, kind: 'enh', t }); }
  }
  // unique materia counts once
  const seenUnique = new Set();
  for (const m of mats) { if (m.materia?.unique) { if (seenUnique.has(m.key)) continue; seenUnique.add(m.key); } lines.push(...itemLines(m, 'materia')); }

  // the esper's board: its passives work for the unit like any other
  const es0 = b.es?.id && esper?.ranks?.length ? { r: Math.min(esper.ranks.length, Math.max(1, b.es.r || esper.ranks.length)) } : null;
  const nodes = es0 ? nodesOn(esper, b.es.board, es0.r) : [], board = boardGives(nodes);
  for (const n of nodes) if (n.kind === 'passive') for (const t of n.skill?.effects || []) lines.push({ src: `${n.label} (${esper.name})`, kind: 'esper', t });

  // the vision card's passives (2026-12-17): many only work for some units ("[FFBE]", "[Dark units]")
  const vcLv = vc ? Math.min(vc.maxLevel || 1, Math.max(1, b.vclv || vc.maxLevel || 1)) : 0;
  if (b.vc && vc) for (const l of vcLines(vc, vcLv)) { if (whoFits(l.who, u, cats)) lines.push({ src: l.src, kind: 'vc', t: l.t }); else if (parseLine(l.t)) unfit.push({ src: l.src, text: `[${l.who}] ${l.t} (not for this unit)` }); }

  const pct = Object.fromEntries(STATS.map(k => [k, []])), boost = Object.fromEntries(STATS.map(k => [k, []])), flat = Object.fromEntries(STATS.map(k => [k, []]));
  const res = {}, notCounted = unfit, extra = { kill: {}, ail: {} }, addX = (o, k, x) => (o[k] ??= []).push(x);
  for (const L of lines) {
    // what isn't one of the six stats: LB gauge, evasion, killers, ailments
    for (const x of readMore(L.t) || []) {
      const ok = condHolds(x.cond, facts);
      if (ok === null) { notCounted.push({ src: L.src, text: L.t }); break; }
      if (!ok) break;
      if (x.k === 'kill') addX(extra.kill, x.race, { src: L.src, from: L.kind, p: x.p, m: x.m, over: x.over }); else if (x.k === 'ail') addX(extra.ail, x.el, { src: L.src, from: L.kind, v: x.v }); else addX(extra, x.k, { src: L.src, from: L.kind, v: x.v, v2: x.v2 });
    }
    const p = parseLine(L.t);
    // a stat line in another shape ("for 3 turns when HP drops below") is a timed buff: listed, not counted
    if (!p) { if (/^(Increase|Reduce|Decrease) (HP|MP|ATK|DEF|MAG|SPR|equipment)\b/.test(L.t)) notCounted.push({ src: L.src, text: L.t }); continue; }
    const ok = condHolds(p.cond, facts);
    if (ok === null) { notCounted.push({ src: L.src, text: L.t }); continue; }
    if (!ok) continue;
    for (const x of p.mods) {
      if (x.pct != null) pct[x.stat].push({ src: L.src, kind: L.kind, pct: x.pct, two: false });
      else if (x.boost != null) boost[x.stat].push({ src: L.src, kind: L.kind, pct: x.boost, two: /two weapons/.test(p.cond || '') });
      else flat[x.stat].push({ src: L.src, kind: L.kind, v: x.flat });
    }
    for (const x of p.res) (res[x.el] ??= []).push({ src: L.src, kind: 'passive', v: x.v });
  }

  // esper: 1% of its stats at its rank and level with the board's nodes that count, more with "all stats gained from
  // espers" (the board's own, the unit's, its gear's)
  const es = es0 ? (() => {
    const r = es0.r, R = esper.ranks[r - 1], more = lines.reduce((n, L) => n + esperBoost(L.t, esper.name), 0);
    const elv = Math.min(R.levels || 1, Math.max(1, b.es.lv || R.levels || 1));
    const out = {};
    for (const k of STATS) out[k] = unitShare(esperStat(R, k, elv) + (board.stats[k] || 0), more);
    return { out, label: `${esper.name} ★${r} Lv ${elv}${nodes.length ? ` (${nodes.length} board nodes)` : ''}${more ? ` +${more}%` : ''}`, resist: board.resist };
  })() : null;
  // vision card: its stats at its level
  const vcs = b.vc && vc ? (() => {
    const L = Math.min(vc.maxLevel || 1, Math.max(1, b.vclv || vc.maxLevel || 1));
    const out = {};
    for (const s of vc.stats || []) if (STATS.includes(s.k)) out[s.k] = (out[s.k] || 0) + lin([s.min, s.max], L, vc.maxLevel || 1);
    return { out, label: `${vc.name} Lv ${L}` };
  })() : null;

  const exAdd = {};
  if (copy.ex && Array.isArray(f?.ex)) for (const step of f.ex.slice(0, copy.ex)) for (const [k, v] of Object.entries(step || {})) exAdd[k] = (exAdd[k] || 0) + (+v || 0);

  const stats = {}, capped = { pct: [], boost: [] }, PCAP = passiveCap(copy.f);
  STATS.forEach((k, i) => {
    const parts = [];
    const base = lin(f?.stats?.[k], lv, cap), pot = copy.pots?.[i] || 0, door = copy.doors?.[i] || 0, ex = exAdd[k] || 0;
    parts.push({ kind: 'base', src: `Base at level ${lv}`, v: base });
    if (pot) parts.push({ kind: 'pot', src: 'Stat pots', v: pot });
    if (door) parts.push({ kind: 'door', src: 'Doors', v: door });
    if (ex) parts.push({ kind: 'ex', src: `EX ${copy.ex}`, v: ex });
    const B = base + pot + door + ex;
    // passive %: capped, each source's share scaled down when over the cap
    const pSum = pct[k].reduce((n, x) => n + x.pct, 0);
    const pUse = Math.min(PCAP, pSum);
    if (pSum > PCAP) capped.pct.push(k);
    const pScale = pSum ? pUse / pSum : 0;
    for (const x of pct[k]) parts.push({ kind: 'passive', from: x.kind, src: x.src, pct: x.pct, v: Math.round(B * x.pct / 100 * pScale) });
    // equipment: each item's flat stat (a minus shown as one)
    let E = 0;
    for (const { slot, it } of worn) { const v = +it.equip?.stats?.[k] || 0; if (v) { E += v; parts.push({ kind: 'gear', src: it.name, slot, v }); } }
    // equipment boosts
    // (the conditions leave only one kind standing: one weapon, or two)
    const bSum = boost[k].reduce((n, x) => n + x.pct, 0);
    {
      const use = Math.min(BOOST_CAP, bSum), sc = bSum ? use / bSum : 0;
      if (bSum > BOOST_CAP) capped.boost.push(k);
      for (const x of boost[k]) parts.push({ kind: 'boost', from: x.kind, src: x.src, pct: x.pct, v: Math.round(E * x.pct / 100 * sc) });
    }
    for (const x of flat[k]) parts.push({ kind: 'flat', from: x.kind, src: x.src, v: x.v });
    if (es?.out[k]) parts.push({ kind: 'esper', src: es.label, v: es.out[k] });
    if (vcs?.out[k]) parts.push({ kind: 'vc', src: vcs.label, v: vcs.out[k] });
    const sum = kind => parts.filter(p => p.kind === kind).reduce((n, p) => n + p.v, 0);
    stats[k] = { total: parts.reduce((n, p) => n + p.v, 0), base, pot, door, ex, pctSum: pSum, pctUse: pUse, pctCap: PCAP, boostSum: bSum, boostCap: BOOST_CAP, passive: sum('passive'), gear: E, boost: sum('boost'), flat: sum('flat'), esper: sum('esper'), vc: sum('vc'), parts };
  });

  // elemental resistance: the unit's own, its gear's, its passives', its esper's
  const R = {};
  const addR = (el, v, src, kind) => { if (!v) return; (R[el] ??= { total: 0, parts: [] }); R[el].total += v; R[el].parts.push({ src, kind, v }); };
  const own = f?.resist?.element || u.resist?.element || [];
  // the unit's own: one number per element, in the game's element order
  (Array.isArray(own) ? G.cfg.elements.map((e, j) => [e.label, own[j]]) : Object.entries(own)).forEach(([el, v]) => addR(cap1(el), +v || 0, 'The unit', 'base'));
  for (const { it } of worn) for (const [el, v] of Object.entries(it.equip?.stats?.element_resist || {})) addR(cap1(el), +v, it.name, 'gear');
  for (const [el, list] of Object.entries(res)) for (const x of list) addR(cap1(el), x.v, x.src, 'passive');
  for (const [el, v] of Object.entries(es?.resist || {})) addR(cap1(el), +v, es.label, 'esper');
  // ailments: the unit's own, its gear's, the esper's, then the passives
  const AR = {}, addA = (el, v, src) => { if (v) (AR[el] ??= { total: 0, parts: [] }, AR[el].total += v, AR[el].parts.push({ src, v })); };
  const ownS = f?.resist?.status || u.resist?.status || [];
  (Array.isArray(ownS) ? AILMENTS.map((a, j) => [a, ownS[j]]) : Object.entries(ownS)).forEach(([el, v]) => addA(cap1(el), +v || 0, 'The unit'));
  for (const { it } of worn) for (const [el, v] of Object.entries(it.equip?.stats?.status_resist || {})) addA(ailAs(el), +v || 0, it.name);
  for (const [el, v] of Object.entries(es?.resist || {})) if (AILMENTS.includes(ailAs(el))) addA(ailAs(el), +v || 0, es.label);
  for (const [el, l] of Object.entries(extra.ail)) for (const x of l) addA(el, x.v, x.src);
  return { lv, stats, res: R, ail: AR, more: battleBonuses(extra), notCounted, capped, gear: worn, materia: mats };
}
// sums of the battle bonuses: { lbTurn: { total, top, cap, parts }, …, kill: [{ race, p, m, parts }] }. Magic evasion doesn't add up:
// only the highest counts. A killer line that ignores the limit may go 50% over it.
function battleBonuses(x) {
  const out = {};
  for (const k of ['lbTurn', 'lbStart', 'lbFill', 'lbDmg', 'evadeP', 'evadeM', 'mpTurn', 'mpCost', 'jump', 'evoke']) {
    const l = x[k] || [], best = k === 'evadeM', sum = g => (best ? l.reduce((n, y) => Math.max(n, g(y)), 0) : l.reduce((n, y) => n + g(y), 0));
    out[k] = { total: sum(y => y.v), top: sum(y => y.v2 ?? y.v), cap: MORE_CAP[k] || null, parts: l, best };
  }
  const kill = (l, w) => { const n = l.filter(y => !y.over).reduce((a, y) => a + y[w], 0), o = l.filter(y => y.over).reduce((a, y) => a + y[w], 0); return { sum: n + o, use: Math.min(MORE_CAP.kill, n) + Math.min(MORE_CAP.killOver, o), full: n >= MORE_CAP.kill }; };
  out.kill = Object.entries(x.kill).map(([race, l]) => ({ race, p: kill(l, 'p'), m: kill(l, 'm'), parts: l })).sort((a, b) => Math.max(b.p.use, b.m.use) - Math.max(a.p.use, a.m.use));
  return out;
}
const ailAs = s => ({ Paralysis: 'Paralyze', Confusion: 'Confuse', Petrification: 'Petrify', Stone: 'Petrify' })[cap1(s)] || cap1(s);
const cap1 = s => String(s).charAt(0).toUpperCase() + String(s).slice(1).toLowerCase();

/* ---------- loading what a build needs ---------- */
// every item file a build names, the esper and the vision card, cached by the app's loader
export async function loadBuild(build) {
  const keys = [...Object.values(build?.eq || {}).map(id => 'e' + id), ...(build?.mat || []).filter(Boolean).map(id => 'm' + id), ...Object.values(build?.seq || {}).map(id => 'e' + id), ...(build?.smat || []).filter(Boolean).map(id => 'm' + id)];
  const [files, esper, vc] = await Promise.all([
    Promise.all([...new Set(keys)].map(k => load('data/items/' + k + '.json').then(d => [k, d]).catch(() => [k, null]))),
    build?.es?.id ? load('data/espers/' + build.es.id + '.json').catch(() => null) : null,
    build?.vc ? load('data/visioncards/' + build.vc + '.json').catch(() => null) : null,
  ]);
  const enh = Object.keys(build?.en || {}).length ? (await weaponEnh())?.byId : null;
  const catsOf = build?.vc ? await unitCats() : null, rules = files.length ? await rulesData() : null;
  return { items: new Map(files.filter(([, d]) => d)), esper, vc, catsOf, rules, enh };
}
/* ---------- weapon enhancements (Steel Castle Melfikya): { list, byId, forWeapon(id, type) } ---------- */
let enhP;
export const weaponEnh = () => (enhP ??= load('data/weapon-enh.json').then(d => {
  if (!d?.list) return null;
  const byId = new Map(d.list.map(e => [e.id, e]));
  // what can go on one weapon: its own first, then its type's, then the common ones
  const ORDER = { unique: 0, rare: 1, common: 2 }, forWeapon = (id, type) => d.list.filter(e => (e.items || e.types ? (e.items || []).includes(String(id)) || (e.types || []).includes(type) : true)).sort((a, b) => ORDER[a.tier] - ORDER[b.tier]);
  return { slots: d.slots || 3, list: d.list, byId, forWeapon };
}).catch(() => null));
// a unit's category names, lower case ("FFBE S1", "Dark", "Physical Tank"), as the game's category filter has them
let catsP;
export const unitCats = () => (catsP ??= load('data/party-rules.json').then(d => {
  const memo = new Map();
  return id => { if (!memo.has(id)) memo.set(id, new Set((d?.units?.[id]?.[1] || '').split(',').map(c => (d?.cats?.[c] || '').toLowerCase()).filter(Boolean))); return memo.get(id); };
}).catch(() => () => new Set()));
