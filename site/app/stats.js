// stats.js: a unit copy's stats from every source, kept apart so a page can show where each point comes from.
//   total = (base + pots + doors + EX) × (1 + passive %)  +  equipment × (1 + equipment boost %)  +  flat passives
//           + esper (1% of its stats, plus its board's stat nodes)  +  vision card
// Passive % is capped at +400% (FFBE Wiki, Mechanics). Equipment boosts (Doublehand, True Doublehand, dual wield
// "equipment ATK" passives) are capped at +300% single-wielding and +100% with two weapons: the figures the
// community's builders use, not stated by the game. Passives come from the unit's own skills (at its star, level and
// EX, with its enhancements), its equipment and its materia. A condition the page can check against the gear
// (a weapon type, one or two weapons, unarmed, a named item) is checked; anything else ("when HP drops below") is
// listed as not counted.
import { G, load, STATS } from './core.js';
import { nodesOn, boardGives, esperBoost, esperStat, unitShare } from './esperboard.js';

export const PASSIVE_CAP = 400, BOOST_CAP_ONE = 300, BOOST_CAP_TWO = 100;
const STAT_RE = '(?:HP|MP|ATK|DEF|MAG|SPR)';
const LIST_RE = new RegExp(`(${STAT_RE}(?:(?:, | and | or )${STAT_RE})*) by (\\d+(?:\\.\\d+)?)(%?)`, 'g');
const WEAPON_SLOTS = ['1', '2'];
const isShield = t => /shield/i.test(t || '');

/* ---------- reading one line of effect text ---------- */
// -> { mods: [{ stat, pct | flat | boost }], cond: text | null, res: [{ el, v }] } or null when the line isn't about stats
export function parseLine(text) {
  // "equipment ATK (50%)" is written both ways
  const m = /^(Increase|Reduce|Decrease) (.+?)(?: when (.+))?$/.exec(String(text || '').trim().replace(/^(Increase equipment [A-Z, and]+) \((\d+)%\)/, '$1 by $2%'));
  if (!m) return null;
  const sign = m[1] === 'Increase' ? 1 : -1;
  let body = m[2];
  const cond = m[3] || null;
  // elemental resistance: "resistance to Fire, Ice and Water by 25%"
  const r = /^resistance to ([A-Za-z, ]+?) by (\d+)%$/.exec(body);
  if (r) {
    if (r[1] === 'all elements') r[1] = 'Fire, Ice, Lightning, Water, Wind, Earth, Light and Dark';
    const els = r[1].split(/, | and /).map(s => s.trim()).filter(s => /^(Fire|Ice|Lightning|Water|Wind|Earth|Light|Dark)$/.test(s));
    return els.length ? { mods: [], res: els.map(el => ({ el, v: sign * +r[2] })), cond } : null;
  }
  const boost = /^equipment /.test(body);
  if (boost) body = body.slice(10);
  const mods = [];
  let rest = body.replace(LIST_RE, (_, list, n, pct) => {
    for (const stat of list.split(/, | and | or /)) mods.push(boost ? { stat, boost: sign * +n } : pct ? { stat, pct: sign * +n } : { stat, flat: sign * +n });
    return '';
  });
  rest = rest.replace(/\band\b|,/g, '').trim();
  if (!mods.length || rest) return null; // something else is in the line (damage, a buff, a chance): not a stat passive
  if (boost && mods.some(x => x.boost == null)) return null;
  return { mods, res: [], cond };
}

