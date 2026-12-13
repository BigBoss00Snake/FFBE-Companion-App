// ffbe-kit.mjs: kit tags for every unit, so the Units list can find "blue mages", fire attackers, dual wielders...
//
// Reads the built unit files (site/games/ffbe/data/units/<id>.json: skills, limit bursts, enhancements, chain
// families, equipment types) and the datamines' magic affinity (tools/cache/datamine/{gl,jp}/units.json: each
// entry's [white, black, green, blue] magic levels) plus skills_magic.json (which school each spell belongs to).
//
// Writes:
//   data/units.json            'elements' (game.json ids of the elements it deals damage with) and 'kit' (numbers into the
//                              top-level 'kitTags' list: "group|value", e.g. "magic|Blue Magic" (the game's own wording: a magic type with a level), "trait|Dual Wield")
//   data/units/<id>.json       'kit': { magic: { White: 8, Blue: 5 }, elements, imbue, imperil, killers: [[race, %]],
//                              traits } for the unit page (a unit's kit includes its Brave Shift form's)
//   both                       'origin': the game it comes from, named by tools/games.json (the datamines leave out many: FFXVI,
//                              Fullmetal Alchemist, SaGa ...), and the game's own unit categories ("The Rebellion", "Royal Arms",
//                              "Clash of Wills": what leader skills and vision cards ask for): 'cats' in the unit file,
//                              "cat|..." among the tags; 'gameWords' in the index: other names of a game, for the search
//   data/units.json 'shiftOf'  { Brave Shift form id: its unit's id }: lists leave those forms out, and their
//                              address opens the unit's page with the Normal / Brave Shift switch on Brave Shift
// Run after the units build and the team build's tags step (both rewrite units.json):
//   items -> units -> offline -> extras -> team -> jptext -> kit -> save -> search
// usage: node tools/ffbe-kit.mjs      (node:22-alpine, from the project folder)
import fs from 'node:fs';
import path from 'node:path';

const DATA = path.join('site', 'games', 'ffbe', 'data');
const DM = path.join('tools', 'cache', 'datamine');
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const readOpt = f => (fs.existsSync(f) ? read(f) : {});

const ELEMENTS = ['Fire', 'Ice', 'Lightning', 'Water', 'Wind', 'Earth', 'Light', 'Dark'];
const SCHOOLS = ['White', 'Black', 'Green', 'Blue'];
const elementsIn = s => (/\ball elements\b/i.test(s) ? [...ELEMENTS] : ELEMENTS.filter(e => new RegExp(`\\b${e}\\b`, 'i').test(s)));

/* ---------- magic: affinity per entry, and spells the unit learns ---------- */
const dmUnits = { ...readOpt(path.join(DM, 'jp', 'units.json')), ...readOpt(path.join(DM, 'gl', 'units.json')) };
const spellSchool = new Map();
for (const f of [path.join(DM, 'jp', 'skills_magic.json'), path.join(DM, 'gl', 'skills_magic.json')]) {
  for (const [id, s] of Object.entries(readOpt(f))) if (SCHOOLS.includes(s.magic_type)) { spellSchool.set(id, s.magic_type); if (s.name) spellSchool.set('n:' + s.name, s.magic_type); }
}
// unit pages show Japan-only spells by their English names (tools/ffbe-jptext.mjs): know those names too
for (const [jp, en] of Object.entries(readOpt(path.join('tools', 'cache', 'offline', 'jp-en-names.json')))) { const t = spellSchool.get('n:' + jp); if (t && !spellSchool.has('n:' + en)) spellSchool.set('n:' + en, t); }
// every datamine entry id -> its unit, so forms (NV, Brave Shift) find their record too
const entryOwner = new Map();
for (const [uid, u] of Object.entries(dmUnits)) for (const eid of Object.keys(u.entries || {})) entryOwner.set(eid, uid);

