// ffbe-gear.mjs: data/gear.json, what the build pickers (site/app/boxunit.js) need to list, sort and check every piece of
// equipment and materia without opening 6,000 item files:
//   e: { id: [HP, MP, ATK, DEF, MAG, SPR, twoHanded 0/1, req, effect] }   m: { id: [unique 0/1, req, effect] }
// req is who may wear it: "" anyone, "u:<unit id>|<unit id>" those units, "g:1" / "g:2" one gender, "r" a group rule
// the data doesn't name. effect is the item's first passive line (or its first effect), cut to 90 characters.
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
  return 'r';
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