/* ---------- the gear a build wears, for checking conditions ---------- */
// items: [{ slot, name, type, twoHanded, el: [elements it inflicts] }]
function gearFacts(items) {
  const weapons = items.filter(i => WEAPON_SLOTS.includes(i.slot) && i.cat === 'Weapon');
  const shield = items.some(i => isShield(i.type));
  return { weapons, shield, items };
}
const lc = s => String(s || '').toLowerCase();
// true / false when the condition can be checked against the gear, null when it can't
export function condHolds(cond, g) {
  if (!cond) return true;
  const c = lc(cond).trim();
  const w = g.weapons, one = w.length === 1;
  if (c === 'unarmed') return w.length === 0;
  if (c === 'armed with two weapons') return w.length === 2;
  if (c === 'armed with a single weapon (and no shield)') return one && !g.shield;
  if (c === 'armed with a single weapon') return one;
  if (c === 'armed with a single one-handed weapon (and no shield)') return one && !w[0].twoHanded && !g.shield;
  if (c === 'armed with a single one-handed weapon') return one && !w[0].twoHanded;
  if (c === 'armed with a single two-handed weapon') return one && !!w[0].twoHanded;
  let m = /^armed with an? (fire|ice|lightning|water|wind|earth|light|dark) weapon$/.exec(c);
  if (m) return w.some(x => x.el.map(lc).includes(m[1]));
  m = /^armed with a single (.+?)( \(and no shield\))?$/.exec(c);
  if (m) { const types = m[1].split(/, | or /).map(t => t.trim()); return one && types.includes(lc(w[0].type)) && !(m[2] && g.shield); }
  m = /^equipped with an? (.+)$/.exec(c);
  if (m) { const types = m[1].split(/, | or /).map(t => t.trim()); if (types.every(t => KNOWN_TYPES.has(t))) return g.items.some(i => types.includes(lc(i.type))); }
  m = /^equipped with (.+)$/.exec(cond.trim());
  if (m) { const names = m[1].split(/, | or /).map(t => lc(t.trim())); return g.items.some(i => names.includes(lc(i.name))); }
  return null;
}
const KNOWN_TYPES = new Set(['short sword', 'throwing weapon', 'sword', 'great sword', 'katana', 'axe', 'hammer', 'mace', 'spear', 'fist weapon', 'rod', 'staff', 'bow', 'gun', 'whip', 'instrument', 'light shield', 'heavy shield', 'hat', 'helm', 'cloth armor', 'light armor', 'heavy armor', 'robe', 'accessory']);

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

/**
 * compute({ u, f, copy, build, cap, items: Map key -> item file, esper: file, vc: file, upMap })
 * copy: { f, ex, lv, pots[6], doors[6], up }   build: { eq: {slot: id}, mat: [ids], es: { id, r, lv, board }, vc, vclv }
 * -> { stats: { HP: { total, base, pot, door, ex, pct, pctPts, gear, boost, boostPts, flat, esper, vc, parts: [...] } },
 *      res: { Fire: { total, parts } }, notCounted: [{ src, text }], capped: { pct: [stats], boost: [stats] } }
 * parts: { kind: base|pot|door|ex|passive|gear|boost|flat|esper|vc, src: label, v } (v in points; for passive and boost
 * also pct). Every number a page shows is in parts, so the breakdown and the total always agree.
 */
