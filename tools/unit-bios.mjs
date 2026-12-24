// unit-bios.mjs: every unit's own description from the game's unit screen, with its race (a reader's request, 2026-12-23).
// Most star forms have a text of their own, so it is kept per form: units/<id>.json > forms[].bio (English) and .bioJa, race.
//   English   tools/cache/offline/text/F_TEXT_UNIT_DESCRIPTION.ndjson (the Global game's texts, and Exvius Offline's for late Japan units)
//   Japanese  tools/cache/offline/text/F_UNIT_EXPLAIN_MST.ndjson, column fYhnz5N9
//   the wiki  the introduction of the unit's page, for the few units neither table has (bioFrom: 'wiki')
// Late Japan units stand there under the offline app's own numbers: data/save-map.json pairs those with ours, so this runs after
// ffbe-save.mjs. A form without a text takes the nearest form's. Safe to run again.   node tools/unit-bios.mjs [-v]
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), CACHE = path.join(ROOT, 'tools', 'cache'), TXT = path.join(CACHE, 'offline', 'text');
const V = process.argv.includes('-v'), json = f => JSON.parse(readFileSync(f, 'utf8'));
const nd = f => readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l));
const CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
// the offline app reuses the first four numbers for other characters (Kaito, Godrea, Emperor Foo, Lid); the game itself gave the other
// three another unit's English (Yshe's on Lasswell, Tidus's on Lulu, a Rabite's on Kevin): not our unit's text
const OTHER = new Set(['401008507', '401008607', '401008707', '199000102']), WRONG_EN = new Set(['100027617', '210003017', '312000807']);
// line breaks are the game window's, in the middle of sentences; "SD3 collab NA", "test", "Colabo" are what the makers left in
const en = s => { const t = String(s || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim(); return t.length < 25 || CJK.test(t) ? null : t; };
const ja = s => { const t = String(s || '').replace(/<br\s*\/?>/gi, '').replace(/<[^>]*>/g, '').replace(/\u001a/g, '').trim(); return t.length < 10 || !CJK.test(t) ? null : t; };
const EN = new Map(nd(path.join(TXT, 'F_TEXT_UNIT_DESCRIPTION.ndjson')).map(r => [r.key.slice(r.key.lastIndexOf('_') + 1), en(r.v?.[0])]));
const JA = new Map(nd(path.join(TXT, 'F_UNIT_EXPLAIN_MST.ndjson')).map(r => [r['3HriTp6B'], ja(r.fYhnz5N9)]));

// tribe numbers, named as on the wiki's unit pages (counted over all 948 of them)
const RACE = { 1: 'Beast', 2: 'Avian', 3: 'Aquatic', 4: 'Demon', 5: 'Human', 6: 'Machina', 7: 'Dragon', 8: 'Fairy', 9: 'Insect', 10: 'Stone', 11: 'Plant', 12: 'Reaper' };
const RACE_OF = { 401008717: 'Demon', 401008707: 'Demon' }; // Ibara: her number is Emperor Foo's in the Japan data; her text and the wiki say demon
const tribe = new Map();
for (const s of ['jp', 'gl']) for (const [id, r] of Object.entries(json(path.join(CACHE, 'datamine', s, 'units.json')))) if (r.tribe_id) tribe.set(id, r.tribe_id);
const pin = json(path.join(ROOT, 'tools', 'exvius-offline.json'));
for (const r of nd(path.join(CACHE, 'offline', 'packs', pin.unitTable))) if (!tribe.has(r['3HriTp6B'])) tribe.set(r['3HriTp6B'], +r.a9qg8vnP);

const theirs = new Map(); // "our unit|form" -> the offline app's form id
for (const [id, [uid, label]] of Object.entries(json(path.join(DATA, 'save-map.json')).units || {})) theirs.set(`${uid}|${label}`, id);
const wiki = json(path.join(CACHE, 'wiki', 'unit-pages.json'));
const FF = o => (/^FFBE$/i.test(o || '') ? 'ffbe' : 'other'); // two units can share a name: FFBE's Charlotte and Trials of Mana's
const intro = (name, origin) => {
  const p = wiki[name], t = typeof p === 'string' ? p : p?.text; if (t && FF(/\|origin\s*=[ \t]*([^\n|]*)/.exec(t)?.[1].trim()) !== FF(origin)) return null;
  const i = t ? t.indexOf('__TOC__') : -1; if (i < 0) return null;
  const x = t.slice(0, i).replace(/<\/?tabber>/g, '').trim().split(/\n\n+/).at(-1);
  return /[{}|]/.test(x.replace(/\[\[[^\]]*\]\]/g, '')) ? null : en(x.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, ''));
};
const near = (list, i) => { for (let d = 0; d < list.length; d++) { if (list[i - d]) return list[i - d]; if (list[i + d]) return list[i + d]; } return null; };

const SRC = { label: 'Exvius Offline (the unit\'s description)', url: `https://github.com/${pin.repo}` };
const n = { units: 0, own: 0, wiki: 0, ja: 0 }, none = [], noRace = [];
for (const dir of ['units', 'offline/units']) {
  const D = path.join(DATA, dir); if (!existsSync(D)) continue;
  for (const f of readdirSync(D)) {
    const p = path.join(D, f), raw = readFileSync(p, 'utf8'), u = JSON.parse(raw), id = String(u.id).replace(/^eo-/, ''), forms = u.forms || [];
    const at = (T, x) => { if (T === EN && WRONG_EN.has(String(x.id))) return null; for (const k of [String(x.id), theirs.get(`${u.id}|${x.label}`)]) if (k && !OTHER.has(k) && T.get(k)) return T.get(k); return null; };
    const E = forms.map(x => at(EN, x)), J = forms.map(x => at(JA, x)), w = E.some(Boolean) ? null : intro(u.name, u.origin);
    forms.forEach((x, i) => { for (const [k, v] of [['bio', w || near(E, i)], ['bioJa', near(J, i)]]) { if (v) x[k] = v; else delete x[k]; } });
    if (w) u.bioFrom = 'wiki'; else delete u.bioFrom;
    const race = RACE_OF[id] || RACE[tribe.get(id) ?? tribe.get(String(forms[0]?.id))]; if (race) u.race = race; else { delete u.race; noRace.push(`${u.id} ${u.name}`); }
    u.sources = (u.sources || []).filter(s => s.label !== SRC.label); if (E.some(Boolean) && u.only !== 'eo') u.sources.push(SRC);
    n.units++; if (w) n.wiki++; else if (E.some(Boolean)) n.own++; else none.push(`${u.id} ${u.name}`); if (J.some(Boolean)) n.ja++;
    const out = JSON.stringify(u); if (out !== raw) writeFileSync(p, out);
  }
}
console.log(`unit descriptions: ${n.own} of ${n.units} units from the game, ${n.wiki} from the wiki, ${none.length} without one; ${n.ja} also in Japanese; ${noRace.length} without a race`);
if (V || none.length < 20) console.log(`  none: ${none.join(', ') || '-'}`); if (V) console.log(`  no race: ${noRace.join(', ')}`);
