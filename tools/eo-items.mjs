// eo-items.mjs: a page for every item only Exvius Offline has (owner, 2026-12-11: "some of the items still do not have
// any links directing them to their info pages, like the SPECIAL Summon Ticket (June 2025) and Glasya Labolas Raid Coin").
//
//   node tools/eo-items.mjs        (Docker: node:22-alpine; after tools/ffbe-icons.mjs, before search)
//
// The offline build names these items in its event rewards, raid coins, shop offers, shop currencies, summon pools and
// banner costs, but they are in no datamine, so they had no page. This finds each one by name in the offline app's
// text tables (item, key item, equipment, materia), and writes:
//   data/offline/items/eo-<i|k|e|m><id>.json   name, picture, description, where to get it, what it is used for
//   data/offline/eo-items.json                 the list: key -> [name, kind, icon]
// and gives every record that names it its page: rewards and shop records (k "x") get id = the page key, summon pool
// rows get key = the page key, item-sources shop rows get currencyPage. Running it again gives the same result.
// Descriptions: F_TEXT_ITEM_EXPLAIN_SHORT / _LONG, F_TEXT_IMPORTANT_ITEM_EXPLAIN_SHORT, F_TEXT_MATERIA_EXPLAIN_SHORT
// (fetched into tools/cache/offline/text/ with tools/remote-zip.py, like the other text tables).
import fs from 'node:fs';
import path from 'node:path';
import { iconResolver } from './icon-resolver.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const OFF = path.join(ROOT, 'site', 'games', 'ffbe', 'data', 'offline');
const TXT = path.join(ROOT, 'tools', 'cache', 'offline', 'text');
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const write = (p, o) => fs.writeFileSync(p, JSON.stringify(o));
const nd = f => { try { return fs.readFileSync(path.join(TXT, f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; } };
const idOf = f => { const m = new Map(); for (const r of nd(f)) { const id = r.key.slice(r.key.lastIndexOf('_') + 1), n = r.v?.[0]; if (n && !m.has(n)) m.set(n, id); } return m; };
const textOf = f => { const m = new Map(); for (const r of nd(f)) { const id = r.key.slice(r.key.lastIndexOf('_') + 1); if (r.v?.[0] && !m.has(id)) m.set(id, r.v[0]); } return m; };
const R = iconResolver(ROOT);

// name -> [kind letter, id] in the offline app's own tables
const KINDS = [['i', 'item', idOf('F_TEXT_ITEM_NAME.ndjson')], ['k', 'key item', idOf('F_TEXT_IMPORTANT_ITEM_NAME.ndjson')],
  ['e', 'equipment', idOf('F_TEXT_ITEM_EQUIP_NAME.ndjson')], ['m', 'materia', idOf('F_TEXT_MATERIA_NAME.ndjson')]];
// equipment: its description and type from the offline app's equipment tables (tools/cache/offline/packs, fetched with
// remote-zip.py from content-r49, 2026-12-11); a type picture when the offline app's own icon is in no file we have
const PACKS = path.join(ROOT, 'tools', 'cache', 'offline', 'packs');
const ndp = f => { try { return fs.readFileSync(path.join(PACKS, f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; } };
const equipText = new Map(ndp('F_EQUIP_ITEM_EXPLAIN_MST.ndjson').map(r => [r.J1YX9kmM, r.T7aEx3Mj]).filter(([, v]) => v));
const equipType = new Map(ndp('F_EQUIP_ITEM_MST.ndjson').map(r => [r.J1YX9kmM, +r['8DZGF4Nn']]));
const TYPE_ICON = { 1: 'dagger', 2: 'sword', 6: 'rod', 40: 'hat', 50: 'clothes', 51: 'light-armor', 53: 'robe', 60: 'accessory' }; // the site's equip-*.webp
const equipIcon = id => (TYPE_ICON[equipType.get(id)] ? `assets/img/equip-${TYPE_ICON[equipType.get(id)]}.webp` : null);
const DESC = { i: [textOf('F_TEXT_ITEM_EXPLAIN_SHORT.ndjson'), textOf('F_TEXT_ITEM_EXPLAIN_LONG.ndjson')], k: [textOf('F_TEXT_IMPORTANT_ITEM_EXPLAIN_SHORT.ndjson')],
  m: [textOf('F_TEXT_MATERIA_EXPLAIN_SHORT.ndjson')], e: [equipText] };
const CJK = /[぀-ヿ㐀-鿿]/;
const keyOfName = new Map();
const pageFor = name => {
  if (!name || name === 'Lapis' || name === 'Gil') return null;
  if (keyOfName.has(name)) return keyOfName.get(name);
  let page = null;
  for (const [p, kind, m] of KINDS) if (m.has(name)) { page = { key: `eo-${p}${m.get(name)}`, p, kind, id: m.get(name) }; break; }
  keyOfName.set(name, page);
  return page;
};
// a unit fragment shows its unit (the game's fragment icon is the unit's picture); offline-only materia the usual materia icon
const units = read(path.join(OFF, '..', 'units.json'));
const squash = n => String(n).toLowerCase().replace(/[^a-z0-9]/g, '');
const unitIcon = new Map(); for (const r of Object.values(units.rows)) if (r[7] && !unitIcon.has(squash(r[0]))) unitIcon.set(squash(r[0]), r[7]);
const MATERIA_ICON = 'assets/icons/m504030090.webp';
const items = new Map(); // key -> page record
const rec = (name, icon) => {
  const pg = pageFor(name);
  if (!pg) return null;
  if (!items.has(pg.key)) {
    const desc = (DESC[pg.p] || []).map(t => t.get(pg.id)).filter(d => d && !CJK.test(d));
    // the offline project numbers the items it added 87… / 88…; the rest are the game's own (key items like Rare Summon Ticket)
    items.set(pg.key, { key: pg.key, id: pg.id, kind: pg.kind, name, offlineOnly: /^8[78]\d{7}$/.test(pg.id), icon: null, desc: desc[0] || null, descLong: desc[1] && desc[1] !== desc[0] ? desc[1] : null,
      get: { events: [], shops: [], banners: [], units: [] }, use: { shops: [], banners: [] } });
  }
  const it = items.get(pg.key);
  if (!it.icon) it.icon = icon || (pg.p === 'k' ? R.keyItem(pg.id) : R.item(pg.id)) || R.sibling(name)
    || (/ Fragment$/.test(name) && unitIcon.get(squash(name.replace(/ Fragment$/, '')))) || (pg.p === 'm' ? MATERIA_ICON : pg.p === 'e' ? equipIcon(pg.id) : null) || null;
  return it;
};

/* ---------- events: battle challenges, raid score rewards, the raid coin ---------- */
const evList = read(path.join(OFF, 'events.json')).events || [];
const evByArea = new Map(evList.map(e => [String(e.area), e]));
const evDir = path.join(OFF, 'events');
for (const f of fs.readdirSync(evDir)) {
  const p = path.join(evDir, f), d = read(p), ev = evByArea.get(String(d.area)) || {};
  const where = { area: String(d.area), event: d.name || ev.name, eventKey: ev.key || null, art: ev.art || null };
  let touched = false;
  const give = (r, how, steal) => {
    if (r?.k !== 'x' || !r.name) return;
    const it = rec(r.name, r.icon);
    if (!it) return;
    if (r.id !== it.key) { r.id = it.key; touched = true; }
    it.get.events.push({ ...where, how, n: r.n || 1, ...(steal ? { steal: 1 } : {}) });
  };
  for (const b of d.battles || []) for (const [label, rewards] of b.challenges || []) for (const r of rewards || []) give(r, `${b.name}: ${label}`);
  for (const b of d.battles || []) for (const x of b.bosses || []) { for (const r of x.steal || []) give(r, `${b.name}: steal from ${x.name}`, true); for (const r of x.stealRare || []) give(r, `${b.name}: steal from ${x.name} (rare)`, true); }
  for (const m of d.raid?.milestones || []) for (const r of m.rewards || []) give(r, `Score reward at ${m.points.toLocaleString('en-GB')} points`);
  if (d.raid?.coin) give(d.raid.coin, d.raid.coin.perCoin ? `Raid coin: 1 for every ${d.raid.coin.perCoin} points` : 'Raid coin');
  if (touched) write(p, d);
}

/* ---------- shops: offers, and the currency a shop is paid in ---------- */
const shopDir = path.join(OFF, 'shops');
for (const f of fs.readdirSync(shopDir)) {
  const p = path.join(shopDir, f), s = read(p);
  let touched = false;
  const cur = s.currency;
  const curIt = cur?.k === 'x' ? rec(cur.name, cur.icon) : null;
  if (curIt) { if (cur.id !== curIt.key) { cur.id = curIt.key; touched = true; } curIt.use.shops.push({ slug: s.slug, shop: s.name, offers: (s.products || []).length }); }
  for (const x of s.products || []) {
    if (x.k !== 'x' || !x.name) continue;
    const it = rec(x.name, x.icon);
    if (!it) continue;
    if (x.id !== it.key) { x.id = it.key; touched = true; }
    it.get.shops.push({ slug: s.slug, shop: s.name, price: x.price, n: x.n || 1, limit: x.limit || null,
      currency: cur ? { name: cur.name, icon: cur.k === 'l' ? 'lapis' : cur.icon || null, page: cur.k === 'x' ? cur.id : cur.k === 'i' ? cur.id : null } : null });
  }
  if (touched) write(p, s);
}

/* ---------- summon banners: pool items with no page, and what a pull costs ----------
   A cost the offline build could only write as "400 × ticket 882000254" is named here (our item list, else the offline
   app's item, else key item table) and the label rewritten, in the banner file and in banners-index.json. */
const itemIdx = read(path.join(OFF, '..', 'items.json'));
const ITEMNAME = textOf('F_TEXT_ITEM_NAME.ndjson'), KEYNAME = textOf('F_TEXT_IMPORTANT_ITEM_NAME.ndjson');
const nameOfTicket = id => itemIdx.rows[`i${id}`]?.[0] || ITEMNAME.get(id) || KEYNAME.get(id) || null;
const fixCost = label => { const m = String(label || '').match(/^([\d,]+)\s*×\s*ticket (\d+)$/); const n = m && nameOfTicket(m[2]); return n ? `${m[1]} × ${n}` : label; };
let costsNamed = 0;
const ours = new Set(Object.values(itemIdx.rows).map(r => r[0])); // items with a page of their own already
const banDir = path.join(OFF, 'banners');
for (const f of fs.readdirSync(banDir)) {
  const p = path.join(banDir, f), b = read(p);
  let touched = false;
  for (const r of b.pool || []) {
    if (r.t !== 'i' || (r.key && !String(r.key).startsWith('eo-')) || !r.name) continue;
    const it = rec(r.name, r.icon);
    if (!it) continue;
    if (r.key !== it.key) { r.key = it.key; touched = true; }
    if (!r.icon && it.icon) { r.icon = it.icon; touched = true; }
    it.get.banners.push({ id: b.id, name: b.name, art: b.art || null, chance: r.chance, n: r.count || 1 });
  }
  for (const c of b.costs || []) {
    const fixed = fixCost(c.label);
    if (fixed !== c.label) { c.label = fixed; touched = true; costsNamed++; }
    const m = String(c.label || '').match(/^([\d,]+)\s*×\s*(.+)$/);
    const it = m && !ours.has(m[2]) && rec(m[2]);
    if (it) it.use.banners.push({ id: b.id, name: b.name, art: b.art || null, n: +m[1].replace(/,/g, ''), draws: c.draws || 1 });
  }
  if (touched) write(p, b);
}

const biPath = path.join(OFF, 'banners-index.json'), bi = read(biPath);
const costCol = bi.fields.indexOf('cost');
let biTouched = false;
for (const r of Object.values(bi.rows)) { const f = fixCost(r[costCol]); if (f !== r[costCol]) { r[costCol] = f; biTouched = true; } }
if (biTouched) write(biPath, bi);

/* ---------- item pages' offline shop cards: a currency with a page of its own ---------- */
const srcPath = path.join(OFF, 'item-sources.json');
const src = read(srcPath);
let srcTouched = 0;
for (const v of Object.values(src)) for (const x of v.shops || []) {
  if (x.currency || !x.currencyName) continue;
  const it = rec(x.currencyName, x.currencyIcon);
  if (it && x.currencyPage !== it.key) { x.currencyPage = it.key; srcTouched++; }
}
if (srcTouched) write(srcPath, src);

/* ---------- the original game's battles (wiki, data/battles): key items with no page of their own ----------
   "Rare Summon Ticket", "NV EX Ticket (5★/NV)", "NRG Restore 50"…: a reward row [name, n, '', …] whose name is a key item
   (exactly, or without its bracketed edition) gets that key item's page; its row becomes [name, n, 'i', page key, icon]. */
const keyTable = KINDS[1][2];
const keyByBase = new Map(); for (const n of keyTable.keys()) { const b = n.replace(/\s*\([^()]*\)\s*$/, ''); if (!keyByBase.has(b)) keyByBase.set(b, n); }
const evIdx = read(path.join(OFF, '..', 'events-index.json'));
const batDir = path.join(OFF, '..', 'battles');
let battleRows = 0;
for (const f of fs.readdirSync(batDir)) {
  const p = path.join(batDir, f), d = read(p), evKey = f.replace(/\.json$/, '');
  const where = { area: `ev:${evKey}`, event: evIdx.rows[evKey]?.[0] || evKey, eventKey: evKey, art: null, original: true };
  let touched = false;
  const take = (row, how) => {
    // a row this step linked on an earlier run counts again (skipping it made those pages vanish on a second run, 2026-12-11)
    const linked = Array.isArray(row) && row[2] === 'i' && typeof row[3] === 'string' && row[3].startsWith('eo-');
    if (!Array.isArray(row) || (row[2] !== '' && !linked) || typeof row[0] !== 'string' || ours.has(row[0])) return;
    const name = keyTable.has(row[0]) ? row[0] : keyByBase.get(row[0]);
    if (!name) return;
    const it = rec(name, row[4] || null);
    if (!it) return;
    if (!linked || row[3] !== it.key) { row[2] = 'i'; row[3] = it.key; if (!row[4] && it.icon) row[4] = it.icon; touched = true; battleRows++; }
    it.get.events.push({ ...where, how, n: row[1] || 1 });
  };
  for (const b of d.battles || []) {
    for (const r of b.clear || []) take(r, `${b.name}: clear bonus`);
    for (const [label, rewards] of b.missions || []) for (const r of rewards || []) take(r, `${b.name}: ${label}`);
  }
  if (touched) write(p, d);
}

/* ---------- units only the offline app has: their trust and super trust rewards (Christmas Thief Xon's materia and
   accessory, 2026-12-11). Each gets its page, and the unit file links to it (id, icon). ---------- */
const ouDir = path.join(OFF, 'units');
let trustLinked = 0;
for (const f of fs.existsSync(ouDir) ? fs.readdirSync(ouDir) : []) {
  const p = path.join(ouDir, f), u = read(p);
  let touched = false;
  const link = r => { const it = r.name && rec(r.name, r.icon); if (it && (r.key !== it.key || r.icon !== it.icon)) { Object.assign(r, { key: it.key, icon: it.icon }); touched = true; trustLinked++; } return it; };
  for (const r of u.trust || []) {
    if (r.key && !r.key.startsWith('eo-')) continue; // an item every unit's page links to already
    const it = link(r);
    if (!it) continue;
    it.offlineOnly = true; // a reward of a unit the original game never had
    if (!u.shiftOf) it.get.units.push({ uid: u.id.replace(/^eo-/, ''), unit: u.name, how: /^Super/.test(r.kind) ? 'Super trust reward' : 'Trust reward' });
  }
  for (const x of u.awaken || []) for (const r of x.needs) if (!r.key || r.key.startsWith('eo-')) link(r); // its fragments
  if (touched) write(p, u);
}

/* ---------- write the pages ---------- */
const outDir = path.join(OFF, 'items');
fs.mkdirSync(outDir, { recursive: true });
for (const f of fs.readdirSync(outDir)) if (!items.has(f.replace(/\.json$/, ''))) fs.rmSync(path.join(outDir, f)); // pages of an earlier build that nothing gives any more, or that turned out to be ours (282 on 2026-12-21)
const index = { fields: ['name', 'kind', 'icon'], rows: {} };
for (const it of items.values()) {
  // one line per place: the same event or shop named once, with its counts kept apart
  const uniq = (a, k) => { const seen = new Set(); return a.filter(x => { const s = k(x); if (seen.has(s)) return false; seen.add(s); return true; }); };
  it.get.events = uniq(it.get.events, x => `${x.area}|${x.how}|${x.n}`);
  it.get.shops = uniq(it.get.shops, x => `${x.slug}|${x.price}|${x.n}`);
  it.get.banners = uniq(it.get.banners, x => `${x.id}`);
  it.get.units = uniq(it.get.units, x => `${x.uid}|${x.how}`);
  it.use.shops = uniq(it.use.shops, x => x.slug);
  it.use.banners = uniq(it.use.banners, x => `${x.id}`);
  write(path.join(outDir, `${it.key}.json`), it);
  index.rows[it.key] = [it.name, it.kind, it.icon];
}
write(path.join(OFF, 'eo-items.json'), index);

/* ---------- unit fragments the offline app numbers itself ----------
   The offline app sells and gives many fragments under ids of its own ("Rhus -Ultimate Summon- Fragment" is
   eo-i882000313; the game's own is i250037600), so the game's fragment page showed none of its shops (owner,
   2026-12-17). Each such fragment is joined to the game's fragment of the same unit (its name is the unit's name +
   " Fragment"; the unit's awakening names the game's fragment) and its shops, quest rewards and other ways are added to
   the game fragment's offline sources. Its own page stays. Rows already there are not added twice. */
const DATA = path.join(OFF, '..');
const uIdx = read(path.join(DATA, 'units.json')), byUnitName = new Map();
for (const [id, r] of Object.entries(uIdx.rows)) (byUnitName.get(r[0]) || byUnitName.set(r[0], []).get(r[0])).push(id);
const fragOfUnit = uid => { try { const u = read(path.join(DATA, 'units', `${uid}.json`)); for (const a of u.awaken || []) for (const n of a.needs || []) if (n.key && /^i25\d+$/.test(n.key) && /Fragment|の欠片/.test(n.name || '')) return n.key; } catch {} return null; };
const src2 = read(srcPath);
let fragJoined = 0, fragRows = 0;
const addRows = (list, rows) => { const seen = new Set(list.map(x => JSON.stringify(x))); for (const r of rows) { const k = JSON.stringify(r); if (!seen.has(k)) { list.push(r); seen.add(k); fragRows++; } } };
for (const f of fs.readdirSync(path.join(OFF, 'items'))) {
  const d = read(path.join(OFF, 'items', f));
  const m = /^(.+) Fragment$/.exec(d.name || '');
  // a name can be the unit, its Brave Shift form and a story copy: fine when they all lead to one fragment
  const keys = m ? [...new Set((byUnitName.get(m[1]) || []).map(fragOfUnit).filter(Boolean))] : [];
  const site = keys.length === 1 ? keys[0] : null;
  if (!site || `eo-${site}` === d.key) continue;
  const to = (src2[site] ??= {});
  const shops = (d.get?.shops || []).map(x => ({ shop: x.shop, currency: null, currencyName: x.currency?.name || null, price: x.price, limit: x.limit, count: x.n, resetMonths: null, currencyIcon: x.currency?.icon || null, currencyPage: x.currency?.page || null }));
  const more = [...(src2[d.key]?.more || []), ...(d.get?.events || []).map(e => ['Quest reward', e.event, e.how, e.n])];
  if (shops.length) addRows(to.shops ??= [], shops);
  if (more.length) addRows(to.more ??= [], more);
  if (shops.length || more.length) { to.alias = d.key; fragJoined++; }
}
// what the offline app's battles give, on our own items' pages: one row per event, the newest first (2026-12-21: 1,428 items had
// no offline source at all although an event page listed them). First-clear rewards are there already (ffbe-offline.mjs)
{
  const per = new Map(), KEEP = 24;
  const put = (id, type, area, line, n) => { const k = `${id}|${type}|${area}`; const e = per.get(k) || { id, type, area, lines: [], n: 0 }; e.lines.push(line); e.n += n || 1; per.set(k, e); };
  for (const f of fs.readdirSync(evDir)) {
    const d = read(path.join(evDir, f)), area = String(d.area);
    for (const b of d.battles || []) {
      for (const [label, rs] of b.challenges || []) if (label !== 'First clear') for (const r of rs) if (r.k === 'i' && itemIdx.rows[r.id]) put(r.id, 'Quest reward', area, `${b.name}: ${label}`, r.n);
      for (const x of b.bosses || []) for (const [l, rare] of [[x.steal, ''], [x.stealRare, ' (rare)']]) for (const r of l || []) if (r.k === 'i' && itemIdx.rows[r.id]) put(r.id, 'Steal', area, `${b.name}: from ${x.name}${rare}`, 1);
    }
  }
  const byItem = Map.groupBy(per.values(), e => e.id); let n = 0;
  for (const [id, l] of byItem) {
    l.sort((a, b) => String(evByArea.get(b.area)?.release || '').localeCompare(String(evByArea.get(a.area)?.release || '')) || a.area.localeCompare(b.area));
    // (a steal has no total: it is a chance)
    const rows = l.slice(0, KEEP).map(e => [e.type, evByArea.get(e.area)?.name || e.area, e.lines[0] + (e.lines.length > 1 ? ` and ${e.lines.length - 1} more` : ''), e.type === 'Steal' ? 1 : e.n]);
    addRows((src2[id] ??= {}).more ??= [], rows); n += rows.length;
  }
  console.log('battle rewards and steals on item pages:', byItem.size, 'items,', n, 'rows');
}
write(srcPath, src2);
console.log('offline-numbered unit fragments joined to the game fragment:', fragJoined, '· rows added', fragRows);
const kinds = {}; for (const it of items.values()) kinds[it.kind] = (kinds[it.kind] || 0) + 1;
console.log('offline-only item pages', items.size, kinds, '· without a picture', [...items.values()].filter(x => !x.icon).length,
  '· without a description', [...items.values()].filter(x => !x.desc).length, '· item-sources shop rows linked', srcTouched, '· banner costs named', costsNamed, '· original-game battle rewards linked', battleRows, '· trust rewards of offline-only units linked', trustLinked);
