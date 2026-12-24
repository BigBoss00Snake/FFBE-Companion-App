// eo-skills.mjs: what the abilities and Limit Bursts of the units only Exvius Offline has do, in the same words as every
// other unit's page (used by eo-units.mjs; owner, 2026-12-11: "the abilities are missing information like passive").
//   type, MP     F_ABILITY_MST: KosY4a18 1 = passive, 2 = active; 8cY9hejo = MP (checked on ~28,000 abilities the datamine
//                also has: 99.9% and 100% the same)
//   effects      the datamine pairs every raw effect record [area, target, type, params] with its English text. A record the
//                offline app wrote itself gets the text of the identical record; nothing is guessed. A plain attack's text also
//                depends on its hits' total damage, so that is part of the match. An ability with any effect that has no
//                identical record, or that needs certain equipment, keeps the offline app's own description
//   cooldowns    "Unlock X (id) on turn 1 [5 turns CD]" and "Gain X (id) at the start of a battle" name another ability: what
//                that one does is listed too
//   Limit Burst  F_LIMITBURST_LV_MST: the numbers at its first and last level
//   upgrades     F_SUBLIMATION_RECIPE_MST: +1 / +2 steps with their materials and Gil
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { skillLines, tidy, iconOf } from './skill-text.mjs';

const nd = f => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l)) : []);
const num = s => (/^-?\d+$/.test(s) ? +s : s);
// "11&160,-1,3" -> [[11,160],-1,3], as the datamine writes parameters
const params = s => s.split(',').map(x => (x.includes('&') ? x.split('&').map(num) : num(x)));
const DUD = /^(?:Unknown |Error:|No effect$|Dummy entry$)/i;

