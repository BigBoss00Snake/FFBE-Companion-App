// ffbe-bestiary.mjs: the Bestiary (#/bestiary, site/app/bestiary.js) and "Dropped by" on item pages (owner, 2026-12-24).
//   node tools/ffbe-bestiary.mjs     run by build.mjs, after offline (tools/cache/offline/bestiary-raw.json) and eo-items
// Writes data/bestiary.json (the list), data/bestiary/<species>.json (each enemy) and data/drops/<nn>.json (who drops an item:
// 64 files by a hash of the item's key, like the descriptions).
// Names and descriptions are the game's own bestiary (F_MONSTER_DICTIONARY_*, tools/cache/offline/monster); an enemy that is
// not in it has the name its fights use. Pictures: tools/ffbe-monsters.py.
import fs from 'node:fs';
import path from 'node:path';
import { descBucket } from '../site/app/i18n-key.js';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), PIC = path.join(DATA, '..', 'assets', 'monsters'), SRC = path.join(ROOT, 'tools', 'cache', 'offline', 'monster');
const json = p => JSON.parse(fs.readFileSync(p, 'utf8')), CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
const raw = json(path.join(ROOT, 'tools', 'cache', 'offline', 'bestiary-raw.json'));
const nd = f => (fs.existsSync(path.join(SRC, f)) ? fs.readFileSync(path.join(SRC, f), 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l)) : []);
const text = f => new Map(nd(f).map(r => [r.key.slice(r.key.lastIndexOf('_') + 1), clean(r.v?.[0])]));
const clean = s => String(s || '').replace(/\u001a/g, '').replace(/\s*(<br\s*\/?>|\\n|\n)\s*/gi, ' ').replace(/ {2,}/g, ' ').trim();
const dic = new Map(nd('F_MONSTER_DICTIONARY_MST.ndjson').map(r => [r.V9j8wJcC, r]));
if (!dic.size) console.log('warning: no monster dictionary in tools/cache/offline/monster: names come from the fights, descriptions are left out');
const nameEn = text('F_TEXT_MONSTER_DICTIONARY_NAME.ndjson'), long = text('F_TEXT_MONSTER_DIC_EXPLAIN_LONG.ndjson'), short = text('F_TEXT_MONSTER_DIC_EXPLAIN_SHORT.ndjson');
const RACE = ['Beasts', 'Avians', 'Aquatics', 'Demons', 'Humans', 'Machinas', 'Dragons', 'Fairies', 'Insects', 'Stones', 'Plants', 'Reapers'];
// an item only Exvius Offline has: found by its name
const eoKey = new Map(Object.entries(json(path.join(DATA, 'offline', 'eo-items.json')).rows).map(([k, r]) => [r[0], k]));
const itemKey = r => (r.k === 'i' ? r.id : r.k === 'x' ? eoKey.get(r.name) || null : null);
const size = f => { const b = Buffer.alloc(30), h = fs.openSync(f, 'r'); fs.readSync(h, b, 0, 30, 0); fs.closeSync(h); return b.toString('latin1', 12, 16) === 'VP8X' ? [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1] : null; };
const one = r => (r && r[0] === r[1] ? r[0] : r);

const dropsOf = new Map();
for (const d of raw.drops) for (const [sp, how, n, pct, o, at] of d.by) (dropsOf.get(sp) || dropsOf.set(sp, []).get(sp)).push({ ...d.r, ...(d.r.k === 'x' && itemKey(d.r) ? { id: itemKey(d.r) } : {}), how, n: one(n), pct: one(pct), o, places: at.length });

