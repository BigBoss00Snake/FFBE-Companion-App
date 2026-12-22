// eo-ids.mjs: items, equipment, materia and vision cards the offline app carries under its own numbers (882…, 880…, 881…, 883…) although
// the site has them (2026-12-21; a player's save showed them as unknown). F_*_MST column QLfe23bu is the original game's
// compendium number: equal to the datamines' on 4,279 of 4,283 shared equipment records and 1,679 of 1,681 materia.
// Equipment and cards must also agree in type and in every stat, so a reused number never matches; what the offline app added
// itself (…99…: Christmas Thief Xon's, Deus's and Miang's rewards) is left out. Items: 4,734 of 4,752 the same number, and 463 of
// its 469 own numbers are ours; until then 260 of them had a second, "offline-only" page with half of their sources.
//   offlineIds(ROOT) -> { e: { "880000023": "302013900" }, m: {…}, v: {…}, i: {…} }      the offline app's number -> ours
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const nd = f => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l)) : []);
const json = f => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
const K = ['HP', 'MP', 'ATK', 'DEF', 'MAG', 'SPR'], n = x => +x || 0;
const EQ = ['fh31sk7B', 'PC97pWQj', '9NBV1XCS', 'Pn5w9dfh', '84FJM3PD', 'T8xMDAZ4'], VC = ['em5hx4FX', 'L0MX7edB', 'o7Ynu1XP', '6tyb58Kc', 'Y9H6TWnv', 'sa8Ewx3H'];
// its own, some under a number the game had used: 1069904.. Christmas presents and 3100994.. Christmas Thief Xon's fragment carry
// Phantom Thief Xon's fragment's
const OWN = /^(?:(?:1[15]00990|8731990|88299|1069904)\d+|3100994\d\d)$/, low = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
let memo;
export function offlineIds(ROOT) {
  if (memo) return memo;
  const OFF = path.join(ROOT, 'tools', 'cache', 'offline'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), items = json(path.join(DATA, 'items.json'))?.rows || {}, cards = json(path.join(DATA, 'visioncards.json'))?.rows || {};
  const dm = f => ['jp', 'gl'].map(s => json(path.join(ROOT, 'tools', 'cache', 'datamine', s, `${f}.json`)) || {});
  const out = { e: {}, m: {}, v: {}, i: {} };
  const icons = new Map(nd(path.join(OFF, 'text', 'F_ICON_MST.ndjson')).map(r => [r['0HUPxDf1'], r.qtkvrS60]));
  for (const [kind, file, id, src, has, same] of [
    ['i', 'text/F_ITEM_MST.ndjson', 'tL6G9egd', 'items', k => items[`i${k}`], () => true],
    ['e', 'packs/F_EQUIP_ITEM_MST.ndjson', 'J1YX9kmM', 'equipment', k => items[`e${k}`], (r, x) => n(r['8DZGF4Nn']) === x.type_id && EQ.every((c, i) => n(r[c]) === n(x.stats?.[K[i]]))],
    ['m', 'packs/F_MATERIA_MST.ndjson', 'H5jBL0Vf', 'materia', k => items[`m${k}`], () => true],
    ['v', 'text/F_VISION_CARD_MST.ndjson', '5giCMUd2', 'vision_cards', k => cards[k], (r, x) => VC.every((c, i) => n(String(r[c]).split(',')[1]) === n(x.stats?.[K[i]]?.[1]))]]) {
    const by = new Map(); // compendium number -> [our id, record], Japan's first: these are Japan's late records
    for (const d of dm(src)) for (const [k, x] of Object.entries(d)) if (x.compendium_id && has(k)) { const c = String(x.compendium_id); if (!by.has(c)) by.set(c, []); by.get(c).push([k, x]); }
    // Global used some of Japan's ids for other things (405002900: Japan's Festival Robe+, Global's Stylish Black Dress), and the
    // site shows Global's: then the offline app's item is not ours
    const [, gl] = dm(src), other = (r, k, x) => gl[k] && gl[k] !== x && String(gl[k].compendium_id) !== String(r.QLfe23bu) && low(gl[k].name) !== low(String(r.G4L0YIB2).replace(/\s*(?:\(JP\)|JP)$/, ''));
    for (const r of nd(path.join(OFF, file))) { if (has(r[id]) || OWN.test(r[id])) continue; const c = (by.get(String(r.QLfe23bu)) || []).filter(([k, x]) => same(r, x) && !(other(r, k, x) && (process.env.EO_IDS_LOG && console.log('not ours:', r[id], r.G4L0YIB2, '| here', k, gl[k].name), true)));
      // Global and Japan can give one number to two things: the same name or picture decides, else Japan's
      const hit = c.find(([, x]) => low(x.name) && low(x.name) === low(r.G4L0YIB2)) || c.find(([, x]) => x.icon && x.icon === icons.get(r['0HUPxDf1'])) || c[0]; if (hit) out[kind][r[id]] = hit[0]; }
  }
  return (memo = out);
}