// the game a unit comes from, and its categories (the union of both servers' records and of all its stars)
const GAMES = read(path.join('tools', 'games.json')), bySrv = ['jp', 'gl'].map(s => readOpt(path.join(DM, s, 'units.json')));
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12, XIII: 13, XIV: 14, XV: 15, XVI: 16 };
const recsOf = id => bySrv.map(d => d[id] || d[entryOwner.get(id)]).filter(Boolean);
const gameOf = id => { for (const r of recsOf(id)) { const g = GAMES[r.game_id]; if (g) return Array.isArray(g) ? g[0] : g; if (r.game) return r.game; } return null; };
// the later categories are only numbers in the datamines; each number's units are exactly (96 to 100%) those the wiki
// gives this name (checked 2026-12-12)
const CAT = { 30011014: 'Full Metal Alchemist', 30011016: 'SaGa Series', 30011017: 'Star Ocean', 40000029: 'Road to Glory', 40000030: 'Series Boss', 40000033: 'Swordmasters', 40000034: 'Transcendent', 40000035: 'FFBE S5', 40000036: 'The First Companions' };
// where the game data gives none, the wiki's unit page ("categories = Fire, Attacker, FFVII")
const wikiCats = new Map();
{
  const W = path.join('tools', 'cache', 'wiki');
  for (const s of Object.values({ ...(readOpt(path.join(W, 'units.json')).jp || {}), ...readOpt(path.join(W, 'unit-pages.json')) })) {
    const box = (s.match(/\{\{Unit Infobox[\s\S]*?\n\}\}/) || [''])[0], f = k => ((box.match(new RegExp(`^\\|\\s*${k}\\s*=[ \\t]*(.*)$`, 'm')) || [])[1] || '').trim();
    const c = f('categories').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').split(/,|<br\s*\/?>/).map(x => x.trim()).filter(Boolean);
    if (f('id') && c.length) wikiCats.set(f('id'), c);
  }
}
const catsOf = id => {
  const c = [...new Set(recsOf(id).flatMap(r => Object.values(r.entries || {}).flatMap(e => e.categories || [])).map(x => CAT[x] || String(x).trim()).filter(x => /[a-z]/i.test(x)))];
  return c.length ? c : wikiCats.get(id) || wikiCats.get(entryOwner.get(id)) || [];
};
const gameWords = {};
for (const g of Object.values(GAMES)) if (g !== GAMES._about) {
  const name = Array.isArray(g) ? g[0] : g, ff = name.match(/^FF([IVX]+)(?![a-z])/);
  const w = [Array.isArray(g) ? g[1] : '', ff ? `FF${ROMAN[ff[1]]}${name.slice(2 + ff[1].length)} Final Fantasy ${ff[1]}` : ''].filter(Boolean).join(' ');
  if (w) gameWords[name] = w;
}

function magicOf(id, u) {
  const lv = {};
  const rec = dmUnits[id] || dmUnits[entryOwner.get(id)];
  for (const e of Object.values(rec?.entries || {})) (e.magic_affinity || []).forEach((n, i) => { if (n > 0) lv[SCHOOLS[i]] = Math.max(lv[SCHOOLS[i]] || 0, n); });
  // spells it learns count too (a unit can learn a blue spell without a blue affinity level)
  const learnt = new Set();
  for (const s of rec?.skills || []) { const t = spellSchool.get(String(s.id)); if (t) learnt.add(t); }
  for (const s of u.skills || []) if (s.type === 'Magic') { const t = spellSchool.get('n:' + s.name); if (t) learnt.add(t); }
  for (const t of learnt) lv[t] ??= 0;
  return lv;
}

/* ---------- everything the unit's kit says, read line by line ---------- */
const TRAITS = [
  ['Dual Wield', /Enable unit to equip two\b/i],
  ['Triplecast', /Triple-cast|\b3-cast\b|cast 3 \w+ (?:magic )?spells|three times in one turn/i],
  ['Dualcast', /Dual-cast|\b2-cast\b|cast 2 \w+ (?:magic )?spells|twice in one turn/i],
  ['Evoker', /summon any esper|Esper summon damage|all summoning damage|\(Evoker\)|evoke damage/i],
  ['Provoke', /Increase chance of being targeted/i],
  ['Evasion', /Dodge \d+ (?:physical|magic)|Evade (?:physical|magic)/i],
  ['Counter', /chance to counter|chance of countering/i],
  ['Auto-Revive', /Auto-revive/i],
  ['Guts', /set HP to \d+%? upon fatal damage/i],
  // "Revive target from KO (100% HP)", "Revive all allies from KO (30% HP)"
  ['Raise', /^Revive [\w ]+ from KO/i],
  // a real cleanse, in battle: "Cure all status effects for all allies", or most ailments at once (not "after battle")
  ['Cleanse', /^Cure (?:all status effects|Poison, Blind, Sleep, Silence)(?!.*after battle)/i],
  ['Hybrid Attacker', /^(?:\[[^\]]*\]\s*)?Hybrid \w* ?damage/i],
];
const RACE = /damage against ([A-Za-z ,]+?) by (\d+)%/i;