const own = json(path.join(ROOT, 'tools', 'jp-en-unofficial.json')), sameName = new Map();
for (const [id, d] of dic) { const e = nameEn.get(id), jp = clean(d.G4L0YIB2); if (e && jp && !CJK.test(e) && !sameName.has(jp)) sameName.set(jp, e); }
const ids = [...new Set([...dic.keys(), ...Object.keys(raw.species)])], names = new Map(), rows = [];
fs.rmSync(path.join(DATA, 'bestiary'), { recursive: true, force: true }); fs.mkdirSync(path.join(DATA, 'bestiary'), { recursive: true });
const ORDER = { u: 0, d: 1, r: 2, S: 3, s: 4 };
let noName = 0, noDesc = 0, noPic = 0;
for (const id of ids) {
  const s = raw.species[id], d = dic.get(id), jp = clean(d?.G4L0YIB2) || null, inFights = (s?.names || []).filter(Boolean);
  // no English anywhere: the English of the same Japanese name, else this companion's own translation, said on its page
  const known = [nameEn.get(id), ...inFights].find(x => x && !CJK.test(x)) || sameName.get(jp), bare = known || own[jp] || own[inFights[0]] || inFights[0]?.replace(/^(.*?) \(([^()]*[\u3040-\u9fff].*)\)$/, '$1') || jp, name = bare, mine = !known && !CJK.test(bare);
  if (!name) { noName++; continue; }
  names.set(id, name);
  const pic = fs.existsSync(path.join(PIC, `${id}.webp`)), idle = path.join(PIC, 'idle', `${id}.webp`), desc = [long.get(id), short.get(id)].find(x => x && !CJK.test(x)) || null;
  if (!pic) noPic++; if (!desc) noDesc++;
  const races = s?.races || String(d?.a9qg8vnP || '').split(',').map(x => RACE[x - 1]).filter(Boolean);
  const drops = (dropsOf.get(id) || []).sort((a, b) => ORDER[a.how] - ORDER[b.how] || [b.pct].flat().at(-1) - [a.pct].flat().at(-1) || (a.name < b.name ? -1 : 1));
  // the places it is met: the map first, then events; [name, area, event page, quests, level, HP, boss, only in Exvius Offline, quest names]
  const at = (s?.at || []).map(([p, q, lv, hp, boss, o, quests]) => { const [n, area, ev] = raw.places[p]; return [n, area, ev ? p : null, q, one(lv), one(hp), boss, o, quests.filter(x => x !== n)]; });
  at.sort((a, b) => !!a[2] - !!b[2] || [a[4]].flat()[0] - [b[4]].flat()[0]);
  fs.writeFileSync(path.join(DATA, 'bestiary', `${id}.json`), JSON.stringify({ id, name, nameJp: jp, ...(mine ? { own: true } : {}), also: [...new Set(inFights)].filter(x => x !== name && !CJK.test(x)), races, desc, boss: !!s?.boss, lv: one(s?.lv) ?? null, hp: one(s?.hp) ?? null,
    res: s?.res || {}, resVaries: (s?.resN || 0) > 1, immune: s?.imm || [], pic, idle: fs.existsSync(idle) ? size(idle) : null, drops, at }));
  rows.push([+d?.Z0EN6jSh || 1e6, // late Japan enemies have no number: they come last
     id, [name, jp, races.map(r => RACE.indexOf(r)), one(s?.lv) ?? 0, one(s?.hp) ?? 0, s?.boss ? 1 : 0, at.length, Object.entries(s?.res || {}).filter(x => x[1] < 0).map(x => x[0]), pic ? 1 : 0, drops.length, [...new Set(inFights)].filter(x => x !== name && !CJK.test(x)).slice(0, 6).join('|'), at.length && at.every(a => a[7]) ? 1 : 0]]);
}
rows.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
fs.writeFileSync(path.join(DATA, 'bestiary.json'), JSON.stringify({ about: 'Enemies in the order of the game\'s own bestiary. Built by tools/ffbe-bestiary.mjs.', races: RACE, fields: ['name', 'nameJp', 'races', 'lv', 'hp', 'boss', 'places', 'weak', 'pic', 'drops', 'also', 'eo'], order: rows.map(r => r[1]), rows: Object.fromEntries(rows.map(r => [r[1], r[2]])) }));

// who drops an item: by enemy, and by place
const files = Array.from({ length: 64 }, () => ({}));
let items = 0;
for (const d of raw.drops) {
  const key = itemKey(d.r); if (!key) continue;
  items++;
  const top = l => [l].flat().at(-1);
  files[descBucket(key)][key] = {
    by: d.by.filter(([sp]) => names.has(sp)).map(([sp, how, n, pct, o, at]) => [sp, names.get(sp), fs.existsSync(path.join(PIC, `${sp}.webp`)) ? 1 : 0, how, one(n), one(pct), o, at.length, raw.places[at[0]][0]]).sort((a, b) => top(b[5]) - top(a[5]) || ORDER[a[3]] - ORDER[b[3]] || b[7] - a[7] || (a[1] < b[1] ? -1 : 1)),
    at: d.at.map(([p, q, pct, o, sp]) => [raw.places[p][0], raw.places[p][1], raw.places[p][2] ? p : null, q, one(pct), o, sp.map(x => names.get(x)).filter(Boolean).slice(0, 3), sp.length]).sort((a, b) => top(b[4]) - top(a[4]) || b[3] - a[3] || (a[0] < b[0] ? -1 : 1)),
  };
}
fs.rmSync(path.join(DATA, 'drops'), { recursive: true, force: true }); fs.mkdirSync(path.join(DATA, 'drops'), { recursive: true });
files.forEach((o, i) => fs.writeFileSync(path.join(DATA, 'drops', `${String(i).padStart(2, '0')}.json`), JSON.stringify(o)));
console.log(`bestiary: ${rows.length} enemies (${rows.filter(r => r[2][6]).length} met in a quest, ${noDesc} without an English description, ${noPic} without a picture, ${noName} without any name left out); ${items} items have "Dropped by"`);
