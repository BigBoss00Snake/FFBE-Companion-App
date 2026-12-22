// eo-lb-choice.mjs: official units whose Limit Burst the Exvius Offline app lets the player switch to another element
// (its "change Limit Burst", source/server/content/change_limit_burst.json). The choices are the same Limit Burst in other
// elements (Ultimate Power Rain's Celestial Explosion: fire, lightning, water or light), so each form gets the list of elements,
// its own first: units/<id>.json > forms[].lbEls. The offline app's own units show every choice in full (eo-units.mjs, lbAlt).
// Reads data/save-map.json for the offline app's form ids, so it runs after ffbe-save.mjs. Safe to run again.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), OFF = path.join(ROOT, 'tools', 'cache', 'offline');
const json = f => JSON.parse(readFileSync(f, 'utf8'));
const pin = json(path.join(ROOT, 'tools', 'exvius-offline.json'));
const choices = json(path.join(OFF, pin.commit.slice(0, 12), 'source__server__content__change_limit_burst.json')).forms || {};
const EL = ['Fire', 'Ice', 'Lightning', 'Water', 'Wind', 'Earth', 'Light', 'Dark']; // the game's order (Jn6BbR2P: one flag each)
const lbs = new Map(readFileSync(path.join(OFF, 'text', 'F_LIMITBURST_MST.ndjson'), 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l)).map(r => [r.PR2HIc71, r]));
const elOf = id => { const f = String(lbs.get(String(id))?.Jn6BbR2P || '').split(',').map(Number); const i = f.findIndex(Boolean); return i >= 0 && f.filter(Boolean).length === 1 ? EL[i] : null; };
const map = json(path.join(DATA, 'save-map.json')).units || {};
const want = new Map(); // "uid|form label" -> elements
for (const [fid, ids] of Object.entries(choices)) {
  const [uid, label] = map[fid] || (existsSync(path.join(DATA, 'units', `${fid}.json`)) ? [fid, null] : []);
  if (!uid || uid.startsWith('eo-')) continue;
  const els = ids.map(elOf);
  if (els.length > 1 && els.every(Boolean) && new Set(els).size === els.length) want.set(`${uid}|${label}`, els);
}
let units = 0, forms = 0;
for (const f of readdirSync(path.join(DATA, 'units'))) {
  const p = path.join(DATA, 'units', f), raw = readFileSync(p, 'utf8');
  if (!raw.includes('"lbEls"') && ![...want.keys()].some(k => k.startsWith(`${f.slice(0, -5)}|`))) continue;
  const u = JSON.parse(raw), id = f.slice(0, -5);
  for (const x of u.forms || []) { const els = want.get(`${id}|${x.label}`) || want.get(`${id}|null`); if (els) { x.lbEls = els; forms++; } else delete x.lbEls; }
  const out = JSON.stringify(u); if (out !== raw) writeFileSync(p, out);
  if ((u.forms || []).some(x => x.lbEls)) units++;
}
console.log(`Limit Bursts with an element to choose in Exvius Offline: ${units} units, ${forms} forms (of ${Object.keys(choices).length} choices upstream)`);