function kitOf(id, u) {
  const lines = [];
  for (const s of u.skills || []) for (const e of s.effects || []) lines.push(String(e));
  for (const lb of [u.lb, ...Object.values(u.lbs || {})]) for (const e of lb?.max || []) lines.push(String(e));
  for (const en of u.enhancements || []) for (const st of en.steps || []) if (st.effects) lines.push(String(st.effects));
  const dmg = new Set(), imbue = new Set(), imperil = new Set(), killers = new Map(), traits = new Set();
  for (const raw of lines) {
    const l = raw.replace(/^\[[^\]]*\]\s*/, '');
    // damage: "Physical fire damage (...)", "Magic ice and wind damage (...)"
    const d = l.match(/^(?:Physical|Magic|Hybrid)\s+([a-z ,]+?)\s+damage\b/i);
    if (d) for (const e of elementsIn(d[1])) dmg.add(e);
    // imbue: "Add Fire element (100%) to physical attacks ..."
    if (/^Add .* element/i.test(l)) for (const e of elementsIn(l.split(/element/i)[0])) imbue.add(e);
    // imperil: "Reduce resistance to Light by 130% ..."
    const r = l.match(/^Reduce resistance to (.+?) by \d/i);
    if (r) for (const e of elementsIn(r[1])) imperil.add(e);
    // killers: "Increase physical and magic damage against Humans and Beasts by 200%"
    for (const part of l.split(/(?<=%)\s*(?:,|and)\s*/)) {
      const k = part.match(RACE);
      if (k) for (const race of k[1].split(/\s*(?:,|\band\b)\s*/).map(x => x.trim()).filter(x => /^[A-Z]/.test(x))) killers.set(race, Math.max(killers.get(race) || 0, +k[2]));
    }
    for (const [tag, re] of TRAITS) if (re.test(l)) traits.add(tag);
  }
  if (traits.has('Triplecast')) traits.delete('Dualcast');
  if (u.shift || u.shiftOf) traits.add('Brave Shift');
  return {
    magic: magicOf(id, u),
    elements: ELEMENTS.filter(e => dmg.has(e)),
    imbue: ELEMENTS.filter(e => imbue.has(e)),
    imperil: ELEMENTS.filter(e => imperil.has(e)),
    killers: [...killers].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    traits: [...traits].sort(),
  };
}

