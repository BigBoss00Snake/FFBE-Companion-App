// unit-ex.mjs: what a unit's EX awakenings give, and the exchange shops only the wiki lists (owner, 2026-12-31).
//   tools/ex-rewards.json   units/<id>.json > awaken[EXn] > gives (vision cards) and rewards (items); the items' get.ex names the unit back
//   tools/wiki-shops.json   the currency's use.exchangesFor, the items' get.exchange, the units' shops, shops.json
// Vision cards are held against the game data's own list (visioncards/<id>.json > get, kind "awaken"); a name nobody has stops the build.
// Runs after unit-ways.mjs. Safe to run again: it never adds a line twice.   node tools/unit-ex.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data');
const json = f => JSON.parse(readFileSync(f, 'utf8')), files = new Map();
const open = f => { if (!files.has(f)) { const raw = readFileSync(path.join(DATA, f), 'utf8'); files.set(f, { raw, d: JSON.parse(raw) }); } return files.get(f).d; };
const units = open('units.json'), items = open('items.json'), cards = open('visioncards.json'), shops = open('shops.json'), copies = new Set(units.copies);
const NAME = 0, ICON = 4, SERVER = 5, FLAGS = 7;
const byName = (rows, srv) => { const m = new Map(); for (const [k, r] of Object.entries(rows)) if (!m.has(r[0]) || (r[srv] === 'GL' && rows[m.get(r[0])][srv] !== 'GL')) m.set(r[0], k); return m; };
const itemOf = byName(items.rows, SERVER), cardOf = byName(cards.rows, 1), unitOf = new Map();
for (const [id, r] of Object.entries(units.rows)) if (!copies.has(id) && !units.shiftOf?.[id] && (!unitOf.has(r[0]) || r[11] === 'GL')) unitOf.set(r[0], id);
const wrong = [], flag = (key, f) => { const r = items.rows[key]; if (!r[FLAGS].includes(f)) r[FLAGS] += f; };

/* EX awakenings */
let nCards = 0, nItems = 0, same = 0; const differ = [], noStep = new Set();
for (const [id, x] of Object.entries(json(path.join(ROOT, 'tools', 'ex-rewards.json')).units)) {
  if (units.rows[id]?.[NAME] !== x.name) { wrong.push(`${id}: the site calls this unit ${units.rows[id]?.[NAME]}, not ${x.name}`); continue; }
  const u = open(`units/${id}.json`);
  for (const step of ['EX1', 'EX2', 'EX3']) for (const e of x[step] || []) {
    const [name, n] = Array.isArray(e) ? e : [e, 1], rows = u.awaken.filter(a => a.to === step), recipe = /^Recipe: /.test(name), what = name.replace(/^Recipe: /, '');
    if (!rows.length) { noStep.add(x.name); continue; } // the game data has no EX steps for this unit (Riesz)
    if (!recipe && cardOf.has(name)) {
      const c = cardOf.get(name), theirs = open(`visioncards/${c}.json`).get.filter(g => g.kind === 'awaken' && g.uid === id);
      if (theirs.some(g => `EX${g.step}` === step)) same++; else differ.push(`${x.name} ${step}: ${name}`);
      for (const a of rows) { a.gives ??= []; if (!a.gives.includes(c)) a.gives.push(c); }
      nCards++; continue;
    }
    const key = itemOf.get(name) || itemOf.get(what); if (!key) { wrong.push(`${x.name} ${step}: nothing is called "${name}"`); continue; }
    for (const a of rows) { a.rewards ??= []; if (!a.rewards.some(r => r.name === name)) a.rewards.push({ key, name, icon: items.rows[key][ICON], n }); }
    const g = open(`items/${key}.json`).get; g.ex ??= [];
    if (!g.ex.some(r => r.uid === id && r.step === step && r.name === name)) g.ex.push({ uid: id, unit: x.name, step, n, name });
    flag(key, 'e'); nItems++;
  }
}

/* shops */
const SRC = c => ({ label: `FFBE Wiki: ${c}`, url: `https://exvius.fandom.com/wiki/${encodeURIComponent(c.replace(/ /g, '_'))}` });
let offers = 0, plain = new Set();
for (const [cur, list] of Object.entries(json(path.join(ROOT, 'tools', 'wiki-shops.json')).shops)) {
  const ck = itemOf.get(cur); if (!ck) { wrong.push(`no currency "${cur}"`); continue; }
  const d = open(`items/${ck}.json`), icon = items.rows[ck][ICON];
  for (const [name, kind, price, limit] of list) {
    const uid = kind === 'Unit' ? unitOf.get(name) : null, key = kind === 'Unit' ? null : itemOf.get(name) || null, unit = kind === 'Unit' || /Moogle/.test(name), card = !uid && !key && cardOf.get(name);
    if (kind === 'Unit' && !uid) { wrong.push(`${cur}: no unit "${name}"`); continue; }
    if (!uid && !key && !card) plain.add(name);
    const type = card ? 'VISIONCARD' : unit ? 'UNIT' : key?.[0] === 'm' ? 'MATERIA' : key?.[0] === 'e' ? 'EQUIP' : 'ITEM';
    if (!d.use.exchangesFor.some(o => o.name === name && o.price === price)) d.use.exchangesFor.push({ type, key, name, price, amount: 1, server: 'GL', ...(uid || card ? { id: uid || card } : {}), ...(limit ? { limit } : {}) });
    if (key) { const g = open(`items/${key}.json`).get; if (!g.exchange.some(o => o.shop === ck && o.price === price)) g.exchange.push({ shop: ck, shopName: cur, price, amount: 1, server: 'GL' }); flag(key, 'x'); }
    if (uid) { const s = open(`units/${uid}.json`).shops; if (!s.some(o => o.shop === ck && o.price === price)) s.push({ shop: ck, shopName: cur, icon, price, server: 'GL' }); }
    if (card) { const g = open(`visioncards/${card}.json`).get; if (!g.some(o => o.shop === ck && o.price === price)) g.push({ kind: 'shop', shop: ck, shopName: cur, icon, price, amount: 1, server: 'GL' }); }
    offers++;
  }
  if (!d.sources.some(s => s.label === SRC(cur).label)) d.sources.push(SRC(cur));
  flag(ck, 'c');
  shops.rows[ck] = [cur, icon, 'GL', d.use.exchangesFor.length, [...new Set(d.use.exchangesFor.map(o => o.type))].join(','), null, null, null, items.rows[ck][2]];
}
if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); }
let n = 0; for (const [f, { raw, d }] of files) { const out = JSON.stringify(d); if (out !== raw) { writeFileSync(path.join(DATA, f), out); n++; } }
console.log(`EX awakenings: ${nCards} vision cards (${same} also in the game data, ${differ.length} on the wiki only), ${nItems} items; wiki shops: ${offers} offers (${plain.size} without a page: ${[...plain].join(', ')}); ${n} files changed`);
if (noStep.size) console.log(`  no EX steps in the game data: ${[...noStep].join(', ')}`);
if (differ.length) console.log(`  not in the game data: ${differ.slice(0, 20).join('; ')}`);