export function skillReader(ROOT) {
  const OFF = path.join(ROOT, 'tools', 'cache', 'offline'), TXT = path.join(OFF, 'text'), PK = path.join(OFF, 'packs');
  const dm = (s, f) => { const p = path.join(ROOT, 'tools', 'cache', 'datamine', s, `${f}.json`); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {}; };
  const SK = {}, LB = [];
  for (const s of ['jp', 'gl']) { // Global last: its English wins
    for (const [f, type] of [['skills_ability', 'Active'], ['skills_passive', 'Passive'], ['skills_magic', 'Magic']]) for (const [id, r] of Object.entries(dm(s, f))) SK[id] = { r, type };
    LB.push(...Object.values(dm(s, 'limitbursts')));
  }
  // raw effect record -> its text; a record seen with two different texts is left out
  const text = new Map();
  const total = d => (d?.[0] || []).reduce((a, b) => a + b, 0);
  const keyOf = (e, dmg) => JSON.stringify(e) + (e[0] === 2 || e[0] === 1 ? (e[2] === 1 ? `|${dmg}` : '') : '');
  const learn = (raw, txt, dmg, plain) => (raw || []).forEach((e, i) => {
    const t = [txt?.[i]].flat(2).filter(Boolean); if (!t.length || t.some(x => typeof x !== 'string' || DUD.test(x))) return;
    if (!plain && e[2] === 1) return; // a plain attack's text carries the ability's element: only element-less ones teach it
    const k = keyOf(e, dmg), v = JSON.stringify(t), had = text.get(k);
    if (had === undefined) text.set(k, v); else if (had !== v) text.set(k, null);
  });
  for (const { r } of Object.values(SK)) learn(r.effects_raw, r.effects, total(r.attack_damage), !r.element_inflict);
  // a Limit Burst's level rows run from the first level to the last: the first goes with the min text, the last with the max
  for (const l of LB) if (l.levels?.length) for (const [row, t] of [[l.levels[0], l.min_level], [l.levels.at(-1), l.max_level]]) learn(row[1], t, total(l.attack_damage), !l.element_inflict);
  const textOf = (e, dmg) => {
    const t = text.get(keyOf(e, dmg)); if (t) return JSON.parse(t);
    // LB damage up (type 120) with a percentage no known record has: the same record at 300%, with the number changed
    if (e[2] === 120) { const m = text.get(JSON.stringify([e[0], e[1], 120, [300, ...e[3].slice(1)]])); if (m) return JSON.parse(m).map(x => x.replace('300%', `${e[3][0]}%`)); }
    return null;
  };
  const rawOf = (r, par = r.Ha9G5sCS) => { const p = par.split('@'), a = r.a4hXTIm0.split('@'), b = r.oPD4yL58.split('@');
    return r['2kq0BpnD'].split('@').map((t, i) => [+b[i], +a[i], +t, params(p[i] || '')]); };
  // hits: "42:100:2:2-60:50:2:2" = frame : share of the damage
  const hitsOf = r => String(r.a9DvZ70c || '').split('-').filter(Boolean).map(x => +x.split(':')[1]);
  // an attack with an element of its own (Jn6BbR2P, one flag per element) reads "Physical fire damage": the records do not say so, so it is not decoded
  const decode = (r, par) => { if (/[1-9]/.test(r.Jn6BbR2P)) return null; const dmg = hitsOf(r).reduce((a, b) => a + b, 0), out = rawOf(r, par).map(e => textOf(e, dmg)); return out.every(Boolean) ? out.flat() : null; };

  const mst = new Map(nd(path.join(TXT, 'F_ABILITY_MST.ndjson')).map(r => [r.Ga5V42LZ, r]));
  const magic = new Map(nd(path.join(TXT, 'F_MAGIC_MST.ndjson')).map(r => [r.QV1HE7Wq, r])), icons = new Map(nd(path.join(TXT, 'F_ICON_MST.ndjson')).map(r => [r['0HUPxDf1'], r.qtkvrS60]));
  // its picture, as on every other unit: the game data's, else the offline app's own (F_ICON_MST)
  const icOf = id => { const ic = iconOf(SK[id]?.r) || iconOf({ icon: icons.get((mst.get(id) || magic.get(id))?.['0HUPxDf1']) }); return ic ? { ic } : {}; };
  const names = new Map(nd(path.join(TXT, 'F_TEXT_ABILITY_NAME.ndjson')).map(r => [r.key.slice(r.key.lastIndexOf('_') + 1), r.v?.[0]]));
  const descs = new Map(nd(path.join(TXT, 'F_TEXT_ABILITY_EXPLAIN_SHORT.ndjson')).map(r => [r.key.slice(r.key.lastIndexOf('_') + 1), r.v?.[0]]));
  const lbMst = new Map(nd(path.join(TXT, 'F_LIMITBURST_MST.ndjson')).map(r => [r.PR2HIc71, r]));
  const lbLv = new Map(); // id -> [first, last] level rows
  for (const r of nd(path.join(PK, 'F_LIMITBURST_LV_MST.ndjson'))) { const x = lbLv.get(r.PR2HIc71) || [r, r]; if (+r['7wV3QZ80'] < +x[0]['7wV3QZ80']) x[0] = r; if (+r['7wV3QZ80'] > +x[1]['7wV3QZ80']) x[1] = r; lbLv.set(r.PR2HIc71, x); }
  const lbNames = new Map(nd(path.join(TXT, 'F_TEXT_LIMIT_BURST_NAME.ndjson')).map(r => [r.key.slice(r.key.lastIndexOf('_') + 1), r.v?.[0]]));
  const lbText = new Map(nd(path.join(TXT, 'F_TEXT_LIMIT_BURST_DES.ndjson')).map(r => [r.key.slice(r.key.lastIndexOf('_') + 1), r.v?.[0]]));
  const recipes = nd(path.join(PK, 'F_SUBLIMATION_RECIPE_MST.ndjson'));
  const items = JSON.parse(readFileSync(path.join(ROOT, 'site', 'games', 'ffbe', 'data', 'items.json'), 'utf8'));

  // the description as steps: sentences, a leading "(One use every 5 turns)", and ", then" (not ", then every five turns")
  const steps = t => String(t || '').replace(/\s*Refer to long description for full details\.?/i, '').trim().replace(/^\(([^)]*)\)\s*/, '$1. ')
    .split(/(?<=[.!])\s+(?=[A-Z(])|,\s*then\s+(?!every\b)/).map(s => s.trim().replace(/\.$/, '')).filter(Boolean).map(s => s[0].toUpperCase() + s.slice(1));
  // the game's own record, with what a named ability does written out, as on every unit page
  const gameFx = id => (SK[id] ? skillLines(SK[id].r, x => SK[x]?.r, { passive: SK[id].type === 'Passive' }).filter(x => x !== 'No effect') : []);
  const ability = id => {
    const r = mst.get(id), g = SK[id], d = descs.get(id) || null;
    let effects = g ? gameFx(id) : [], from = effects.length ? 'game' : null;
    if (!effects.length && r && !r.t5Q4wZ7v) { const t = decode(r); if (t) { effects = t.map(tidy); from = 'game'; } }
    if (!effects.length) { effects = steps(d); from = effects.length ? 'offline' : null; }
    // a multi-cast lists the abilities it can use (type 102: [.., [ids], .., how many, ..])
    if (!g && r?.['2kq0BpnD'] === '102') {
      const ids = String(r.Ha9G5sCS.split(',')[1]).split('&').map(x => names.get(x) || mst.get(x)?.G4L0YIB2).filter(Boolean).map(n => n.replace(/ \+\d$/, ''));
      effects.push(`Works with ${[...new Set(ids)].join(', ')}`);
    }
    return { name: names.get(id) || g?.r.name || r?.G4L0YIB2 || null, type: g?.type || (r ? (r.KosY4a18 === '1' ? 'Passive' : 'Active') : null), mp: (g ? g.r.cost?.MP : +r?.['8cY9hejo']) || null, ...icOf(id), effects, from };
  };
  const limitBurst = id => {
    const r = lbMst.get(id); if (!r) return {};
    const [lo, hi] = lbLv.get(id) || [];
    const fr = String(r.a9DvZ70c || '').split('-').filter(Boolean).map(x => x.split(':').map(Number)).filter(x => x[1] > 0).map(x => x[0]);
    const d = lbText.get(id) || r['6uvHX2JG'] || '', say = par => decode(r, par) || steps(d); // no exact match: the offline app's own words
    return { name: lbNames.get(id) || r.G4L0YIB2, frames: fr, min: say(lo?.Ha9G5sCS), max: say(hi?.Ha9G5sCS), levels: hi ? +hi['7wV3QZ80'] : null, hits: hitsOf(r).filter(Boolean).length || null };
  };
  const upgrades = ids => {
    const out = new Map();
    const mine = recipes.filter(r => r['25oxcKwN'].split(',').some(u => ids.includes(u)));
    const base = id => { let at = id; for (let i = 0; i < 5; i++) { const p = mine.find(r => r.Q1n9iYgz === at); if (!p) break; at = p.hxu12ZFS; } return at; };
    for (const r of mine) {
      const b = base(r.hxu12ZFS), was = ability(r.hxu12ZFS), now = ability(r.Q1n9iYgz);
      if (!out.has(b)) out.set(b, { id: b, skill: names.get(b) || b, steps: [] });
      const x = out.get(b);
      x.steps.push({ plus: x.steps.length + 1, id: r.Q1n9iYgz, name: names.get(r.Q1n9iYgz), ...(now.ic ? { ic: now.ic } : {}), effects: [...now.effects, ...(now.mp !== was.mp ? [`Costs ${now.mp || 0} MP instead of ${was.mp || 0}`] : [])], gil: +r['7UR4J2SE'] || 0,
        needs: r.HS7V6Ww1.split(',').filter(Boolean).map(m => { const [, i, n] = m.split(':'); const row = items.rows[`i${i}`]; return { key: row ? `i${i}` : null, name: row?.[0] || `Item ${i}`, icon: row?.[4] || null, n: +n }; }) });
    }
    return [...out.values()];
  };
  return { ability, limitBurst, upgrades };
}