export function compute({ u, f, copy, build, cap, items, esper, vc, upMap }) {
  const lv = Math.min(cap, Math.max(1, copy.lv || cap));
  const b = build || {};
  // the gear
  const worn = Object.entries(b.eq || {}).map(([slot, id]) => { const it = items.get('e' + id); return it ? { slot, id, it } : null; }).filter(Boolean);
  const facts = gearFacts(worn.map(({ slot, it }) => ({ slot, name: it.name, type: it.equip?.type || it.type, cat: it.category, twoHanded: !!it.equip?.twoHanded, el: it.equip?.stats?.element_inflict ? [].concat(it.equip.stats.element_inflict) : [] })));
  const mats = (b.mat || []).filter(Boolean).map(id => items.get('m' + id)).filter(Boolean);

  // every passive line, with where it came from
  const lines = [];
  const enh = enhancedEffects(u, copy, upMap);
  for (const s of u.skills || []) {
    if (s.type !== 'Passive' || !skillOpen(s, { ...copy, lv }, cap)) continue;
    const e = enh.get(s.name);
    for (const t of e?.effects || s.effects || []) lines.push({ src: e ? `${s.name} +${e.plus}` : s.name, kind: 'unit', t });
  }
  const itemLines = (it, kind) => {
    const out = [];
    for (const t of it.effects || []) if (!/^Grant '/.test(t)) out.push({ src: it.name, kind, t });
    for (const g of it.grants || []) if (g.type === 'Passive') for (const t of g.effects || []) out.push({ src: `${it.name} (${g.name})`, kind, t });
    return out;
  };
  for (const { it } of worn) lines.push(...itemLines(it, 'gear'));
  // unique materia counts once
  const seenUnique = new Set();
  for (const m of mats) { if (m.materia?.unique) { if (seenUnique.has(m.key)) continue; seenUnique.add(m.key); } lines.push(...itemLines(m, 'materia')); }

  // the esper's board: its passives work for the unit like any other
  const es0 = b.es?.id && esper?.ranks?.length ? { r: Math.min(esper.ranks.length, Math.max(1, b.es.r || esper.ranks.length)) } : null;
  const nodes = es0 ? nodesOn(esper, b.es.board, es0.r) : [], board = boardGives(nodes);
  for (const n of nodes) if (n.kind === 'passive') for (const t of n.skill?.effects || []) lines.push({ src: `${n.label} (${esper.name})`, kind: 'esper', t });

  const pct = Object.fromEntries(STATS.map(k => [k, []])), boost = Object.fromEntries(STATS.map(k => [k, []])), flat = Object.fromEntries(STATS.map(k => [k, []]));
  const res = {}, notCounted = [];
  for (const L of lines) {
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
    const r = es0.r, R = esper.ranks[r - 1], more = lines.reduce((n, L) => n + esperBoost(L.t), 0);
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

  const stats = {}, capped = { pct: [], boost: [] };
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
    const pUse = Math.min(PASSIVE_CAP, pSum);
    if (pSum > PASSIVE_CAP) capped.pct.push(k);
    const pScale = pSum ? pUse / pSum : 0;
    for (const x of pct[k]) parts.push({ kind: 'passive', from: x.kind, src: x.src, pct: x.pct, v: Math.round(B * x.pct / 100 * pScale) });
    // equipment: each item's flat stat (a minus shown as one)
    let E = 0;
    for (const { slot, it } of worn) { const v = +it.equip?.stats?.[k] || 0; if (v) { E += v; parts.push({ kind: 'gear', src: it.name, slot, v }); } }
    // equipment boosts: one-weapon and two-weapon caps
    const one = boost[k].filter(x => !x.two), two = boost[k].filter(x => x.two);
    for (const [list, lim] of [[one, BOOST_CAP_ONE], [two, BOOST_CAP_TWO]]) {
      const s = list.reduce((n, x) => n + x.pct, 0), use = Math.min(lim, s), sc = s ? use / s : 0;
      if (s > lim) capped.boost.push(k);
      for (const x of list) parts.push({ kind: 'boost', from: x.kind, src: x.src, pct: x.pct, v: Math.round(E * x.pct / 100 * sc) });
    }
    for (const x of flat[k]) parts.push({ kind: 'flat', from: x.kind, src: x.src, v: x.v });
    if (es?.out[k]) parts.push({ kind: 'esper', src: es.label, v: es.out[k] });
    if (vcs?.out[k]) parts.push({ kind: 'vc', src: vcs.label, v: vcs.out[k] });
    const sum = kind => parts.filter(p => p.kind === kind).reduce((n, p) => n + p.v, 0);
    stats[k] = { total: parts.reduce((n, p) => n + p.v, 0), base, pot, door, ex, pctSum: pSum, pctUse: pUse, passive: sum('passive'), gear: E, boost: sum('boost'), flat: sum('flat'), esper: sum('esper'), vc: sum('vc'), parts };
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
  return { lv, stats, res: R, notCounted, capped, gear: worn, materia: mats };
}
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
  return { items: new Map(files.filter(([, d]) => d)), esper, vc };
}
