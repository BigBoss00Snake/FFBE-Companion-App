// ffbe-weapon-enh.mjs: the abilities a weapon can get in Steel Castle Melfikya ("Item World") and the other equipment enhancement
// events (a reader's suggestion, 2026-12-18) -> data/weapon-enh.json. A weapon has three slots; only weapons can be enhanced.
//   which ability goes on which weapon   tools/weapon-enh.json: the FFBE Wiki's ability pages, and for a few older weapons the
//                                        community builder FFBE Equip's list (marked "builder")
//   what it does                         the game's own skill data, by id (names match one to one); "fx" in the source file where
//                                        the game only names another effect (Auto-Regen): the wiki's amounts
//   node tools/ffbe-weapon-enh.mjs        (after items and skills)
import fs from 'node:fs';
import path from 'node:path';
import { skillBucket } from '../site/app/skillkey.js';
const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), J = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const P = J(path.join(ROOT, 'tools', 'cache', 'datamine', 'gl', 'skills_passive.json')), SRC = J(path.join(ROOT, 'tools', 'weapon-enh.json'));
const items = J(path.join(DATA, 'items.json')).rows, byName = new Map();
for (const [k, r] of Object.entries(items)) if (r[1] === 'equip' && r[2] === 'Weapon') (byName.get(r[0]) || byName.set(r[0], []).get(r[0])).push([k.slice(1), r]);
const idsOf = new Map(); for (const [k, r] of Object.entries(P)) (idsOf.get(r.name) || idsOf.set(r.name, []).get(r.name)).push(k);
const bad = [];
// the effect in words: the skill's own lines; one that only starts another skill is written out on the Skills page
function effects(id, name) {
  const l = (P[id]?.effects || []).flat();
  if (!l.some(t => /^(Gain|Use|Cast) /.test(t))) return l;
  const f = path.join(DATA, 'skills', `${String(skillBucket(name)).padStart(3, '0')}.json`), vs = fs.existsSync(f) ? J(f)[name] : null;
  const v = (vs || []).find(x => l.filter(t => !/^(Gain|Use|Cast) /.test(t)).every(t => x.fx.includes(t)));
  return v ? v.fx : l.map(t => t.replace(/ \(\d{4,}\)/g, ''));
}
const out = [];
for (const e of SRC) {
  const id = String(e.id || (idsOf.get(e.name) || [])[0] || ''); if (!P[id]) { bad.push(`no skill: ${e.name}`); continue; }
  const on = (e.items || []).flatMap(n => { const l = /^\d+$/.test(n) ? (items[`e${n}`] ? [n] : []) : (byName.get(n) || byName.get(n.replace(/ \(Item\)$/, '')) || []).map(x => x[0]); if (!l.length) bad.push(`no weapon "${n}" for ${e.name}`); return l; });
  const was = out.find(x => x.id === id);
  if (was) { if (on.length) was.items = [...new Set([...(was.items || []), ...on])]; continue; }
  if (e.items && !on.length) continue;
  out.push({ id, name: e.name, ic: P[id].icon || null, tier: e.tier || (e.types ? 'rare' : 'unique'), fx: e.fx || effects(id, e.name), ...(e.types ? { types: e.types } : {}), ...(on.length ? { items: on } : {}) });
}
fs.writeFileSync(path.join(DATA, 'weapon-enh.json'), JSON.stringify({ about: 'Weapon enhancements from Steel Castle Melfikya and other equipment enhancement events. tier: common (any weapon), rare (a weapon type, or any), unique (single weapons).', slots: 3, list: out }));
console.log(`weapon enhancements: ${out.filter(x => x.tier === 'common').length} common, ${out.filter(x => x.tier === 'rare').length} rare, ${out.filter(x => x.tier === 'unique').length} unique for ${new Set(out.flatMap(x => x.items || [])).size} weapons`);
if (bad.length) console.log('  ' + bad.join('\n  '));
