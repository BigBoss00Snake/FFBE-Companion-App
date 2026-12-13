// ffbe-icons.mjs: fills pictures the builds left empty (owner, 2026-12-10: "make sure everything has icons"), from the
// game's own icons through tools/icon-resolver.mjs (Exvius Offline's item / key item / icon tables + the content-server
// dumps). It only ever fills an empty picture; nothing that has one is touched.
//
//   node tools/ffbe-icons.mjs [dry]  (Docker: node:22-alpine; run after every other build step, before search;
//                                     dry = report what it would fill, write nothing)
//
// 1. The item list (data/items.json) and each item's own file: items with no icon get the game's icon, found by the
//    item's id, its Japanese name, its name family ("…」のメモリーフラグメント") or tools/icon-fallbacks.json. Each one is
//    also written to tools/cache/icons.json, the map the items build reads, so a rebuild keeps it.
// 2. Every other data file: a record that has an "icon" field set to null and a name (rewards, shop offers, sources)
//    gets its item's icon from the item list when it names an item key, else the offline item or key item of that
//    name, else a sibling of the same name, else the icon of the Japanese name in its brackets.
import fs from 'node:fs';
import path from 'node:path';
import { iconResolver } from './icon-resolver.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data');
const R = iconResolver(ROOT);
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const DRY = process.argv[2] === 'dry'; // node tools/ffbe-icons.mjs dry: report only, write nothing
const write = (p, o) => { if (!DRY) fs.writeFileSync(p, JSON.stringify(o)); };
const CJK = /[぀-ヿ㐀-鿿]/;
const jpOf = name => { const m = String(name || '').match(/\(([^()]*[぀-ヿ㐀-鿿][^()]*)\)\s*(\+\d+)?$/); return m ? m[1] : CJK.test(name || '') ? name : null; };
// units by name, for "<unit> Fragment" (the game's fragment icon shows the unit, so the unit's own icon stands in)
const units = read(path.join(DATA, 'units.json'));
const unitIconByName = new Map();
const squash = n => String(n).toLowerCase().replace(/[^a-z0-9]/g, ''); // "Lightning - Defiers of Fate" = "Lightning -Defiers of Fate-"
for (const r of Object.values(units.rows)) if (r[7] && !unitIconByName.has(squash(r[0]))) unitIconByName.set(squash(r[0]), r[7]);
const game = read(path.join(ROOT, 'site', 'games', 'ffbe', 'game.json'));
const CURRENCY = { Lapis: game.currency?.premium?.icon, Gil: game.currency?.soft?.icon };
const byName = name => CURRENCY[name] || R.name(name) || R.sibling(name) || (jpOf(name) && (R.jpName(jpOf(name)) || R.family(jpOf(name))))
  || (/ Fragment$/.test(name) && unitIconByName.get(squash(name.replace(/ Fragment$/, '')))) || null;

/* ---------- 1. the item list ---------- */
const idxPath = path.join(DATA, 'items.json');
const idx = read(idxPath);
const iconMapPath = path.join(ROOT, 'tools', 'cache', 'icons.json');
const iconMap = fs.existsSync(iconMapPath) ? read(iconMapPath) : {};
let items = 0; const still = [];
for (const [key, row] of Object.entries(idx.rows)) {
  if (row[4]) continue;
  const icon = R.item(key) || byName(row[0]);
  if (!icon) { still.push(row[0]); continue; }
  row[4] = icon; items++;
  iconMap[key] = icon.replace(/^assets\/icons\//, '');
  const f = path.join(DATA, 'items', `${key}.json`);
  if (fs.existsSync(f)) { const it = read(f); if (!it.icon) { it.icon = icon; write(f, it); } }
}
if (items) { write(idxPath, idx); write(iconMapPath, iconMap); }
console.log('item list: icons filled', items, '· still none', still.length, still.length ? `(${still.join(', ')})` : '');

/* ---------- 2. every other data file ---------- */
const itemIcon = k => (k && idx.rows[k]?.[4]) || null;
const keyOf = o => [o.key, o.item, o.shop, o.id].find(v => typeof v === 'string' && idx.rows[v]) || null;
let filled = 0, files = 0, renamed = 0; const left = new Map();
const fix = o => {
  let n = 0;
  if (Array.isArray(o)) { for (const x of o) n += fix(x); return n; }
  if (!o || typeof o !== 'object') return 0;
  if ('icon' in o && o.icon === null && typeof o.name === 'string' && o.name) {
    // units, vision cards and the like have pictures of their own kind: leave those to their builds
    if (!['u', 'eu', 'v', 'l', 'g'].includes(o.k) && !['UNIT', 'VISION_CARD'].includes(o.type)) {
      // "Item 70": a key item the offline build could not name; the key item table names it and has its icon
      const kid = (o.name.match(/^Item (\d+)$/) || [])[1];
      if (kid && R.keyName(kid)) { o.name = R.keyName(kid); renamed++; }
      const icon = itemIcon(keyOf(o)) || (kid && R.keyItem(kid)) || byName(o.name);
      if (icon) { o.icon = icon; n++; } else left.set(o.name, (left.get(o.name) || 0) + 1);
    }
  }
  for (const v of Object.values(o)) if (v && typeof v === 'object') n += fix(v);
  return n;
};
const walk = dir => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!e.name.endsWith('.json') || p === idxPath || e.name === 'search.json') continue;
    const o = read(p), n = fix(o);
    if (n) { write(p, o); filled += n; files++; }
  }
};
walk(DATA);

/* ---------- 3. offline shops an item is sold in, with no currency recorded ----------
   item-sources.json lists the offline shops by name only for some ("Fragments", "NV Materials", the Special
   Exchanges); each shop's own file (data/offline/shops/<slug>.json) knows what it is paid in. Copy that across, so the
   item page's shop card shows the currency and its picture instead of "currency not recorded". */
const srcPath = path.join(DATA, 'offline', 'item-sources.json');
const slugOf = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const shopCur = new Map();
let joined = 0;
if (fs.existsSync(srcPath)) {
  const src = read(srcPath);
  for (const v of Object.values(src)) for (const x of v.shops || []) {
    if (x.currency || x.currencyName || !x.shop) continue;
    const slug = slugOf(x.shop);
    if (!shopCur.has(slug)) { const f = path.join(DATA, 'offline', 'shops', `${slug}.json`); shopCur.set(slug, fs.existsSync(f) ? read(f).currency || null : null); }
    const c = shopCur.get(slug);
    if (!c?.name) continue;
    if (c.k === 'i' && c.id && idx.rows[c.id]) x.currency = c.id; // a real item: its page and "How to earn" too
    x.currencyName = c.name;
    x.currencyIcon = c.k === 'l' ? CURRENCY.Lapis : c.k === 'g' ? CURRENCY.Gil : c.icon || itemIcon(c.id) || byName(c.name) || null;
    joined++;
  }
  if (joined) write(srcPath, src);
}
console.log('offline shop currencies joined', joined);
console.log('records filled', filled, 'in', files, 'files · "Item N" names fixed', renamed, '· copied icons', R.stats().copied);
const top = [...left.entries()].sort((a, b) => b[1] - a[1]);
console.log('records still without a picture', top.reduce((a, [, c]) => a + c, 0), 'over', top.length, 'names');
for (const [n, c] of top.slice(0, 40)) console.log(String(c).padStart(6), n);
