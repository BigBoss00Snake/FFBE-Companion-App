// ffbe-offline.mjs: the "Exvius Offline" view of the data (fan project by Elvlin,
// https://github.com/Elvlin/exvius-offline). Reads the summon list, pools, shops, bundles and
// event archive that the offline app's local server actually serves, pinned to one commit.
//
//   node tools/ffbe-offline.mjs fetch   download the pinned files into tools/cache/offline/<commit>/
//   node tools/ffbe-offline.mjs build   write site/games/ffbe/data/offline/*
//
// Exvius Offline data and files are used from the FFBE Offline repo, with the permission of its author (Elvlin),
// to help keep this companion's information up to date. Every page that uses them credits the project.
import { offlineIds } from './eo-ids.mjs';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { buildDetails } from './eo-detail.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data');
const ASSETS = path.join(ROOT, 'site', 'games', 'ffbe', 'assets', 'offline');
// the pinned release: tools/exvius-offline.json (one file for every tool; tools/eo-update.mjs moves it to a new release)
const PIN = JSON.parse(await fs.readFile(path.join(ROOT, 'tools', 'exvius-offline.json'), 'utf8'));
const REPO = PIN.repo;
const COMMIT = process.env.EO_COMMIT || PIN.commit;
const CACHE = path.join(ROOT, 'tools', 'cache', 'offline', COMMIT.slice(0, 12));
const RAW = `https://raw.githubusercontent.com/${REPO}/${COMMIT}`;
const UA = 'ffbe-companion-data-build/1.0 (fan reference site; low request rate)';
const CJK = /[぀-ヿ㐀-鿿＀-￯]/;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const exists = p => fs.access(p).then(() => true, () => false);
const readJson = async p => JSON.parse(await fs.readFile(p, 'utf8'));
const writeJson = (p, o) => fs.writeFile(p, JSON.stringify(o));
const fmtN = n => Number(n || 0).toLocaleString('en-US');
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function get(url, { json = false, tries = 4 } = {}) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return json ? await r.json() : Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await sleep(1500 * i);
    }
  }
}
const FILES = [
  'data/latest.json', `release/notes-${PIN.version}.md`,
  'source/server/summon/index.json',
  'source/server/content/unit_name_repair.json', 'source/server/content/permanent_shops.json',
  'source/server/global_bundles.json', 'source/server/colosseum_encounters.json', 'source/server/colosseum_names.json', 'source/server/event_archive.json',
  // reward sources (added 2026-12-07)
  'source/server/content/field_harvests.json', 'source/server/content/field_treasures.json', 'source/server/content/clash_level_rewards.json',
  'source/server/login_calendar.json', 'source/server/content/trust_exchange.json', 'source/server/content/fortuna_rewards.json',
  'source/server/catchup_bonus.json', 'source/server/content/free_event_units.json',
  // the Vortex's tabs and folders, for each event's "how to get there" (2026-12-17)
  'source/server/event_banner_tree.json',
];
const local = f => path.join(CACHE, f.replace(/\//g, '__'));

/* ============================== fetch ============================== */
async function cmdFetch() {
  await fs.mkdir(CACHE, { recursive: true });
  for (const f of FILES) {
    if (await exists(local(f))) continue;
    // the release notes are kept for reference only (no step reads them); a release without the file (v0.2.11) must not
    // stop the update (2026-12-17)
    const buf = await get(`${RAW}/${f}`).catch(e => { if (f.startsWith('release/notes-')) { log('not in the release:', f); return null; } throw e; });
    if (!buf) continue;
    await fs.writeFile(local(f), buf);
    log('saved', f);
  }
  const index = await readJson(local('source/server/summon/index.json'));
  let n = 0;
  for (const b of index.banners) {
    const f = `source/server/summon/full/${b.id}.json`;
    if (await exists(local(f))) continue;
    const buf = await get(`${RAW}/${f}`);
    JSON.parse(buf.toString('utf8'));
    await fs.writeFile(local(f), buf);
    if (++n % 100 === 0) log('pools', n);
    await sleep(60);
  }
  log('pool files fetched', n);
  // the banner art that is in the repository (most art lives in the 21 GB data packs)
  const tree = await get(`https://api.github.com/repos/${REPO}/git/trees/${COMMIT}?recursive=1`, { json: true });
  const artFiles = new Map(tree.tree.filter(x => x.type === 'blob' && x.path.startsWith('source/server/assets/banner_art/')).map(x => [x.path.split('/').pop(), x.path]));
  await fs.mkdir(ASSETS, { recursive: true });
  const want = new Set(index.banners.map(b => b.art?.banner).filter(a => a && artFiles.has(a)));
  let a = 0;
  for (const name of want) {
    const out = path.join(ASSETS, name), webp = out.replace(/\.(png|jpe?g)$/i, '.webp');
    if (await exists(out) || await exists(webp)) continue;
    await fs.writeFile(out, await get(`${RAW}/${encodeURI(artFiles.get(name))}`));
    // the site ships WebP (a fifth of the PNG size; 2026-12-11): convert when cwebp is installed, else the build uses the PNG
    try { execFileSync('cwebp', ['-quiet', '-q', '82', '-metadata', 'none', out, '-o', webp]); await fs.unlink(out); } catch { /* no cwebp here: keep the PNG */ }
    a++;
    await sleep(60);
  }
  log('banner art', a, 'new of', want.size);
}

/* ============================== build ============================== */
async function cmdBuild() {
  const dm = f => readJson(path.join(ROOT, 'tools', 'cache', 'datamine', 'gl', `${f}.json`));
  const units = await dm('units');
  const latest = await readJson(local('data/latest.json'));
  const index = await readJson(local('source/server/summon/index.json'));
  const repair = await readJson(local('source/server/content/unit_name_repair.json'));
  const shops = await readJson(local('source/server/content/permanent_shops.json'));
  const bundles = await readJson(local('source/server/global_bundles.json'));
  const archive = await readJson(local('source/server/event_archive.json'));
  const itemIdx = await readJson(path.join(DATA, 'items.json'));
  const unitIdx = await readJson(path.join(DATA, 'units.json'));
  const evIdx = await readJson(path.join(DATA, 'events-index.json')).catch(() => ({ rows: {} }));

  // unit names and roots, as the offline server derives them from the original Global tables
  const unitOfEntry = {}, entryRarity = {};
  for (const [uid, u] of Object.entries(units)) { unitOfEntry[uid] = uid; for (const [eid, e] of Object.entries(u.entries || {})) { unitOfEntry[eid] = uid; entryRarity[eid] = e.rarity; } }
  // Japan-only units (late banners): used only to show a banner's featured unit icons, so pools are unchanged
  const jpUnitOfEntry = {};
  const jpUnits = await readJson(path.join(ROOT, 'tools', 'cache', 'datamine', 'jp', 'units.json')).catch(() => ({}));
  for (const [uid, u] of Object.entries(jpUnits)) { jpUnitOfEntry[uid] = uid; for (const eid of Object.keys(u.entries || {})) jpUnitOfEntry[eid] = uid; }
  // Units the offline app re-imported under ids of its own (810…, 820…, 891…: Journey Seeker Bartz is 810004107, the
  // site's 205002307). Its unit table keeps the game's compendium number (Z0EN6jSh), so they meet there. Before
  // 2026-12-17 these ids were unknown: 76 units, 4,652 pool rows dropped and their summons' featured unit unlinked.
  const offIds = {};
  // units only the offline app has (Elena (JP) 892000034): kept in pools and linked to their own page, #/unit/eo-<id>,
  // which tools/eo-detail.mjs writes for every one a pool uses (2026-12-17; before, they were left out of the pool)
  const eoOnly = new Map(), eoUsed = new Set();
  {
    const byComp = new Map();
    for (const src of [jpUnits, units]) for (const [uid, u] of Object.entries(src)) for (const e of Object.values(u.entries || {})) {
      const c = String(e.compendium_id || ''); if (c && !byComp.has(c)) byComp.set(c, uid);
    }
    const tf = path.join(ROOT, 'tools', 'cache', 'offline', 'packs', PIN.unitTable);
    const rowsT = existsSync(tf) ? (await fs.readFile(tf, 'utf8')).split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
    const compOf = new Map(rowsT.map(r => [String(r['3HriTp6B']), String(r.Z0EN6jSh || '')]));
    const nkey = s => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '');
    // the save importer's map already names some of these (data/save-map.json, tools/ffbe-save.mjs): Elena (JP)
    // 892000034 is Elena 100028905. It wins over the guesses below, as in eo-detail.mjs
    const saveMap = await readJson(path.join(DATA, 'save-map.json')).then(m => m.units || {}).catch(() => ({}));
    // the site's units by English name (base units only), for a name met exactly once
    const byName = new Map();
    for (const [uid, row] of Object.entries(unitIdx.rows)) if (!unitIdx.shiftOf?.[uid] && !(unitIdx.copies || []).includes(uid)) { const k = nkey(row[0]); byName.set(k, byName.has(k) ? null : uid); }
    for (const r of rowsT) {
      const id = String(r['3HriTp6B']);
      if (unitOfEntry[id] || jpUnitOfEntry[id]) continue;
      // its own compendium number, else its family's (the form it awakens from)
      let site = byComp.get(compOf.get(id)) || byComp.get(compOf.get(String(r.woghJa61 || '')));
      const enName = String(r.cnLF6Cz1 || '').trim();
      // a reused number (see below) or none: the one site unit with exactly this English name (Hyoh & Panthera
      // Ultimus 810001307 = 401015607, Richt 810003407 = 401014907)
      const named1 = enName && !CJK.test(enName) ? byName.get(nkey(enName)) : null;
      if (named1 && (!site || (compOf.has(site) && nkey(unitIdx.rows[site]?.[0]) !== nkey(enName)))) site = named1;
      const saved = saveMap[id]?.[0];
      if (saved && unitIdx.rows[saved]) { offIds[id] = saved; unitOfEntry[id] = saved; entryRarity[id] ??= +r['9fW0TePj'] || undefined; continue; }
      if (!site || !unitIdx.rows[site]) { if (enName && !CJK.test(enName)) eoOnly.set(id, enName); continue; }
      // a compendium number can be reused for a unit of the offline app's own: Christmas Thief Xon carries Phantom Thief
      // Xon's 8450, Hyoh & Panthera Ultimus Dark Knight Duane's. Then the offline table ALSO lists the site unit under
      // its own id, so the new id is a different unit. Names alone can't tell: the same unit is often translated
      // differently ("Moon-Guided" / "Moonlit Guided Paladin Cecil", "Ultimecia FF8" / "Ultimecia (FFVIII)").
      const en = String(r.cnLF6Cz1 || '').trim(), key = s => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '');
      if (compOf.has(site) && en && !CJK.test(en) && key(en) !== key(unitIdx.rows[site][0])) { eoOnly.set(id, en); continue; }
      offIds[id] = site; unitOfEntry[id] = site; entryRarity[id] ??= +r['9fW0TePj'] || undefined;
    }
    log(`offline-only unit ids matched to site units by compendium: ${Object.keys(offIds).length}`);
    // for the save importer (ffbe-save.mjs): until 2026-12-21 it did not know these, and a save's units were left out
    await fs.writeFile(path.join(ROOT, 'tools', 'cache', 'offline', 'unit-ids.json'), JSON.stringify(offIds));
  }
  const label = {};
  for (const [k, v] of Object.entries(repair.labels || {})) label[k.replace('MST_UNIT_NAME_', '')] = v;
  const nameOf = id => {
    const uid = unitOfEntry[id] || id;
    const n = units[uid]?.name;
    if (n && !CJK.test(n)) return n;
    return label[id] || label[uid] || unitIdx.rows[uid]?.[0] || eoOnly.get(String(id)) || null;
  };
  const named = id => { const n = nameOf(id); return !!n && !CJK.test(n); };
  const roots = {};
  for (const [uid, u] of Object.entries(units)) if (named(uid)) (roots[u.rarity_min] ??= []).push(uid);
  for (const r of Object.keys(roots)) roots[r].sort();

  // the offline server's expand_pool(), reproduced: explicit lists pass through; tiers split their rate
  function expand(b) {
    const pool = b.pool;
    if (Array.isArray(pool)) return { rows: pool.filter(r => named(r.unit_id)).map(r => ({ unit: String(r.unit_id), rarity: r.rarity, rate: +r.rate })), approx: false };
    const cost = Array.isArray(b.cost) ? b.cost[0] : b.cost;
    const keepMaterials = cost && String(cost.kind) === 'friend_point';
    let tiers = pool?.tiers || [];
    const rateUp = (b.community?.unit_ids || []).map(String);
    if (rateUp.length && tiers.length && !tiers.some(t => t.featured)) {
      const top = tiers.reduce((a, t) => (+t.rarity > +a.rarity ? t : a));
      tiers = tiers.map(t => (t === top ? { ...t, featured: rateUp, featured_share: 0.5 } : t));
    }
    const out = [];
    let approx = false;
    for (const t of tiers) {
      const rate = Math.max(0, +t.rate || 0);
      if (rate <= 0) continue;
      const explicit = Array.isArray(t.units) && t.units.length > 0;
      if (!explicit) approx = true; // filled from the unit catalogue: per-unit share is our reconstruction
      let list = explicit ? t.units.map(String) : (roots[t.rarity] || []).filter(u => keepMaterials || !u.startsWith('9'));
      for (const f of (t.featured || []).map(String)) if (!list.includes(f)) list.push(f);
      if (!list.length) continue;
      const featured = (t.featured || []).map(String).filter(u => list.includes(u));
      if (featured.length) {
        const others = list.filter(u => !featured.includes(u));
        const share = others.length ? Math.min(1, Math.max(0, +(t.featured_share || 0))) : 1;
        for (const u of list) out.push({ unit: u, rarity: t.rarity, rate: featured.includes(u) ? rate * share / featured.length : rate * (1 - share) / others.length });
      } else {
        for (const u of list) out.push({ unit: u, rarity: t.rarity, rate: rate / list.length });
      }
    }
    return { rows: out.filter(r => named(r.unit)), approx };
  }
  const KIND = { 10: 'unit', 20: 'i', 21: 'e', 22: 'm', 23: 'i' };
  const ALIAS = offlineIds(ROOT); // the app's own numbers for things we have (tools/eo-ids.mjs)
  const itemKey = (kind, id) => { const p = KIND[kind]; if (!p || p === 'unit') return null; const k = `${p}${(+kind !== 23 && ALIAS[p]?.[id]) || id}`; return itemIdx.rows[k] ? k : null; }; // (23: key items count on their own)
  // items only the offline app has (its exchange tickets, raid coins) are named by tools/eo-items.mjs, which runs later:
  // its last output names them here, and the next round of the build settles it ("FFV Special Exchange Ticket (May
  // 2025)" instead of "Item 882000170" under Journey Seeker Bartz's shop, 2026-12-17)
  const eoItemNames = await readJson(path.join(DATA, 'offline', 'eo-items.json')).then(x => { const i = x.fields.indexOf('name'); return new Map(Object.entries(x.rows).map(([k, r]) => [k, r[i]])); }).catch(() => new Map());
  const EO_KIND = { 20: 'i', 21: 'e', 22: 'm', 23: 'k' };
  const eoKeyOf = (kind, id) => { const k = `eo-${EO_KIND[kind]}${id}`; return EO_KIND[kind] && eoItemNames.has(k) ? k : null; }; // its page key, when it has a page
  // and last, the offline app's own item table ("Selected FFBE Category NV Special Exchange Ticket", 882000227)
  const itemMstName = new Map();
  try { for (const l of (await fs.readFile(path.join(ROOT, 'tools', 'cache', 'offline', 'text', 'F_ITEM_MST.ndjson'), 'utf8')).split('\n')) if (l.trim()) { const r = JSON.parse(l); if (r.tL6G9egd && r.G4L0YIB2 && !CJK.test(r.G4L0YIB2)) itemMstName.set(String(r.tL6G9egd), r.G4L0YIB2); } } catch { /* not fetched */ }
  const itemName = (kind, id, display) => display || (+kind === 30 ? 'Gil' : +kind === 31 ? 'Friend Points' : +kind === 50 ? 'Lapis' : itemIdx.rows[itemKey(kind, id)]?.[0] || eoItemNames.get(`eo-${EO_KIND[kind]}${id}`) || (+kind === 20 && itemMstName.get(String(id))) || `Item ${id}`);
  const costLabel = c => {
    if (!c) return 'Free';
    if (Array.isArray(c)) return c.map(costLabel).join(' or ');
    const k = String(c.kind);
    if (k === 'lapis') return `${Number(c.amount).toLocaleString('en-US')} Lapis`;
    if (k === 'friend_point') return `${Number(c.amount).toLocaleString('en-US')} Friend Points`;
    if (k === 'free') return 'Free';
    const id = c.item_id || c.id;
    return `${c.amount || 1} × ${itemIdx.rows[itemKey(20, id)]?.[0] || `ticket ${id}`}`;
  };

  /* ---------- banners ---------- */
  const groups = index.groups.map(g => ({ id: g.id, label: g.label, ids: g.ids.map(String) }));
  const groupOf = {};
  for (const g of groups) for (const id of g.ids) (groupOf[id] ??= []).push(g.id);
  // summons the Summon menu doesn't list: they open from inside another one (a tab of its step-ups, a ticket, its 11-summon).
  // Until 2026-12-22 these 171 stood under "Other", a season the app doesn't have (Phantom Thief Xon's step-ups, v0.2.12)
  const inside = {}, parts = {}, known = new Map(index.banners.map(b => [String(b.id), b.name]));
  for (const p of index.banners) {
    const add = (id, label) => { id = String(id); if (id === String(p.id) || groupOf[id] || !known.has(id) || inside[id]) return; inside[id] = { id: String(p.id), name: p.name, label }; (parts[p.id] ??= []).push({ id, name: known.get(id), label }); groupOf[id] = groupOf[String(p.id)]; };
    for (const t of p.step_up_tracks || []) add(t.id, t.label || null);
    for (const t of p.special_ticket_banners || []) add(t.id, t.label || null);
    if (p.secondary_offer?.source_banner_id) add(p.secondary_offer.source_banner_id, null);
  }
  const TAB = { pay: 'Rare Summon', free: 'Standard Summon', limited: 'Limited Time' };
  const outDir = path.join(DATA, 'offline', 'banners');
  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(outDir, { recursive: true });
  const artHere = new Set(await fs.readdir(ASSETS).catch(() => []));
  const packHere = new Set(await fs.readdir(path.join(ASSETS, 'summons')).catch(() => []));
  const bRows = {}, unitBanners = {}, itemBanners = {}, bonusGives = []; // bonusGives: [kind, id, row] for give() below
  let approxCount = 0;
  for (const ib of index.banners) {
    const full = await readJson(local(`source/server/summon/full/${ib.id}.json`)).catch(() => null);
    if (!full) continue;
    const b = { ...full, ...ib, pool: full.pool, reward_pool: full.reward_pool };
    // the index's 11-summon offer has only its cost and button: its guarantee and bonus rewards are in the full file (2026-12-17)
    // ... and the same all the way down: Step-Up steps (Katy's Trust Moogle, Id's NV on step 3) and the free 11-summon
    // inside the offer (its guarantee) are thin in the index too. `deep` keeps every field of the full file the index
    // doesn't have, at any depth; arrays merge item by item.
    const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
    const deep = (a, o) => Array.isArray(a) && Array.isArray(o) ? a.map((x, i) => deep(x, o[i])).concat(o.slice(a.length))
      : isObj(a) && isObj(o) ? Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(o)])].map(k => [k, k in o ? deep(a[k], o[k]) : a[k]]))
      : o ?? a;
    if (full.secondary_offer || ib.secondary_offer) b.secondary_offer = deep(full.secondary_offer, ib.secondary_offer);
    if (Array.isArray(full.steps)) b.steps = deep(full.steps, ib.steps);
    let rows = [], approx = false, mixed = false;
    if (Array.isArray(b.reward_pool) && b.reward_pool.length) {
      mixed = true;
      const tot = b.reward_pool.reduce((s, r) => s + Math.max(0, +r.rate || 0), 0) || 1;
      rows = b.reward_pool.map(r => ({ kind: +r.kind, id: String(r.id), unit: +r.kind === 10 ? String(r.id) : null, count: r.count || 1, chance: Math.max(0, +r.rate || 0) / tot }));
    } else if (b.pool) {
      const e = expand(b);
      approx = e.approx;
      const tot = e.rows.reduce((s, r) => s + r.rate, 0) || 1;
      rows = e.rows.map(r => ({ kind: 10, id: r.unit, unit: r.unit, rarity: r.rarity, count: 1, chance: r.rate / tot }));
    }
    if (approx) approxCount++;
    rows.sort((a, c) => c.chance - a.chance);
    const out = rows.map(r => {
      const uid = r.unit ? unitOfEntry[r.unit] || r.unit : null;
      const ur = uid ? unitIdx.rows[uid] : null;
      const eo = !ur && r.unit && eoOnly.has(String(r.unit)) ? String(r.unit) : null; // an offline-only unit: its own page
      if (eo) eoUsed.add(eo);
      return r.unit
        ? { t: 'u', uid: ur ? uid : eo ? `eo-${eo}` : null, name: nameOf(r.unit) || `Unit ${r.unit}`, icon: ur?.[7] || null, rarity: r.rarity ?? null, count: r.count, chance: r.chance }
        : { t: 'i', key: itemKey(r.kind, r.id), name: itemName(r.kind, r.id), icon: itemIdx.rows[itemKey(r.kind, r.id)]?.[4] || null, count: r.count, chance: r.chance };
    });
    const tab = TAB[b.tab] || (b.steps ? 'Rare Summon' : 'Limited Time');
    const preview = (b.preview_units || []).map(String);
    // the banner the repo ships (assets/offline/), else the same picture from the data packs, fetched with
    // remote-zip.py getmany and converted to WebP (assets/offline/summons/, see README)
    const packArt = b.art?.banner ? `${b.art.banner.replace(/\.(png|jpe?g)$/i, '')}.webp` : null;
    const repoWebp = b.art?.banner ? b.art.banner.replace(/\.(png|jpe?g)$/i, '.webp') : null; // converted copy of the repo's PNG
    const art = repoWebp && artHere.has(repoWebp) ? `assets/offline/${repoWebp}` : b.art?.banner && artHere.has(b.art.banner) ? `assets/offline/${b.art.banner}` : packArt && packHere.has(packArt) ? `assets/offline/summons/${packArt}` : null;
    // what a pull gives besides the summon (v0.2.11: 45 11-summons with a Summon Coin and an NV Exchange Ticket, 2026-12-17)
    // a reward is an item or a unit (kind 10: King Metal Minituar, Super Trust Moogle), and may carry its own display_name
    const bonusOf = o => (o?.bonus_rewards || []).map(r => {
      if (+r.kind === 10) { const uid = unitOfEntry[String(r.id)]; const ok = uid && unitIdx.rows[uid]; return { uid: ok ? uid : null, name: r.display_name || nameOf(String(r.id)) || `Unit ${r.id}`, icon: ok ? unitIdx.rows[uid][7] || null : null, n: r.count || 1 }; }
      return { key: itemKey(r.kind, r.id), name: itemName(r.kind, r.id, r.display_name), icon: itemIdx.rows[itemKey(r.kind, r.id)]?.[4] || null, n: r.count || 1 };
    });
    // ... and what it guarantees ("1 × 4★+": 400 11-summons and 85 single draws say so; not shown before 2026-12-17)
    // four shapes: a rarity ({rarity, count}), one unit ({unit_id}), one of a few ({any_of: [ids]}), none ({count: 0})
    const uname = id => nameOf(String(id)) || `unit ${id}`;
    const guar = g => !g || g.count === 0 ? null
      : g.rarity != null ? `${g.count || 1} × ${g.rarity === 7 ? 'NV' : g.rarity + '★'}+`
      : g.unit_id ? `${g.count > 1 ? `${g.count} × ` : ''}${uname(g.unit_id)}`
      : g.any_of?.length ? `one of ${g.any_of.map(uname).join(', ')}` : null;
    const withBonus = (c, o) => { const bonus = bonusOf(o), guarantee = guar(o?.guarantee); return { ...c, ...(bonus.length ? { bonus } : {}), ...(guarantee ? { guarantee } : {}) }; };
    const costs = [withBonus({ label: costLabel(b.cost), draws: b.draws || 1 }, b)];
    if (b.secondary_offer) costs.push(withBonus({ label: costLabel(b.secondary_offer.cost), draws: b.secondary_offer.draws || 1 }, b.secondary_offer));
    // a free 11-summon after N paid ones on the same banner (v0.2.11: Halloween 2021, Olivera, Lara Croft; 26 summons)
    // (its own field, not a cost: offline.js costPlan() takes the last cost as the standard round)
    const fo = b.secondary_offer?.free_offer;
    const free = fo ? { ...withBonus({ draws: fo.draws || 11 }, fo), after: +b.secondary_offer.paid_before_free || null } : null;
    // each Step-Up step: its cost, guarantee and what it gives besides (Katy's Trust Moogle, 150 fragments: 161 summons)
    const steps = (b.steps || []).map((s, i) => { const x = withBonus({ step: i + 1, label: costLabel(s.cost), draws: s.draws || 1 }, s); return { ...x, guarantee: x.guarantee || null }; });
    // the other way round: an item or unit a summon gives as a bonus lists the summon under "How to get" (added below)
    for (const [o, when] of [[b, 'each draw'], [b.secondary_offer, `each ${b.secondary_offer?.draws || 11}-draw`], [fo, `the free ${fo?.draws || 11}-draw`], ...(b.steps || []).map((s, i) => [s, `step ${i + 1}`])])
      for (const r of o?.bonus_rewards || []) bonusGives.push([r.kind, r.id, ['Summon bonus', b.name, `${when}${r.count > 1 ? ` · ×${fmtN(r.count)}` : ''}`, r.count || 1]]);
    const featured = preview.length ? preview : out.filter(r => r.t === 'u').slice(0, 3).map(r => r.uid).filter(Boolean);
    const fIcons = featured.map(id => unitIdx.rows[unitOfEntry[id] || id]?.[7] || unitIdx.rows[jpUnitOfEntry[id]]?.[7] || '').slice(0, 5);
    const g = groupOf[String(b.id)] || ['other'];
    // banners the fan project rebuilt after Japan closed carry the day it added them (44 of them 2026-11-30): the original day is
    // in their picture's name (bnr_20250430_…)
    if (b.release > '2025-10-31') { const d = String(art || '').match(/_(20[12]\d)([01]\d)([0-3]\d)_/); if (d && `${d[1]}-${d[2]}-${d[3]}` <= '2025-10-31') b.release = `${d[1]}-${d[2]}-${d[3]}`; }
    bRows[b.id] = [b.name, tab, g.join(','), b.release || '', art, fIcons.join('|'), steps.length ? `${steps.length}-step summon, from ${(steps.find(s => s.label !== 'Free') || steps[0]).label}` : costs[0].label, approx ? 1 : 0, out.length, mixed ? 1 : 0];
    await fs.writeFile(path.join(outDir, `${b.id}.json`), JSON.stringify({
      id: String(b.id), name: b.name, tab, groups: g, ...(inside[b.id] ? { inside: inside[b.id] } : {}), ...(parts[b.id] ? { parts: parts[b.id] } : {}), release: b.release || null, art, costs, steps, free,
      dailyLimit: b.daily_limit || null, weeklyLimit: b.weekly_limit || null, purchaseLimit: b.purchase_limit || null, lapLimit: b.lap_limit || null,
      rateNotice: b.rate_notice || null, notes: full.notes || null, provenance: b.provenance || null, source: b.source || null,
      approx, mixed, featured: featured.map(id => ({ uid: unitIdx.rows[unitOfEntry[id] || id] ? unitOfEntry[id] || id : null, name: nameOf(id) })),
      pool: out,
    }));
    // reverse maps: best chance per unit / item
    // [summon, chance, 1 when the unit is featured on it]: a unit's own featured summons are never cut (2026-12-17: the
    // top-25 cap dropped them for 400 summons, e.g. Dark Fina's own Featured Summon)
    const seenU = new Set(), featU = new Set(featured.map(id => unitOfEntry[id] || id).filter(id => unitIdx.rows[id]));
    for (const r of out) {
      if (r.t === 'u' && r.uid && !seenU.has(r.uid)) { seenU.add(r.uid); (unitBanners[r.uid] ??= []).push(featU.has(r.uid) ? [String(b.id), r.chance, 1] : [String(b.id), r.chance]); }
      if (r.t === 'i' && r.key) (itemBanners[r.key] ??= []).push([String(b.id), r.chance, r.count]);
    }
    for (const id of featU) if (!seenU.has(id)) (unitBanners[id] ??= []).push([String(b.id), 0, 1]); // featured, not in the pool
  }
  for (const k of Object.keys(unitBanners)) {
    const all = unitBanners[k].sort((a, c) => c[1] - a[1]);
    const keep = new Set([...all.filter(x => x[2]), ...all.filter(x => !x[2]).slice(0, 25)]);
    unitBanners[k] = all.filter(x => keep.has(x));
  }
  log('offline banners', Object.keys(bRows).length, '· approximate tier pools', approxCount, '· units reachable', Object.keys(unitBanners).length);

  /* ---------- shops, bundles ---------- */
  const itemSrc = {};
  const add = (k, kind, v) => { if (!k) return; ((itemSrc[k] ??= {})[kind] ??= []).push(v); };
  for (const s of shops.shops || []) {
    const cur = s.currency ? itemKey(s.currency[0], s.currency[1]) : null;
    for (const p of s.products || []) {
      const [kind, id, count] = String(p.reward).split(':');
      add(itemKey(kind, id), 'shops', { shop: s.name, currency: cur, currencyName: cur ? itemIdx.rows[cur][0] : null, price: p.price, limit: p.limit ?? null, count: +count || 1, resetMonths: s.reset_months || null });
    }
  }
  // serve_lapis_shop(): a cash price becomes Lapis at the base pack's rate, 120 Lapis per $0.99,
  // rounded up. ceil(cents * 120 / 99) in integers so the rounding matches the app exactly.
  const bundleRows = [];
  const lapisFor = usd => { const cents = Math.round(Number(usd) * 100); return Math.floor((cents * 120 + 98) / 99); };
  for (const bd of bundles.bundles || []) {
    const contents = (bd.contents || []).map(c => { const [kind, id, count] = String(c).split(':'); return { key: itemKey(kind, id), name: itemName(kind, id), count: +count || 1, kind: +kind }; });
    let price, currency;
    if (bd.usd != null) { price = lapisFor(bd.usd); currency = 'Lapis'; }
    else if (bd.gil != null) { price = +bd.gil; currency = 'Gil'; }
    else { price = +bd.lapis; currency = 'Lapis'; }
    const lapisInside = contents.filter(c => c.kind === 50).reduce((s, c) => s + c.count, 0);
    if (currency === 'Lapis' && bd.usd != null) price = Math.max(price, lapisInside); // never cheaper than the Lapis it contains
    bundleRows.push({ name: bd.name, price, currency, usd: bd.usd ?? null, limit: bd.limit ?? null, contents });
    for (const c of contents) add(c.key, 'bundles', { bundle: bd.name, price, currency, count: c.count, limit: bd.limit ?? null });
  }
  bundleRows.push({ name: '2,000 Friend Points', price: 100, currency: 'Lapis', usd: null, limit: null, contents: [{ key: null, name: 'Friend Points', count: 2000, kind: 51 }], note: 'Offline-only offer' });
  for (const [k, list] of Object.entries(itemBanners)) itemSrc[k] = { ...(itemSrc[k] || {}), banners: list.sort((a, c) => c[1] - a[1]).slice(0, 20) };

  /* ---------- every other way the offline server gives things out ----------
     Rows are [type, where, detail, count]; units go to unit-sources.json, everything else to item-sources "more".
     Reward strings are kind:id:count (10 unit form, 20 item, 21 equipment, 22 materia, 23 important item, 27 vision card). */
  const unitSrc = {};
  const opt = async f => readJson(local(f)).catch(() => null);
  const seenMore = new Set();
  const give = (kind, id, row) => {
    const sig = `${kind}:${id}:${row.join('|')}`;
    if (seenMore.has(sig)) return;
    seenMore.add(sig);
    if (+kind === 10) { const uid = unitOfEntry[String(id)]; if (uid && unitIdx.rows[uid]) (unitSrc[uid] ??= []).push(row.slice(0, 3)); return; }
    add(itemKey(kind, id) || eoKeyOf(kind, id), 'more', row); // an offline-only item: under its eo- page key (offline.js eoItemView)
  };
  const parse = s => String(s || '').split(',').map(x => x.split(':')).filter(x => x.length >= 2).map(([k, id, n]) => ({ kind: +k, id, n: +n || 1 }));
  const dun = { ...(await readJson(path.join(ROOT, 'tools', 'cache', 'datamine', 'jp', 'dungeons.json')).catch(() => ({}))), ...(await readJson(path.join(ROOT, 'tools', 'cache', 'datamine', 'gl', 'dungeons.json')).catch(() => ({}))) };
  const pageOf = url => { try { const u = new URL(url); return decodeURIComponent(u.pathname.split('/wiki/')[1] || '').replace(/_/g, ' ') + (u.hash ? ` (${decodeURIComponent(u.hash.slice(1)).replace(/_/g, ' ')})` : ''); } catch { return null; } };
  const counts = {};
  const tally = t => (counts[t] = (counts[t] || 0) + 1);
  // exploration collection points: the pool each mission's points draw from
  const harvest = await opt('source/server/content/field_harvests.json');
  for (const [mid, m] of Object.entries(harvest?.missions || {})) {
    const total = (m.pool || []).reduce((s, x) => s + (x.weight || 0), 0);
    for (const x of m.pool || []) { give(x.kind, x.id, ['Exploration', m.name || `Mission ${mid}`, total ? `collection points · ${(100 * x.weight / total).toFixed(1)}% per draw` : 'collection points', x.count || 1]); tally('harvest'); }
  }
  // treasure chests on town and exploration maps
  const treasure = await opt('source/server/content/field_treasures.json');
  for (const t of Object.values(treasure?.treasures || {})) {
    const r = String((t.resources || [])[0] || '');
    const d = r.length === 9 ? dun[r.slice(0, 5)] : null;
    const where = (t.source && pageOf(t.source)) || d?.names?.[0] || 'A town or field map';
    for (const x of parse(t.rewards)) { give(x.kind, x.id, ['Treasure chest', where, '', x.n]); tally('treasure'); }
  }
  // Clash of Wills level rewards, one row per season with the levels that give it
  const clash = await opt('source/server/content/clash_level_rewards.json');
  for (const s of Object.values(clash?.seasons || {})) {
    const by = new Map();
    for (const [lv, l] of Object.entries(s.levels || {})) for (const x of l.rewards || []) { const k = `${x.kind}:${x.id}`; const e = by.get(k) || { x, lv: [], n: 0 }; e.lv.push(+lv); e.n += x.count || 1; by.set(k, e); }
    for (const { x, lv, n } of by.values()) { give(x.kind, x.id, ['Clash of Wills', s.name, `level ${lv.length > 3 ? `${lv[0]}–${lv[lv.length - 1]} (${lv.length} levels)` : lv.join(', ')}`, n]); tally('clash'); }
  }
  // the daily login calendar, one row per month
  const login = await opt('source/server/login_calendar.json');
  for (const [month, m] of Object.entries(login?.months || {})) {
    const by = new Map();
    for (const [day, x] of Object.entries(m.days || {})) { const k = `${x.type}:${x.id}`; const e = by.get(k) || { x, days: [], n: 0 }; e.days.push(+day); e.n += x.count || 1; by.set(k, e); }
    for (const { x, days, n } of by.values()) { give(x.type, x.id, ['Login reward', month.replace('-', ' '), `day ${days.join(', ')}`, n]); tally('login'); }
  }
  // the Trust Coin exchange (field names are the server's obfuscated keys)
  const trust = await opt('source/server/content/trust_exchange.json');
  for (const r of trust?.rows || []) for (const x of parse(r['7iJpH5zZ'])) { give(x.kind, x.id, ['Trust Coin shop', 'Trust Coin Exchange', `${fmtN(r.Yc8Mm6y7)} Trust Coins${r.Hp54A9JM ? ` · limit ${r.Hp54A9JM}` : ''}`, x.n]); tally('trust'); }
  // Fortuna rewards (Clash of Wills), chance within each echelon
  const fortuna = await opt('source/server/content/fortuna_rewards.json');
  for (const [tier, list] of Object.entries(fortuna?.tiers || {})) {
    const total = list.reduce((s, x) => s + (x.weight || 0), 0);
    for (const r of list) for (const x of parse(r.reward)) { give(x.kind, x.id, ['Fortuna', `Echelon ${tier}`, total ? `${(100 * r.weight / total).toFixed(2)}% per draw` : '', x.n]); tally('fortuna'); }
  }
  // login-streak (catch-up) ladder
  const catchup = await opt('source/server/catchup_bonus.json');
  for (const t of catchup?.total_ladder?.tiers || []) for (const x of t.items || []) { give(x.kind, x.id, ['Login streak', `${t.days} days logged in`, '', x.count || 1]); tally('catchup'); }
  // units the offline app hands out free (one claimable copy each)
  const free = await opt('source/server/content/free_event_units.json');
  for (const u of free?.units || []) { give(10, u.unit, ['Free unit', u.acquisition || 'Reward', 'one copy can be claimed from the mailbox']); tally('free'); }
  // permanent shops can also sell units
  for (const s of shops.shops || []) for (const p of s.products || []) { const [kind, id] = String(p.reward).split(':'); if (+kind === 10) give(10, id, ['Shop', s.name, `${fmtN(p.price)} ${s.currency ? itemName(s.currency[0], s.currency[1]) : ''}`.trim()]); }
  // what summons give besides their pool (Lasswell -FFIV Form- Fragment ×150 on its Step-Up, Katy's Trust Moogle)
  for (const [kind, id, row] of bonusGives) { if (+kind === 10 || itemKey(kind, id) || eoKeyOf(kind, id)) { give(kind, id, row); tally('summon bonus'); } }
  // first-clear rewards of the offline app's quests (F_MISSION_MST column 1x4bG2J8), one row per item and event:
  // "Candy Corn: Pumpkin Rider Strikes Again, first clear of 3 quests" (2026-12-17; the event pages list each quest)
  {
    const mf = path.join(ROOT, 'tools', 'cache', 'offline', 'text', 'F_MISSION_MST.ndjson');
    // a quest belongs to the event whose archive entry lists it (as eo-detail.mjs reads it; the mission table's own area
    // column is something else: it put Pumpkin Rider Strikes Again's quests under Chamber of Challenges)
    const evOfMission = new Map();
    for (const e of archive.events || []) for (const m of e.missions || []) if (!evOfMission.has(String(m))) evOfMission.set(String(m), e.name);
    const per = new Map();
    if (existsSync(mf)) for (const l of (await fs.readFile(mf, 'utf8')).split('\n')) {
      if (!l.trim()) continue;
      const r = JSON.parse(l), where = evOfMission.get(String(r.qo3PECw6));
      if (!where || !r['1x4bG2J8']) continue;
      for (const x of parse(r['1x4bG2J8'])) { const k = `${x.kind}:${x.id}|${where}`; const e = per.get(k) || { ...x, where, quests: 0, n: 0 }; e.quests++; e.n += x.n; per.set(k, e); }
    }
    for (const e of per.values()) if (+e.kind === 10 || itemKey(e.kind, e.id) || eoKeyOf(e.kind, e.id)) { give(e.kind, e.id, ['Quest reward', e.where, `first clear${e.quests > 1 ? ` of ${e.quests} quests` : ''}`, e.n]); tally('first clear'); }
  }
  // event exchanges: the offline app's F_MEDAL_EXCHANGE_MST (data r54: 19,026 offers in 857 currencies, e.g. 5,000
  // Chorus of the Final Battle Subjugation Certificates for one Otherworld Brave, up to 300). Fetched like the other
  // text tables (tools/eo-update.mjs refreshes every table in tools/cache/offline/text). Per reward the cheapest offer
  // in each currency, at most 8, so the sources file stays small (2026-12-17).
  {
    const mx = path.join(ROOT, 'tools', 'cache', 'offline', 'text', 'F_MEDAL_EXCHANGE_MST.ndjson');
    const best = new Map();
    if (existsSync(mx)) for (const l of (await fs.readFile(mx, 'utf8')).split('\n')) {
      if (!l.trim()) continue;
      const r = JSON.parse(l), [kind, id, n] = String(r['7iJpH5zZ'] || '').trim().split(':'), cur = String(r.ak2dhKm3 || ''), price = +r.Qy5EvcK1 || 0;
      if (!kind || !id || !cur || !price) continue;
      const k = `${+kind}:${id}`, per = best.get(k) || new Map(), was = per.get(cur);
      if (!was || price < was.price) per.set(cur, { price, limit: +r.x0NDnEC9 || 0, n: +n || 1 });
      best.set(k, per);
    }
    for (const [k, per] of best) {
      const [kind, id] = k.split(':');
      if (+kind !== 10 && !itemKey(kind, id) && !eoKeyOf(kind, id)) continue;
      for (const [cur, x] of [...per].sort((a, c) => a[1].price - c[1].price).slice(0, 8)) {
        const curName = itemName(20, cur);
        give(kind, id, ['Shop', `${curName} exchange${x.limit ? ` (up to ${fmtN(x.limit)})` : ''}`, `${fmtN(x.price)} ${curName}`, x.n]);
        tally('exchange');
      }
    }
  }
  log('offline sources:', Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(' · '), '· units with non-summon sources', Object.keys(unitSrc).length);

  /* ---------- events: what the Vortex archive serves ---------- */
  const slug = s => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 90);
  const evKeys = new Set(Object.keys(evIdx.rows));
  const evArtHere = new Set(await fs.readdir(path.join(ROOT, 'site', 'games', 'ffbe', 'assets', 'offline', 'events')).catch(() => []));
  // the same event under a slightly different title ("The Last Moments of Dark King Gorgona" / "…of the Dark King…"):
  // titles compared without articles, punctuation and "(JP)", used only when exactly one of our events has that title
  const loose = t => String(t).toLowerCase().replace(/\(jp\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w && !['the', 'a', 'an'].includes(w)).join(' ');
  const byLoose = new Map();
  for (const [k, r] of Object.entries(evIdx.rows)) { const l = loose(r[0]); byLoose.set(l, byLoose.has(l) ? null : k); }
  const claimed = new Set((archive.events || []).map(e => slug(e.name || e.banner_title || '')).flatMap(s => [s, `${s}--jp`]).filter(k => evKeys.has(k)));
  const looseHits = [];
  // hand-checked links for Japan events the two sources translate differently (tools/jp-event-links.json, "approved" only)
  const manual = await readJson(path.join(ROOT, 'tools', 'jp-event-links.json')).then(j => j.approved || {}).catch(() => ({}));
  const manualByArea = new Map(Object.entries(manual).filter(([k]) => evKeys.has(k)).map(([k, area]) => [String(area), k]));
  /* where each event sits in the offline app's Vortex (owner, 2026-12-17: "it does not show how to actually get to it"):
     event_banner_tree.json puts every event area in a folder (parents: "Raids", a campaign such as "Eternal Winter") and
     each folder on one of the Vortex's tabs (roots[].tab; the tab names are the offline app's changelog's own: Events,
     Enhance, Special, Nemeses, Chronicle). The season is the Vortex's season dropdown (the event's group). */
  const tree = (await readJson(local('source/server/event_banner_tree.json')).catch(() => null)) || {};
  const VORTEX_TABS = ['Events', 'Enhance', 'Special', 'Nemeses', 'Chronicle'];
  const folderOf = new Map(), rootOf = new Map((tree.roots || []).map(r => [r.parent_id, r])), rootArea = new Map((tree.roots || []).map(r => [String(r.area_id), r]));
  // an event can be in its own folder (Dark Visions on Special, Chamber of Challenges on Nemeses) and in a campaign too: its own folder wins
  for (const camp of [false, true]) for (const [pk, p] of Object.entries(tree.parents || {})) if (!!p.campaign === camp) for (const c of p.children || []) if (!folderOf.has(String(c.area_id))) folderOf.set(String(c.area_id), pk);
  const whereOf = area => {
    const path = [], seen = new Set();
    let pk = folderOf.get(String(area));
    if (!pk && rootArea.has(String(area))) { const r = rootArea.get(String(area)); return [VORTEX_TABS[r.tab] || null].filter(Boolean); }
    while (pk && !seen.has(pk)) {
      seen.add(pk);
      const p = tree.parents[pk];
      if (p?.label) path.unshift(p.label);
      const r = rootOf.get(pk);
      if (r) { path.unshift(VORTEX_TABS[r.tab] || null); break; }
      // an event campaign ("The Unsent Fiend", "Eternal Winter") has no tab of its own in the tree: the Vortex lists
      // campaigns on its first tab, Events
      if (p?.campaign) { path.unshift('Events'); break; }
      pk = p?.area_id ? folderOf.get(String(p.area_id)) : null; // a folder inside another folder
    }
    return path.filter(Boolean);
  };
  const events = (archive.events || []).map(e => {
    const s = slug(e.name || e.banner_title || '');
    let key = evKeys.has(s) ? s : evKeys.has(`${s}--jp`) ? `${s}--jp` : null;
    if (!key && manualByArea.has(String(e.area)) && !claimed.has(manualByArea.get(String(e.area)))) { key = manualByArea.get(String(e.area)); claimed.add(key); looseHits.push(`${e.name} → ${key} (approved link)`); }
    if (!key) { const l = byLoose.get(loose(e.name || e.banner_title || '')); if (l && !claimed.has(l)) { key = l; claimed.add(l); looseHits.push(`${e.name} → ${l}`); } }
    // ends: a time-limited event (v0.2.6's Twinkling Treant, 10-31 Dec 2026); every other Vortex event stays open
    // no folder in the tree: the archive's own tab (vortex_tab, 2026-12-21: 57 events). It agrees with the tree wherever both
    // name one, except 0, which it also gives to events the tree has on other tabs
    const inTree = whereOf(e.area), where = inTree.length ? inTree : e.vortex_tab > 0 && VORTEX_TABS[e.vortex_tab] ? [VORTEX_TABS[e.vortex_tab]] : [];
    const out = { area: e.area, name: e.name, group: e.group || 'other', release: e.release || null, ends: e.ends || null, kind: e.kind || null, collab: e.collaboration || null, key, ...(where.length ? { where } : {}) };
    // an event with no page of ours gets its own offline page: the Vortex banner (fetched from the data packs with
    // tools/remote-zip.py getmany, see README) and the rewards the offline app records for it
    if (!key) {
      if (evArtHere.has(`event_${e.area}.webp`)) out.art = `assets/offline/events/event_${e.area}.webp`;
      const items = Object.entries(itemSrc).flatMap(([k, v]) => (v.more || []).filter(r => r[1] === e.name).map(r => [k, r[0], r[3] || 1]));
      const units = Object.entries(unitSrc).flatMap(([u, v]) => v.filter(r => r[1] === e.name).map(r => [u, r[0]]));
      if (items.length) out.items = items;
      if (units.length) out.units = units;
      if (e.source_page) out.source = e.source_page;
    }
    return out;
  });
  const evGroups = [...new Set(events.map(e => e.group))];
  if (looseHits.length) log('events matched by a looser title:', looseHits.length, looseHits.join(' | '));
  // each event's battles, raid rules and score rewards, and pages for the units only Exvius Offline has (eo-detail.mjs)
  const det = await buildDetails({ ROOT, DATA, CACHE, archive: archive.events || [], itemIdx, unitIdx, unitOfEntry, events, poolUnits: [...eoUsed] });
  log('event detail', det.written, 'events ·', det.battles, 'battles ·', det.raids, 'raids · offline-only units', det.units);

  await fs.mkdir(path.join(DATA, 'offline'), { recursive: true });
  await writeJson(path.join(DATA, 'offline', 'banners-index.json'), { fields: ['name', 'tab', 'groups', 'release', 'art', 'icons', 'cost', 'approx', 'size', 'mixed'], rows: bRows });
  await writeJson(path.join(DATA, 'offline', 'unit-banners.json'), unitBanners);
  await writeJson(path.join(DATA, 'offline', 'item-sources.json'), itemSrc);
  await writeJson(path.join(DATA, 'offline', 'unit-sources.json'), unitSrc);
  await writeJson(path.join(DATA, 'offline', 'bundles.json'), bundleRows);
  // tickets: the offline banners whose cost is that item (or that key item, matched to our item by name), for the item
  // page's "Where to use it" (owner, 2026-12-10: tickets had no link to where they are redeemed)
  const keyItemName = await (async () => { const m = new Map(); try { for (const l of (await fs.readFile(path.join(ROOT, 'tools', 'cache', 'offline', 'text', 'F_TEXT_IMPORTANT_ITEM_NAME.ndjson'), 'utf8')).split('\n')) { if (!l.trim()) continue; const r = JSON.parse(l); m.set(r.key.slice(r.key.lastIndexOf('_') + 1), r.v?.[0]); } } catch { /* none */ } return m; })();
  const byName = new Map(Object.entries(itemIdx.rows).map(([k, r]) => [String(r[0]).toLowerCase(), k]));
  const itemUses = {};
  for (const b of index.banners) {
    for (const c of [].concat(b.cost || [], b.secondary_offer?.cost || [], ...(b.steps || []).map(st => st.cost || []))) {
      const id = c?.item_id || c?.id; if (!id || !['item', 'important'].includes(String(c.kind))) continue;
      const k = String(c.kind) === 'item' ? (itemIdx.rows[`i${id}`] ? `i${id}` : null) : byName.get(String(keyItemName.get(String(id)) || '').toLowerCase()) || null;
      if (!k) continue;
      const list = (itemUses[k] ??= []);
      if (!list.some(x => x[0] === String(b.id))) list.push([String(b.id), b.name, c.amount || 1]);
    }
  }
  await writeJson(path.join(DATA, 'offline', 'item-uses.json'), itemUses);
  log('tickets used on offline banners', Object.keys(itemUses).length, 'items');
  await writeJson(path.join(DATA, 'offline', 'events.json'), { groups: evGroups, events });
  await writeJson(path.join(DATA, 'offline', 'meta.json'), {
    project: 'Exvius Offline', author: 'Elvlin', repo: `https://github.com/${REPO}`, commit: COMMIT, commitDate: PIN.date,
    appVersion: PIN.version, dataRevision: latest.revision, dataVersion: latest.version, license: 'Exvius Offline data and files are used from the FFBE Offline repo, with the permission of its author',
    groups: groups.map(g => ({ id: g.id, label: g.label, count: Object.values(bRows).filter(r => r[2].split(',').includes(g.id)).length })).filter(g => g.count),
    rules: [
      'Lapis rewards for quest missions pay out again every time you replay the stage and meet the objective. Other first-clear rewards stay one-time.',
      'You choose the summon banners: the Summon menu groups every banner by Permanent, Season 1 to 5 and Collab.',
      'Every event is always available from the Vortex filter (All events, Permanent, Season 1 to 5, Collab, Other events).',
      'Raids are adjusted for solo play: shared raid progress is scaled to one player; bosses and personal point targets are unchanged.',
      'Former cash bundles cost Lapis, and there is a 2,000 Friend Points bundle for 100 Lapis. Daily login rewards use your local date.',
    ],
    counts: { banners: Object.keys(bRows).length, approx: approxCount, units: Object.keys(unitBanners).length, events: events.length, bundles: bundleRows.length, shops: (shops.shops || []).length },
  });
  log('items with offline sources', Object.keys(itemSrc).length, '· events', events.length, '(matched', events.filter(e => e.key).length + ')', '· bundles', bundleRows.length);
}

const cmd = path.basename(process.argv[1] || '') === 'ffbe-offline.mjs' ? process.argv[2] : null;
const run = { fetch: cmdFetch, build: cmdBuild }[cmd];
if (cmd && !run) { console.error('usage: node tools/ffbe-offline.mjs fetch|build'); process.exit(1); }
if (run) run().catch(e => { console.error(e); process.exit(1); });
