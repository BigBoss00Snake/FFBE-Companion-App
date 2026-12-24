// ffbe-lang.mjs: the game's own names and descriptions in other languages (owner, 2026-12-18). Nothing here is translated by us:
//   Japanese   the Japan game's tables (datamine jp, Exvius Offline's F_*_MST)
//   Indonesian, Spanish   the Global game's official texts, the 7th and the 6th entry of every "strings" list in the Global datamine
// Writes, per language, data/lang/<ja|id|es>/names.json { "English as the site shows it": "name" } with only names the site has, and
// data/lang/<l>/desc/<nn>.json { item key: description } (64 files by a hash of the key).
// Run after the texts are final.   node tools/ffbe-lang.mjs [-v]
import { readGroups } from './groups.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { descBucket } from '../site/app/i18n-key.js';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), DM = path.join(ROOT, 'tools', 'cache', 'datamine'), TXT = path.join(ROOT, 'tools', 'cache', 'offline', 'text'), V = process.argv.includes('-v');
const json = p => JSON.parse(fs.readFileSync(p, 'utf8')), nd = f => (fs.existsSync(path.join(TXT, f)) ? fs.readFileSync(path.join(TXT, f), 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l)) : []);
const CJK = /[\u3040-\u30ff\u3400-\u9fff]/, dm = (s, f) => (fs.existsSync(path.join(DM, s, `${f}.json`)) ? json(path.join(DM, s, `${f}.json`)) : {});
const enText = (f, re) => new Map(nd(f).map(r => [re.exec(r.key)?.[1], r.v?.[0]]).filter(x => x[0] && x[1]));
const clean = s => String(s || '').replace(/\u001a/g, '').replace(/<br\s*\/?>/gi, '\n').replace(/[ \u3000]*\n[ \u3000]*/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/* every English name -> its names in the language, by how often that pairing is found (a name can have two) */
const pairs = { ja: new Map(), id: new Map(), es: new Map() };
// a boss's EX difficulty is "デウスEX" in Japanese and plain "Deus" in English: without the EX it is the boss's name (2026-12-21)
const noEx = (en, ja) => (/EX$/.test(ja || '') && !/EX/i.test(en || '') ? ja.replace(/\s*EX$/, '') : ja);
const add = (l, en, x, w = 1) => { if (l === 'ja') x = noEx(en, x); en = clean(en); x = clean(x); if (!en || !x || en === x || CJK.test(en) || (l === 'ja' && !/[\u3040-\u30ff\u3400-\u9fff]|^[\x20-\x7e\uff01-\uff5e\u2013-\u2fff★【】]+$/.test(x))) return; const m = pairs[l].get(en) || new Map(); m.set(x, (m.get(x) || 0) + w); pairs[l].set(en, m); };
// Indonesian and Spanish: the official strings. A late record can hold another record's text: the English again is no translation
const AT = { id: 6, es: 5 };
for (const f of ['units', 'items', 'equipment', 'materia', 'dungeons', 'worlds', 'expeditions', 'enhancements', 'summons']) for (const r of Object.values(dm('gl', f))) { const a = r?.strings?.names || r?.strings?.name || (Array.isArray(r?.names) ? r.names : null); if (a?.[0]) for (const [l, i] of Object.entries(AT)) if (a[i]) add(l, a[0], a[i]); }
// Japanese: the same record in both games
for (const f of ['equipment', 'items', 'materia', 'skills_ability', 'skills_passive', 'skills_magic', 'limitbursts', 'units', 'vision_cards']) { const g = dm('gl', f), j = dm('jp', f); for (const [k, r] of Object.entries(g)) if (j[k]?.name) add('ja', r.strings?.names?.[0] || r.strings?.name?.[0] || r.name, j[k].name); }
for (const f of ['dungeons', 'summons', 'worlds']) { const g = dm('gl', f), j = dm('jp', f); for (const [k, r] of Object.entries(g)) add('ja', r.names?.[0], j[k]?.names?.[0] || j[k]?.name); }
{ const g = dm('gl', 'missions'), j = dm('jp', 'missions'); for (const [k, r] of Object.entries(g)) { if (j[k]) add('ja', r.name, j[k].name); (r.challenges || []).forEach((c, i) => { const x = j[k]?.challenges?.[i]; if (x && r.challenges.length === j[k].challenges.length) add('ja', c.string, x.string); }); } }
// Exvius Offline's tables: English by id, Japanese by the same id
const NAME = 'G4L0YIB2';
for (const [en, re, jp, id] of [['F_TEXT_ABILITY_NAME', /NAME_(\d+)$/, 'F_ABILITY_MST', 'Ga5V42LZ'], ['F_TEXT_MAGIC_NAME', /NAME_(\d+)$/, 'F_MAGIC_MST', 'QV1HE7Wq'], ['F_TEXT_LIMIT_BURST_NAME', /NAME_(\d+)$/, 'F_LIMITBURST_MST', 'PR2HIc71'], ['F_TEXT_ITEM_NAME', /NAME_(\d+)$/, 'F_ITEM_MST', 'tL6G9egd'],
  ['F_TEXT_IMPORTANT_ITEM_NAME', /NAME_(\d+)$/, 'F_IMPORTANT_ITEM_MST', '2dfixko3'], ['F_TEXT_VISION_CARD_NAME', /NAME_(\d+)$/, 'F_VISION_CARD_MST', '5giCMUd2'], ['F_TEXT_AREA_NAME', /NAME_(\d+)$/, 'F_AREA_MST', 'uv60hgDW'], ['F_TEXT_DUNGEON_NAME', /NAME_(\d+)$/, 'F_DUNGEON_MST', 'U9iHsau3'],
  ['F_TEXT_MISSION', /NAME_(\d+)$/, 'F_MISSION_MST', 'qo3PECw6'], ['F_TEXT_CHALLENGE_NAME', /NAME_(\d+)$/, 'F_CHALLENGE_MST', 'V36ygRYs'], ['F_TEXT_UNIT_SUB_CATEGORY_NAME', /NAME_(\d+)$/, 'F_UNIT_SUB_CATEGORY_MST', 'SVT5aU9n'], ['F_TEXT_GAME_TITLE_NAME', /NAME_(\d+)$/, 'F_GAME_TITLE_MST', 'taQ69cIx']]) {
  const E = enText(`${en}.ndjson`, re); for (const r of nd(`${jp}.ndjson`)) if (CJK.test(r[NAME] || '')) add('ja', E.get(String(r[id])), r[NAME]);
}
// our own English for names the game only has in Japanese: back to the original
const jpEn = [path.join(ROOT, 'tools', 'cache', 'offline', 'jp-en-names.json'), path.join(ROOT, 'tools', 'jp-en-unofficial.json')].filter(p => fs.existsSync(p)).map(json);
for (const o of jpEn) { const go = x => { for (const [k, v] of Object.entries(x || {})) if (typeof v === 'string' && CJK.test(k)) add('ja', v, k, 0.5); else if (v && typeof v === 'object') go(v); }; go(o); }

/* the names the site shows, with the records' own Japanese first (it is exact: by id, not by name) */
const shown = new Set(), exact = new Map(), unitNames = new Set();
const own = (en, ja) => { en = clean(en); if (en && ja && CJK.test(ja)) { const m = exact.get(en) || new Map(); m.set(clean(ja), (m.get(clean(ja)) || 0) + 1); exact.set(en, m); } };
const jU = dm('jp', 'units'), jE = dm('jp', 'equipment'), jI = dm('jp', 'items'), jM = dm('jp', 'materia');
for (const f of fs.readdirSync(path.join(DATA, 'units'))) { const u = json(path.join(DATA, 'units', f)); shown.add(u.name); unitNames.add(u.name); own(u.name, u.nameJp || jU[u.id]?.name); for (const s of u.skills || []) shown.add(s.name); for (const x of [u.lb, u.leader, ...(u.latent || [])]) if (x?.name) shown.add(x.name); for (const e of u.enhancements || []) shown.add(e.skill); if (u.origin) shown.add(u.origin); for (const c of u.cats || []) shown.add(c); }
for (const f of fs.readdirSync(path.join(DATA, 'items'))) { const d = json(path.join(DATA, 'items', f)), k = d.id; shown.add(d.name); own(d.name, d.jpName || d.nameJp || { e: jE, m: jM, i: jI }[d.key[0]]?.[k]?.name); for (const g of d.grants || []) shown.add(g.name); for (const m of d.get?.missions || []) { shown.add(m.quest); for (const w of String(m.where || '').split(' › ')) shown.add(w); shown.add(String(m.how || '').replace(/^Mission: /, '')); } }
// enemies (tools/eo-battles.mjs): the Japanese name is in the battle table, the English one in battle_names.json, by the same id
{ const pin = json(path.join(ROOT, 'tools', 'exvius-offline.json')).commit.slice(0, 12), at = x => path.join(ROOT, 'tools', 'cache', 'offline', pin, `source__server__${x}`), P = at('content__battle__F_MONSTER_PARTS_MST.tsv'), N = at('battle_names.json');
  if (fs.existsSync(P) && fs.existsSync(N)) { const en = json(N).monster || {}, bare = x => String(x || '').replace(/\s*Lv\.?\s*\d+$/i, '').trim(), seen = new Set();
    for (const line of fs.readFileSync(P, 'utf8').split('\n').slice(1)) { const [id, , jp] = line.split('\t'), e = bare(en[id]), k = `${e}|${jp}`; if (e && jp && !seen.has(k)) { seen.add(k); add('ja', e, bare(jp), 0.4); } } } }
// the Bestiary: the game's own name for every enemy, and its description in Japanese (2026-12-24)
const MON = path.join(ROOT, 'tools', 'cache', 'offline', 'monster', 'F_MONSTER_DICTIONARY_EXPLAIN_MST.ndjson'), foes = fs.existsSync(path.join(DATA, 'bestiary.json')) ? Object.entries(json(path.join(DATA, 'bestiary.json')).rows) : [];
for (const [, r] of foes) if (r[1]) add('ja', r[0], r[1], 3);
const collect = (o, keys) => { if (Array.isArray(o)) o.forEach(x => collect(x, keys)); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (typeof v === 'string' && keys.has(k)) shown.add(v); else if (v && typeof v === 'object') collect(v, keys); };
const K = new Set(['name', 'title', 'quest', 'label', 'shop', 'shopName', 'currencyName', 'bundle', 'skill', 'where', 'origin', 'game']);
for (const d of ['visioncards', 'espers', 'offline/events', 'offline/shops', 'offline/items', 'battles', 'team-events', 'events']) { const p = path.join(DATA, d); if (fs.existsSync(p)) for (const f of fs.readdirSync(p)) if (f.endsWith('.json')) { const o = json(path.join(p, f)); collect(o, K); for (const m of o.monsters || []) shown.add(m[0]); if (d === 'espers') for (const x of [o.location, ...(o.guide?.up || []).flatMap(u => [u[1], u[2]]), ...(o.ranks || []).map(r => r.evocation?.name)]) if (typeof x === 'string') shown.add(x); if (o.nameJp || o.jpName) own(o.name || o.title, o.jpName || o.nameJp); for (const b of o.battles || []) for (const c of b.challenges || []) if (Array.isArray(c) && typeof c[0] === 'string') shown.add(c[0]); } }
for (const f of ['events-index', 'summons-index', 'shops', 'offline/events', 'offline/banners-index', 'offline/eo-items', 'expeditions', 'visioncards', 'espers', 'items', 'units', 'campaign']) { const p = path.join(DATA, `${f}.json`); if (!fs.existsSync(p)) continue; const o = json(p); collect(o, K); if (o.fields) for (const k of ['name', 'title', 'nameJp', 'origin']) { const i = o.fields.indexOf(k); if (i >= 0) for (const r of Object.values(o.rows)) if (typeof r[i] === 'string') shown.add(r[i]); } }
for (const s of json(path.join(DATA, 'skills.json')).rows) shown.add(s[0]);
for (const o of Object.values(readGroups(DATA, 'fights'))) { collect(o, K); for (const m of o.monsters) shown.add(m[0]); }
const pagesOf = readGroups(DATA, 'bestiary');
for (const [id] of foes) { const o = pagesOf[id]; for (const x of [o.name, ...o.also, ...o.at.flatMap(a => [a[0], a[1], ...a[8].slice(0, 4)])]) if (x) shown.add(x); }
{ const p = path.join(DATA, 'weapon-enh.json'); if (fs.existsSync(p)) for (const e of json(p).list) shown.add(e.name); }

// a world's regions and their areas ("Realm of the Dragon King") lie inside the world's record. Only for names nothing above gave.
// Japanese only from the story world (1): the two games number their event areas differently (2026-12-22)
{ const jw = dm('jp', 'worlds'), late = [], walk = (g, j, story) => { for (const [k, r] of Object.entries(g || {})) { const en = Array.isArray(r?.names) ? r.names[0] : null; if (en && /\p{L}/u.test(en)) { for (const [l, i] of Object.entries(AT)) if (/\p{L}/u.test(r.names[i] || '')) late.push([l, en, r.names[i]]); const x = story && (j?.[k]?.names?.[0] || j?.[k]?.name); if (typeof x === 'string') late.push(['ja', en, x]); } if (r?.subregions) walk(r.subregions, j?.[k]?.subregions, story); } };
  for (const [k, w] of Object.entries(dm('gl', 'worlds'))) walk(w.regions, jw[k]?.regions, k === '1');
  // an esper's evocations ("Hellfire") lie inside the esper's record, one for each rank
  const evo = x => { if (Array.isArray(x) && x.length >= 7 && typeof x[0] === 'string') { if (x[0].length < 40) for (const [l, i] of Object.entries(AT)) if (/\p{L}/u.test(x[i] || '')) late.push([l, x[0], x[i]]); } else if (x && typeof x === 'object') Object.values(x).forEach(evo); };
  for (const r of Object.values(dm('gl', 'summons'))) evo(r.skill);
  const had = { ja: new Set(pairs.ja.keys()), id: new Set(pairs.id.keys()), es: new Set(pairs.es.keys()) }; for (const [l, en, x] of late) if (!had[l].has(clean(en))) add(l, en, x); }
const best = m => [...m].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0];
// names the game writes by a rule, from official parts only: the difficulty endings (counted in the tables: 初級 108, 中級 197,
// 上級 243, 超級 159, 覚醒級 159, 魔人級 95), "… Fragment", "…'s Prism"
const DIFF = { BGN: '初級', INT: '中級', ADV: '上級', PRO: '超級', ELT: '覚醒級', LGD: '魔人級' };