/* ---------- write ---------- */
const idx = read(path.join(DATA, 'units.json'));
if (!idx.fields.includes('kit')) idx.fields.push('kit');
const at = k => idx.fields.indexOf(k);
const names = [], code = new Map();
const tagNo = t => { if (!code.has(t)) { code.set(t, names.length); names.push(t); } return code.get(t); };
const tally = new Map();
let n = 0, listed = 0;
// pass 1: every unit's own kit
const units = new Map();
for (const id of Object.keys(idx.rows)) {
  const f = path.join(DATA, 'units', id + '.json');
  if (fs.existsSync(f)) { const u = read(f); units.set(id, { f, u, own: kitOf(id, u) }); }
}
// Brave Shift forms are listed under their unit only (the site hides them from lists and opens their unit's page),
// so a unit's tags cover its Brave Shift side too (following the chain: Duran and Angela have base -> shift -> shift).
const mergeKit = (a, b) => ({
  magic: Object.fromEntries(SCHOOLS.filter(s => s in a.magic || s in b.magic).map(s => [s, Math.max(a.magic[s] || 0, b.magic[s] || 0)])),
  elements: ELEMENTS.filter(e => a.elements.includes(e) || b.elements.includes(e)),
  imbue: ELEMENTS.filter(e => a.imbue.includes(e) || b.imbue.includes(e)),
  imperil: ELEMENTS.filter(e => a.imperil.includes(e) || b.imperil.includes(e)),
  killers: [...[...a.killers, ...b.killers].reduce((m, [r, p]) => m.set(r, Math.max(m.get(r) || 0, p)), new Map())].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])),
  traits: [...new Set([...a.traits, ...b.traits])].sort(),
});
idx.shiftOf = {};
for (const [id, x] of units) if (x.u.shiftOf && units.has(x.u.shiftOf)) idx.shiftOf[id] = x.u.shiftOf;
for (const [id, x] of units) {
  let k = x.own, chain = [...(x.u.chain || [])], equip = [...(x.u.equip || [])], cats = catsOf(id);
  if (!idx.shiftOf[id]) {
    for (let s = x.u.shift, hops = 0; s && units.has(s) && hops < 3; s = units.get(s).u.shift, hops++) {
      const p = units.get(s);
      k = mergeKit(k, p.own);
      chain = [...new Set([...chain, ...(p.u.chain || [])])];
      equip = [...new Set([...equip, ...(p.u.equip || [])])];
      cats = [...new Set([...cats, ...catsOf(p.u.id)])];
    }
  }
  x.kit = k; x.chain = chain; x.equip = equip; x.cats = cats;
}
// pass 2: write
for (const [id, x] of units) {
  const { f, u, kit: k } = x;
  u.kit = k;
  u.origin = gameOf(id) || u.origin || null;
  u.cats = x.cats;
  fs.writeFileSync(f, JSON.stringify(u));
  const tags = [
    ...Object.keys(k.magic).map(s => `magic|${s} Magic`),
    ...k.traits.map(t => `trait|${t}`),
    ...k.imbue.map(e => `imbue|${e}`),
    ...k.imperil.map(e => `imperil|${e}`),
    ...k.killers.map(([r]) => `killer|${r}`),
    ...x.chain.map(c => `chain|${c}`),
    ...x.equip.map(e => `equip|${e}`),
    ...x.cats.map(c => `cat|${c}`),
  ];
  // counts are of the units the site lists (Brave Shift forms are not)
  if (!idx.shiftOf[id]) { listed++; for (const t of [...tags, ...k.elements.map(e => 'element|' + e)]) tally.set(t, (tally.get(t) || 0) + 1); }
  const row = idx.rows[id];
  row[at('elements')] = k.elements.map(e => e.toLowerCase()); // the index keeps game.json element ids (fire, ice…)
  row[at('kit')] = tags.map(tagNo);
  row[at('origin')] = u.origin || '';
  n++;
}
// the story's own copies of units (guests in battles: twelve Pyro Glacial Lasswells) have ids of their own and can't be had:
// they keep their pages, the lists show the real unit only
{
  const copy = /^(?:70000\d{4}|800\d{6})$/, real = new Set(Object.entries(idx.rows).filter(([id]) => !copy.test(id)).map(([, r]) => r[0]));
  idx.copies = Object.keys(idx.rows).filter(id => copy.test(id) && real.has(idx.rows[id][0]));
}
idx.kitTags = names;
idx.gameWords = Object.fromEntries(Object.entries(gameWords).filter(([g]) => Object.values(idx.rows).some(r => r[at('origin')] === g)));
// the units only Exvius Offline has (tools/eo-detail.mjs) get the same tags on their page; they are not in this index
const EO = path.join(DATA, 'offline', 'units');
const eoU = new Map((fs.existsSync(EO) ? fs.readdirSync(EO) : []).map(f => { const u = read(path.join(EO, f)); return [u.id, { f, u, own: { ...kitOf(u.id, u), magic: { ...magicOf(u.id, u), ...u.magicLevels } } }]; }));
for (const { f, u, own } of eoU.values()) {
  u.kit = u.shift && eoU.has(u.shift) ? mergeKit(own, eoU.get(u.shift).own) : own;
  fs.writeFileSync(path.join(EO, f), JSON.stringify(u));
}
fs.writeFileSync(path.join(DATA, 'units.json'), JSON.stringify(idx));
const show = g => [...tally].filter(([t]) => t.startsWith(g + '|')).sort((a, b) => b[1] - a[1]).map(([t, c]) => `${t.split('|')[1]} ${c}`).join(', ');
console.log(`kit: ${n} units (${listed} listed, ${Object.keys(idx.shiftOf).length} Brave Shift forms under their unit), ${names.length} distinct tags`);
{ const no = Object.entries(idx.rows).filter(([id, r]) => !idx.shiftOf[id] && !r[at('origin')]); console.log(`  games: ${new Set(Object.values(idx.rows).map(r => r[at('origin')]).filter(Boolean)).size}, listed units without one: ${no.length}${no.length ? ` (${no.slice(0, 8).map(([, r]) => r[0]).join(', ')}…)` : ''} · categories: ${new Set([...tally.keys()].filter(t => t.startsWith('cat|'))).size}`); }
for (const g of ['element', 'magic', 'trait', 'imbue', 'imperil', 'killer']) console.log(`  ${g}: ${show(g)}`);
console.log(`  chain families: ${new Set([...tally.keys()].filter(t => t.startsWith('chain|'))).size}, equipment types: ${new Set([...tally.keys()].filter(t => t.startsWith('equip|'))).size}`);
