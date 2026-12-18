// ffbe-gear.mjs: data/gear.json, what the build pickers (site/app/boxunit.js) need to list, sort and check every piece of
// equipment and materia without opening 6,000 item files:
//   e: { id: [HP, MP, ATK, DEF, MAG, SPR, twoHanded 0/1, req, effect] }   m: { id: [unique 0/1, req, effect] }
// req is who may wear it: "" anyone, "u:<unit id>|<unit id>" those units, "g:1" / "g:2" one gender, "r:<rule>" a group
// (a series, a role, a category: data/party-rules.json items). effect is the item's first passive line (or its first effect), cut to 90 characters.
// Run after tools/ffbe-items.mjs (it reads data/items/*.json).
//   node tools/ffbe-gear.mjs
import fs from 'node:fs/promises';
import path from 'node:path';

const DATA = path.resolve(import.meta.dirname, '..', 'site', 'games', 'ffbe', 'data');
const dir = path.join(DATA, 'items');
const files = (await fs.readdir(dir)).filter(f => /^[em]\d+\.json$/.test(f));
const out = { about: 'Equipment and materia for the build pickers. Built by tools/ffbe-gear.mjs.', e: {}, m: {} };
const req = r => {
  if (!r) return '';
  const [k, v] = Array.isArray(r) ? r : [r];
  if (k === 'UNIT_ID') return `u:${[].concat(v).join('|')}`;
  if (k === 'SEX') return `g:${v}`;
  return `r:${[].concat(v).join('|')}`; // a group rule (data/party-rules.json items)
};
const firstLine = d => {
  const g = (d.grants || []).find(x => x.type === 'Passive' && x.effects?.length);
  const t = g ? g.effects[0] : (d.effects || []).find(x => !/^Grant '/.test(x)) || (d.effects || [])[0] || '';
  return t.length > 90 ? `${t.slice(0, 88)}…` : t;
};
await Promise.all(files.map(async f => {
  const d = JSON.parse(await fs.readFile(path.join(dir, f), 'utf8'));
  if (f[0] === 'e' && d.equip) {
    const s = d.equip.stats || {};
    out.e[d.id] = [...['HP', 'MP', 'ATK', 'DEF', 'MAG', 'SPR'].map(k => +s[k] || 0), d.equip.twoHanded ? 1 : 0, req(d.equip.requirements), firstLine(d)];
  } else if (f[0] === 'm') out.m[d.id] = [d.materia?.unique ? 1 : 0, req(d.materia?.requirements), firstLine(d)];
}));
const text = JSON.stringify(out);
await fs.writeFile(path.join(DATA, 'gear.json'), text);
console.log(`gear.json: ${Object.keys(out.e).length} equipment, ${Object.keys(out.m).length} materia, ${(text.length / 1024).toFixed(0)} KB`);

/* ---------- data/gear-fx.json: what the gear picker (site/app/gearpick.js) weighs, without opening 6,700 files (2026-12-17) ----------
   L: every distinct passive line that matters to a choice (stats, killers, LB damage, dual wield, evasion...), in words
   e: { id: [type, [line numbers], elements, variance, how] }   m: { id: [[lines], how, limit group] }
   v: { id: [[HP MP ATK DEF MAG SPR at its top level], [[line, who number]...], how] }   W: the "who" texts of vision cards; R: who a line works for, where it isn't everyone
   how adds up: 1 Trust Master reward, 2 Super Trust, 4 another source in the original game, 8 a source in Exvius Offline; 0: none known */
import { readFx, vcLine } from '../site/app/fx.js';
{
  const L = [], at = new Map(), W = [], wAt = new Map();
  const line = t => { if (!readFx(t)) return -1; if (!at.has(t)) { at.set(t, L.length); L.push(t); } return at.get(t); };
  const who = w => { if (!w) return -1; if (!wAt.has(w)) { wAt.set(w, W.length); W.push(w); } return wAt.get(w); };
  const R = [], rAt = new Map(), reqNo = q => { if (!rAt.has(q)) { rAt.set(q, R.length); R.push(q); } return rAt.get(q); };
  const eo = JSON.parse(await fs.readFile(path.join(DATA, 'offline', 'item-sources.json'), 'utf8').catch(() => '{}'));
  // materia the game lets a unit wear only one of, across a group (F_MATERIA_LIMIT_MST: the +1 and +2 of one materia)
  const group = new Map();
  for (const [i, l] of (await fs.readFile(path.join(import.meta.dirname, 'cache', 'offline', 'text', 'F_MATERIA_LIMIT_MST.ndjson'), 'utf8').catch(() => '')).split('\n').filter(Boolean).entries())
    for (const id of JSON.parse(l).H5jBL0Vf.split(',')) if (!group.has(id)) group.set(id, i + 1);
  const fx = { about: 'What the gear picker weighs. Built by tools/ffbe-gear.mjs.', L, W, R, e: {}, m: {}, v: {} };
  const howOf = (key, d) => { const g = d.get || {}, t = g.trust || [];
    return (t.some(x => !/super/i.test(x.kind)) ? 1 : 0) + (t.some(x => /super/i.test(x.kind)) ? 2 : 0)
      + (g.exchange?.length || g.missionTotal || g.recipes?.length || g.eventTotal || d.curated || (g.wiki || []).some(w => !/trust master/i.test(w.group)) ? 4 : 0) + (eo[key] ? 8 : 0); };
  for (const f of files.sort()) {
    const d = JSON.parse(await fs.readFile(path.join(dir, f), 'utf8'));
    // a line that only works for some units: [line, number in R]
    const lines = [...(d.effects || []).filter(t => !/^Grant '/.test(t)).map(t => line(t)), ...(d.grants || []).filter(g => g.type === 'Passive').flatMap(g => (g.effects || []).map(t => { const i = line(t); return i >= 0 && g.req ? [i, reqNo(g.req)] : i; }))].filter(i => Array.isArray(i) || i >= 0);
    for (const [el, n] of Object.entries(d.equip?.stats?.element_resist || {})) { const i = line(`${n < 0 ? 'Reduce' : 'Increase'} resistance to ${el[0].toUpperCase()}${el.slice(1).toLowerCase()} by ${Math.abs(n)}%`); if (i >= 0) lines.push(i); }
    if (f[0] === 'e' && d.equip) {
      const v = d.equip.variance, el = d.equip.stats?.element_inflict;
      fx.e[d.id] = [d.equip.type || d.type, lines, el ? [].concat(el).map(x => x.toLowerCase()).join(',') : '', v ? +((v[0] + v[1]) / 2).toFixed(3) : 0, howOf(d.key, d)];
    } else if (f[0] === 'm') fx.m[d.id] = [lines, howOf(d.key, d), group.get(d.id) || 0];
  }
  const S = ['HP', 'MP', 'ATK', 'DEF', 'MAG', 'SPR'], vdir = path.join(DATA, 'visioncards');
  for (const f of (await fs.readdir(vdir)).sort()) {
    const d = JSON.parse(await fs.readFile(path.join(vdir, f), 'utf8')), st = S.map(k => (d.stats || []).filter(s => s.k === k).reduce((n, s) => n + (+s.max || 0), 0));
    const lines = (d.skills || []).flatMap(s => s.effects || []).map(vcLine).filter(Boolean).map(l => [line(l.t), who(l.who)]).filter(x => x[0] >= 0);
    fx.v[d.id] = [st, lines, (d.get || []).length || d.acquisition ? 4 : 0];
  }
  const out2 = JSON.stringify(fx);
  await fs.writeFile(path.join(DATA, 'gear-fx.json'), out2);
  console.log(`gear-fx.json: ${L.length} distinct lines, ${Object.keys(fx.v).length} vision cards, ${group.size} one-only materia, ${(out2.length / 1024).toFixed(0)} KB; no known source: ${Object.values(fx.e).filter(x => !x[4]).length} equipment, ${Object.values(fx.m).filter(x => !x[1]).length} materia`);
}