function made(l, en) {
  const say = x => { const m = (l === 'ja' && exact.get(x)) || pairs[l].get(x); return m ? best(m) : l !== 'ja' && unitNames.has(x) ? x : null; }; let m, x;
  if (l === 'ja' && (m = /^(.+?) - (BGN|INT|ADV|PRO|ELT|LGD)$/.exec(en)) && (x = say(m[1]))) return `${x}・${DIFF[m[2]]}`;
  if ((m = /^(.+) Fragment$/.exec(en)) && (x = say(m[1]))) return { ja: `${x}の欠片`, id: `Fragmen ${x}`, es: `Fragmento de ${x}` }[l];
  if ((m = /^(.+?)'s? Prism$/.exec(en)) && (x = say(m[1]))) return { ja: `${x}の輝源`, id: `Prisma ${x}`, es: `Prisma de ${x}` }[l];
  if ((m = /^(.+?) x(\d+)$/.exec(en)) && (x = say(m[1]))) return `${x} ×${m[2]}`;
  if ((m = /^(.+?) (Lvl\. \d+|\d+)$/.exec(en)) && (x = say(m[1]))) return `${x} ${m[2].replace('Lvl. ', 'Lv')}`;
  return null;
}
const report = {};
for (const l of ['ja', 'id', 'es']) {
  const out = {}; let left = [];
  for (const en0 of shown) {
    const en = clean(en0); if (!en || !/\p{L}/u.test(en)) continue;
    const x = (l === 'ja' && exact.get(en)) || pairs[l].get(en);
    if (x) { out[en0] = best(x); continue; }
    // "English (日本語)": our own translation beside the original
    const both = /^(.*?) \(([^()]*[\u3040-\u30ff\u3400-\u9fff].*)\)$/.exec(en); if (both) { if (l === 'ja') out[en0] = both[2]; continue; }
    // a name with a plain tail: "Thundaga +2", "Rain's Prism", "Rhus Fragment"
    const tail = /^(.*?)( ?\+\d+| \([^)]*\))$/.exec(en), t = tail && ((l === 'ja' && exact.get(tail[1])) || pairs[l].get(tail[1])); if (t) { const b = best(t); out[en0] = b + (l === 'es' && b.endsWith('+') && tail[2][0] === '+' ? ' ' : '') + tail[2].replace(/^ (?=\+)/, l === 'ja' ? '' : ' '); continue; }
    const x2 = made(l, en); if (x2) { out[en0] = x2; continue; }
    if (!CJK.test(en)) left.push(en);
  }
  const dir = path.join(DATA, 'lang', l); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'names.json'), JSON.stringify(Object.fromEntries(Object.entries(out).sort((a, b) => (a[0] < b[0] ? -1 : 1)))));
  report[l] = { n: Object.keys(out).length, left }; fs.writeFileSync(path.join(ROOT, 'tools', 'cache', `lang-left-${l}.json`), JSON.stringify(left));
}
/* descriptions of items, by key */
const jaLong = new Map(), IE = new Map(nd('F_ITEM_EXPLAIN_MST.ndjson').map(r => [r.tL6G9egd, clean(r.VC9F3eJn || r.T7aEx3Mj)])), EE = path.join(ROOT, 'tools', 'cache', 'offline', 'packs', 'F_EQUIP_ITEM_EXPLAIN_MST.ndjson');
const eqEx = fs.existsSync(EE) ? fs.readFileSync(EE, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
const eqId = eqEx[0] && Object.keys(eqEx[0]).find(k => /^\d{9,}$/.test(eqEx[0][k]));
for (const r of eqEx) jaLong.set(`e${r[eqId]}`, clean(r.VC9F3eJn || r.T7aEx3Mj));
for (const [k, v] of IE) jaLong.set(`i${k}`, v);
const desc = { ja: {}, id: {}, es: {} };
for (const [p, f] of [['i', 'items'], ['e', 'equipment'], ['m', 'materia']]) for (const [k, r] of Object.entries(dm('gl', f))) for (const [l, i] of Object.entries(AT)) { const x = r.strings?.desc_long?.[i] || r.strings?.desc_short?.[i]; if (x) desc[l][p + k] = clean(x); }
const keys = new Set([...fs.readdirSync(path.join(DATA, 'items')), ...fs.readdirSync(path.join(DATA, 'offline', 'items')).map(f => f.replace(/^eo-/, ''))].map(f => f.slice(0, -5)));
for (const [id] of foes) keys.add(`b${id}`);
if (fs.existsSync(MON)) for (const l of fs.readFileSync(MON, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); jaLong.set(`b${r.V9j8wJcC}`, clean(r.VC9F3eJn || r.T7aEx3Mj)); }
for (const k of keys) if (jaLong.get(k)) desc.ja[k] = jaLong.get(k);
for (const l of ['ja', 'id', 'es']) { const dir = path.join(DATA, 'lang', l, 'desc'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); const b = Array.from({ length: 64 }, () => ({})); for (const [k, v] of Object.entries(desc[l])) if (keys.has(k)) b[descBucket(k)][k] = v; b.forEach((o, i) => fs.writeFileSync(path.join(dir, `${String(i).padStart(2, '0')}.json`), JSON.stringify(o))); report[l].desc = b.reduce((n, o) => n + Object.keys(o).length, 0); }
for (const l of ['ja', 'id', 'es']) { const s = fs.statSync(path.join(DATA, 'lang', l, 'names.json')).size; console.log(`lang ${l}: ${report[l].n} official names (${(s / 1048576).toFixed(1)} MB), ${report[l].left.length} shown names without one; ${report[l].desc} item descriptions`); if (V) console.log('  ', report[l].left.filter((_, i) => i % Math.ceil(report[l].left.length / 60) === 0).join(' | ')); }
