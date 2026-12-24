// ffbe-recipes.mjs: where each crafting recipe comes from, with links (owner, 2026-12-24: "the recipe in the how to get
// section does not have a link as to how to get it ... do this for all recipes"). Runs after eo-items and jptext, because it
// reads their English names; a second run changes nothing.
//   node tools/ffbe-recipes.mjs wiki     download the wiki's town, exploration and reward pages (tools/cache/wiki/places.json)
//   node tools/ffbe-recipes.mjs [dry]    write get.recipes[].how (the original game) and .eo (Exvius Offline) into data/items
// how rows, by k: shop (shop, price, amount), event (ev), quest (a dungeon's reward: quest, where, act, cost, ev), town (a town
// quest: quest, place, before, steps), chest (place, box, note), store (place, store, gil), vault (key, no, place), trophy (n),
// arena (rank, act), exped (name), text (the game's own words, when nothing better is known).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), CACHE = path.join(ROOT, 'tools', 'cache');
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const CJK = /[぀-ヿ㐀-鿿＀-￯]/;
const D = Object.fromEntries(['gl', 'jp'].map(s => [s, Object.fromEntries(['recipes', 'missions', 'dungeons', 'worlds', 'currency_exchange'].map(f => [f, read(path.join(CACHE, 'datamine', s, `${f}.json`))]))]));
const pages = read(path.join(CACHE, 'wiki', 'pages.json')), PLACES = path.join(CACHE, 'wiki', 'places.json');
const recipeField = w => (w?.match(/\n\|\s*recipe\s*=([\s\S]*?)(?=\n\|\s*[A-Za-z_0-9]+\s*=|\n?\}\})/)?.[1] || '').replace(/<!--[\s\S]*?-->/g, '').trim();

if (process.argv[2] === 'wiki') {
  const want = new Set(['Quest List', 'Silver Chests', 'Vault', 'Trophies', 'Colosseum']);
  for (const w of Object.values(pages)) for (const l of recipeField(w).split(/\n|<br\s*\/?>/)) {
    if (/Events\|Event/.test(l)) continue;
    const links = [...l.matchAll(/\[\[([^\]|#]+)/g)].map(m => m[1].replace(/\\,/g, ',').trim());
    (links.length ? links : l.split(',').map(x => x.trim())).forEach(x => x && !/[{}?[\]|]/.test(x) && want.add(x));
  }
  for (const r of Object.values(D.gl.recipes)) if (r.source && !/Event|recipe to/i.test(r.source)) want.add(r.source.split('<br>')[0].trim());
  const out = {};
  const get = async list => {
    for (let i = 0; i < list.length; i += 40) {
      const part = list.slice(i, i + 40), q = new URLSearchParams({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', format: 'json', titles: part.join('|') });
      const j = await (await fetch(`https://exvius.fandom.com/api.php?${q}`)).json(), got = {};
      for (const p of Object.values(j.query.pages)) if (p.revisions) got[p.title] = p.revisions[0].slots.main['*'];
      const moved = [...(j.query.normalized || []), ...(j.query.redirects || [])];
      for (const t of part) { let to = t; for (let n = 0; n < 4; n++) to = moved.find(r => r.from === to)?.to || to; if (got[to]) out[to] = got[to]; }
      await new Promise(r => setTimeout(r, 400));
    }
  };
  await get([...want].filter(Boolean));
  const more = ['Quest List', 'Silver Chests'].flatMap(t => [...(out[t] || '').matchAll(/\[\[([^\]|#]+)/g)].map(m => m[1].trim())).filter(t => !/^(File|Category):/i.test(t) && !out[t]);
  await get([...new Set(more)]);
  fs.writeFileSync(PLACES, JSON.stringify(out));
  console.log('place pages', Object.keys(out).length);
  process.exit(0);
}
const dry = process.argv[2] === 'dry', places = read(PLACES);

/* ---------- names and lookups ---------- */
const rows = read(path.join(DATA, 'items.json')).rows, evIdx = read(path.join(DATA, 'events-index.json'));
const evCol = n => evIdx.fields.indexOf(n);
const norm = s => String(s).toLowerCase().replace(/\\/g, '').replace(/\((event|global|jp)\)/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9぀-ヿ㐀-鿿]+/g, ' ').trim();
const evBy = new Map();
for (const [id, r] of Object.entries(evIdx.rows)) { const n = norm(r[evCol('title')]); if (n && !evBy.has(n)) evBy.set(n, id); }
const eventOf = t => evBy.get(norm(t)) || evBy.get(norm(String(t).replace(/\s+\d+$/, ''))) || evBy.get(norm(String(t).replace(/^FF\w*\s+(?=\S+\s)/, ''))) || null;
const text = n => { const m = new Map(); try { for (const l of fs.readFileSync(path.join(CACHE, 'offline', 'text', `${n}.ndjson`), 'utf8').split('\n')) { if (!l.trim()) continue; const r = JSON.parse(l), id = r.key.slice(r.key.lastIndexOf('_') + 1); if (!m.has(id)) m.set(id, r.v?.[0]); } } catch { /* none: names stay */ } return m; };
const T = { world: text('F_TEXT_WORLD_NAME'), area: text('F_TEXT_AREA_NAME'), dungeon: text('F_TEXT_DUNGEON_NAME'), mission: text('F_TEXT_MISSION'), act: text('F_TEXT_CHALLENGE_NAME') };
const actIds = new Map();
for (const l of fs.readFileSync(path.join(CACHE, 'offline', 'text', 'F_CHALLENGE_MST.ndjson'), 'utf8').split('\n')) { if (!l.trim()) continue; const r = JSON.parse(l); actIds.set(r.qo3PECw6, [...(actIds.get(r.qo3PECw6) || []), r.V36ygRYs]); }
const eng = (a, b) => (a && CJK.test(a) && b && !CJK.test(b) ? b : a);
function clean(s) {
  return String(s).replace(/<!--[\s\S]*?-->/g, '').replace(/<p>|<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
    .replace(/\{\{(?:Item|Ability|Equip|Materia|Unit)\|([^}|]+)[^}]*\}\}/gi, '$1').replace(/\{\{Gil\|([^}|]+)\}\}/gi, '$1 Gil').replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, '').replace(/\[\[:?(?:[^\]|]+)\|([^\]]+)\]\]/g, '$1').replace(/\[\[#?([^\]]+)\]\]/g, '$1').replace(/'''?/g, '').replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ').replace(/\s+([.,])/g, '$1').trim();
}

/* ---------- each recipe: its number, the thing it makes ---------- */
const PRE = { 20: 'i', 21: 'e', 22: 'm' };
const keyFor = typed => { const [t, id] = String(typed).split(':'); return [`${PRE[t] || 'i'}${id}`, `i${id}`, `e${id}`, `m${id}`].find(k => rows[k]) || null; };
const all = new Map(); // recipe number -> { r, s, out }
for (const s of ['gl', 'jp']) for (const [id, r] of Object.entries(D[s].recipes)) { if (all.has(id)) continue; const out = keyFor(r.item); if (out) all.set(id, { id, r, s, out, how: [], eo: [] }); }
const byOut = new Map();
for (const x of all.values()) byOut.set(x.out, [...(byOut.get(x.out) || []), x]);
// the wiki names the thing a recipe makes: the recipe's own name ("Forgotten Edge+") first, then the item's
const byName = new Map();
const put = (n, x) => { const k = String(n || '').toLowerCase().trim(); if (k) byName.set(k, [...(byName.get(k) || []), x]); };
for (const x of all.values()) { put(x.r.name, x); if (String(rows[x.out][0]).toLowerCase() !== String(x.r.name).toLowerCase()) put(rows[x.out][0], x); }
const madeBy = (name, ability) => {
  const l = byName.get(clean(name).toLowerCase()) || byName.get(clean(name).replace(/ \((?:FFBE|ability|materia|item)\)$/i, '').toLowerCase()) || [];
  const fit = l.filter(x => (x.out[0] === 'm') === !!ability);
  return ability == null ? l : fit.length ? fit : l;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const add = (x, row, side = 'how') => { if (x && !x[side].some(y => same(y, row))) x[side].push(row); };

/* ---------- shops and quest rewards: the game's own tables, by recipe number ---------- */
const curBy = new Map(); // a currency without a number is known by name
for (const [k, r] of Object.entries(rows)) { const n = String(r[0]).toLowerCase(); if ((k[0] === 'i' || k[0] === 's') && (!curBy.has(n) || k[0] === 's')) curBy.set(n, k); }
const lost = { shop: new Set(), names: new Set() };
for (const s of ['gl', 'jp']) for (const [shop, list] of Object.entries(D[s].currency_exchange)) {
  if (s === 'jp' && D.gl.currency_exchange[shop]) continue;
  for (const e of list) {
    if (e.reward_type !== 'RECIPE') continue;
    const x = all.get(String(e.reward_id));
    if (!x) continue;
    const code = Buffer.from(shop).toString('base64url').slice(0, 40);
    const key = [`i${shop}`, `s${code}`, `sj${code}`].find(k => rows[k]) || curBy.get(shop.toLowerCase());
    if (!key) { lost.shop.add(shop); continue; }
    add(x, { k: 'shop', shop: key, shopName: rows[key][0], price: e.price, amount: e.amount || 1, server: s.toUpperCase() });
  }
}
for (const s of ['gl', 'jp']) for (const [mid, m] of Object.entries(D[s].missions)) {
  if (s === 'jp' && D.gl.missions[mid]) continue;
  const give = (rw, act) => {
    if (!Array.isArray(rw) || rw[0] !== 'RECIPE') return;
    const x = all.get(String(rw[1])), d = D[s].dungeons[m.dungeon_id], w = d && D[s].worlds[d.world_id], reg = w?.regions?.[d.region_id], sub = reg?.subregions?.[d.subregion_id];
    if (!x) return;
    const names = d ? [eng(reg?.names?.[0], T.area.get(String(d.region_id)) || T.world.get(String(d.world_id))), eng(sub?.names?.[0], T.area.get(String(d.subregion_id))), eng(d.names?.[0], T.dungeon.get(String(m.dungeon_id)))].filter(Boolean) : [];
    add(x, { k: 'quest', quest: eng(m.name, T.mission.get(String(mid))), where: names.filter((n, i) => n !== names[i - 1]).join(' › '), act, cost: m.cost ? `${m.cost} ${m.cost_type === 'NRG' ? 'energy' : m.cost_type}` : null,
      ev: names.map(eventOf).find(Boolean) || null, server: s.toUpperCase() });
  };
  (m.rewards || []).forEach(rw => give(rw, null));
  (m.challenges || []).forEach((c, i) => give(c.reward, eng(c.string, T.act.get(String(actIds.get(String(mid))?.[i] || '')))));
}

/* ---------- towns, chests, stores, the vault, trophies, the Colosseum: the wiki's place pages ---------- */
const HEAD = /^(=+)\s*(.*?)\s*\1\s*$/;
const named = [...Object.entries(places)].filter(([, w]) => !/^#redirect/i.test(w));
const isPlace = w => /\{\{(?:Town Infobox|Exploration Dungeon)/i.test(w) || /! colspan="?\d"? \| Treasure Chests/i.test(w);
const placeName = t => t.replace(/\s*[-/]\s*Exploration$/, '');
const itemIn = c => { const m = c.match(/\{\{(Item|Ability)\|([^}|]+)[^}]*\}\}(\+\d*)?/i); if (m) return [m[2] + (m[3] || ''), /ability/i.test(m[1])]; const l = c.match(/\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/); return l ? [l[2] || l[1], null] : null; };
for (const [title, w] of named) if (isPlace(w)) {
  const place = placeName(title);
  // town quests: {{Quest Infobox}} under a heading with the quest's name
  const parts = w.split(/^(?====?[^=])/m);
  for (const p of parts) {
    const box = p.match(/\{\{Quest Infobox([\s\S]*?)\n\}\}/);
    if (!box) continue;
    const quest = clean(p.match(HEAD.source.replace('$', '')) ? p.split('\n')[0].replace(/=/g, '') : ''), F = {};
    const marks = [...box[1].matchAll(/\n\|\s*([a-z0-9-]+)\s*=/gi)];
    marks.forEach((m, i) => { F[m[1].toLowerCase()] = box[1].slice(m.index + m[0].length, marks[i + 1]?.index); });
    const got = Object.keys(F).filter(k => /^reward/.test(k)).flatMap(k => F[k].split(/<br\s*\/?>|\n/)).filter(l => /recipe/i.test(l));
    const steps = [];
    for (let i = 1; F[`objective-${i}`] || F[`guide-${i}`]; i++) steps.push([clean(F[`objective-${i}`] || ''), clean(F[`guide-${i}`] || '')].filter(Boolean));
    for (const g of got) {
      const it = itemIn(g), xs = it ? madeBy(...it) : [];
      if (!xs.length && it) lost.names.add(`${title}: ${it[0]}`);
      xs.forEach(x => add(x, { k: 'town', quest, place, before: clean(F.prerequisite || '') || null, steps }));
    }
  }
  // chests: a table with a heading row for each kind of chest
  let box = null, store = null;
  for (const line of w.split('\n')) {
    const h = line.match(/^!\s*colspan="?\d+"?\s*\|\s*(.*)$/);
    if (h) { const n = clean(h[1]); box = /chest/i.test(n) ? (/silver/i.test(n) ? 'silver' : 'chest') : null; store = /shop|store|smith|armorer/i.test(n) ? n : null; continue; }
    if (/^==/.test(line)) { box = null; store = null; }
    const mode = store && line.match(/^\{\{:([^}|]+)\|mode=recipe\}\}/), sold = store && line.match(/^\|\s*Recipe for (\[\[[^\]]+\]\]).*?(?:\{\{Gil\|([\d,]+)\}\})/i);
    if (mode || sold) {
      const it = mode ? mode[1].trim() : itemIn(sold[1])[0], cost = sold ? sold[2] : pages[it]?.match(/\n\|\s*buy_rec\s*=\s*([\d,]+)/)?.[1];
      const xs = madeBy(it, null);
      if (!xs.length) lost.names.add(`${title}: ${it}`);
      xs.forEach(x => add(x, { k: 'store', place, store, gil: cost ? +cost.replace(/,/g, '') : null }));
      continue;
    }
    if (!box || !/^\|/.test(line) || !/- recipe/i.test(line) || /Earth Key|Gale Key|Flamering Key|Aurora Key|Black Key/.test(line)) continue;
    const cells = line.replace(/^\|\s*/, '').split('||').map(c => c.trim()), at = cells.findIndex(c => /- recipe/i.test(c)), it = itemIn(cells[at]);
    const xs = it ? madeBy(...it) : [];
    if (!xs.length) lost.names.add(`${title}: ${it?.[0]}`);
    xs.forEach(x => add(x, { k: 'chest', place, box, note: clean(cells.slice(at + 1).join(' ')) || null }));
  }
}
let key = null, vaultAt = null;
for (const line of (places.Vault || '').split('\n')) {
  const h = line.match(/^==\s*([^=]+?)\s*==/);
  if (h) { key = h[1]; vaultAt = null; }
  const v = line.match(/The vault for .*? is in (\[\[[^\]]+\]\])/i); if (v) vaultAt = clean(v[1]);
  if (!key || !/^\|/.test(line) || !/recipe/i.test(line)) continue;
  const c = line.replace(/^\|\s*/, '').split('||').map(z => z.trim()), it = itemIn(c[1] || '');
  if (it) madeBy(...it).forEach(x => add(x, { k: 'vault', key, no: clean(c[0]), place: placeName(clean(c[2] || '')), at: vaultAt }));
}
for (const line of (places.Trophies || '').split('\n')) {
  const m = line.match(/Recipe for (\[\[[^\]]+\]\]).*?Total of (\d+) trophies/i);
  if (m) madeBy(itemIn(m[1])[0], null).forEach(x => add(x, { k: 'trophy', n: +m[2] }));
}
for (const line of (places.Colosseum || '').split('\n')) {
  if (!/^\|/.test(line) || !/Recipe for/.test(line)) continue;
  const c = line.replace(/^\|\s*/, '').split('||').map(z => z.trim()), at = c.findIndex(z => /Recipe for/.test(z)), it = itemIn(c[at]);
  if (it) madeBy(it[0], null).forEach(x => add(x, { k: 'arena', rank: clean(c[0]), boss: clean(c[at - 1].replace(/^[^|]*align[^|]*\|/, '').replace(/<br\s*\/?>/g, ', ')) }));
}

/* ---------- expeditions, and the events the game or the wiki names ---------- */
for (const e of read(path.join(DATA, 'expeditions.json')).list) if (e.reward?.type === 'RECIPE') (byOut.get(e.reward.item) || []).filter(x => (x.r.source || '').includes('Expedition') || byOut.get(e.reward.item).length === 1).forEach(x => add(x, { k: 'exped', name: e.name, rank: e.rank }));
const shopIdx = read(path.join(DATA, 'shops.json')), shopEvent = Object.fromEntries(Object.entries(shopIdx.rows).map(([k, r]) => [k, r[shopIdx.fields.indexOf('event')]]));
const built = new Map([...byOut.keys()].map(k => [k, read(path.join(DATA, 'items', `${k}.json`))]));
for (const [k, list] of byOut) {
  const j = built.get(k), w = pages[String(list[0].r.name)] || pages[j.name];
  for (const x of list) {
    const own = pages[x.r.name], src = own ? recipeField(own) : list.length === 1 && w ? recipeField(w) : '';
    const said = src.split(/\n|<br\s*\/?>/).filter(l => /Event\]\]|Trial\]\]/.test(l)).flatMap(l => [...l.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g)].slice(1).map(m => (eventOf(m[1]) ? m[1] : m[2] || m[1])));
    const game = String(x.r.source || '').split('<br>').map(l => l.trim().replace(/^[「｢]|[」｣]$/g, ''));
    // the wiki names the exact edition ("Dark Visions - The Advent of Chaos 16"), the game only the series: the wiki's first,
    // the game's own words where the wiki has none. An event whose shop is already listed is on that shop's card.
    const inShop = new Set(x.how.filter(h => h.k === 'shop').map(h => shopEvent[h.shop]).filter(Boolean));
    const evs = [said, game].map(l => [...new Set(l.map(eventOf).filter(Boolean))]).find(l => l.length) || [];
    for (const ev of evs) if (!inShop.has(ev) && !x.how.some(h => h.ev === ev)) add(x, { k: 'event', ev });
  }
}

/* ---------- Exvius Offline: its events and shops list the recipes they give, by the thing they make ---------- */
const OFF = path.join(DATA, 'offline');
const nameOf = n => String(n).replace(/^Recipe: /, '').toLowerCase();
const mine = row => { const l = byOut.get(row.id) || []; const exact = l.filter(x => nameOf(x.r.name) === nameOf(row.name)); return exact.length ? exact : l.length === 1 ? l : []; };
const rewards = (v, f) => { if (Array.isArray(v)) v.forEach(z => rewards(z, f)); else if (v && typeof v === 'object') { if (v.k === 'r' && v.id) f(v); for (const z of Object.values(v)) rewards(z, f); } };
for (const e of read(path.join(OFF, 'events.json')).events) { const f = path.join(OFF, 'events', `${e.area}.json`); if (fs.existsSync(f)) rewards(read(f), row => mine(row).forEach(x => add(x, { k: 'event', area: String(e.area), ev: e.key || null, name: e.name }, 'eo'))); }
for (const f of fs.readdirSync(path.join(OFF, 'shops'))) { const j = read(path.join(OFF, 'shops', f)); rewards(j, row => mine(row).forEach(x => add(x, { k: 'shop', slug: f.replace(/\.json$/, ''), name: j.name }, 'eo'))); }

// the Clash of Wills gear: the wiki's price list of the Xenostone Shard Exchange (the datamine has no table of it)
{
  const SHARD = 'i1209001426', price = [];
  for (const row of (places['Xenostone Shard Exchange'] || '').split(/\n\|-/)) {
    const cost = row.match(/\{\{Currency\|Xenostone Shard\|([\d,]+)\}\}/), star = row.match(/^\s*\|\s*(\d+)★/);
    if (cost && /recipe/i.test(row)) price.push({ star: star?.[1], names: [...row.matchAll(/\[\[([^\]|]+)\]\]|\{\{Item\|([^}|]+)\}\}/g)].map(m => (m[1] || m[2]).toLowerCase()), n: +cost[1].replace(/,/g, '') });
  }
  for (const x of all.values()) {
    const s = clean(x.r.source || '').toLowerCase();
    if (!/^a recipe to (enhance|revert) the .*of will/.test(s) || x.how.length) continue;
    const up = s.match(/→\s*(\d+)★/), names = s.match(/(?:\S+'s )?celestite \S+ of will\+*/g) || [], own = names.find(n => /'s /.test(n));
    const hit = up ? price.find(l => l.star === up[1] && l.names.length === 1 && l.names[0].replace(/\++$/, '') === names[0].replace(/\++$/, '')) : price.filter(l => own && l.names.includes(own)).sort((a, b) => a.n - b.n)[0];
    if (rows[SHARD]) add(x, { k: 'shop', shop: SHARD, shopName: rows[SHARD][0], price: hit?.n ?? null, amount: 1, server: 'GL' });
  }
}

/* ---------- a row must agree with the game's own words for that recipe ---------- */
const PLACE = { town: /Mission Reward|Quest|クエスト/i, store: /Shop|Store|smith|Armorer|屋/i, chest: /Chest|Treasure|宝箱/i, vault: /Vault|Key|Chest|宝|金庫/i, trophy: /Troph|勲章/i, arena: /Colosseum|闘技/i, exped: /Expedition|遠征|探索/i };
const odd = [];
for (const x of all.values()) x.how = x.how.filter(h => { const ok = !PLACE[h.k] || !x.r.source || PLACE[h.k].test(x.r.source); if (!ok) odd.push(`${x.r.name}: ${h.k} ${h.place || ''} ≠ ${x.r.source}`); return ok; });

/* ---------- write: a recipe row on a page is found by what it makes, its materials and its time ---------- */
const sign = (time, mats) => `${time}|${mats.sort().join(',')}`;
const ORDER = ['town', 'store', 'chest', 'vault', 'trophy', 'arena', 'exped', 'quest', 'shop', 'event', 'text'];
const count = { recipes: 0, linked: 0, text: 0, none: 0, eo: 0 }, kinds = {}, left = {};
let files = 0;
for (const [k, list] of byOut) {
  const j = built.get(k), before = JSON.stringify(j), rs = j.get?.recipes || [], free = [...list];
  for (const r of rs) {
    const s = sign(r.time, r.mats.map(m => `${m.key ? m.key.slice(1) : String(m.name).split(':').pop()}×${m.n}`));
    let at = free.findIndex(x => sign(x.r.time, Object.entries(x.r.mats || {}).map(([t, n]) => `${t.split(':').pop()}×${n}`)) === s && (!r.id || r.id === x.id));
    if (at < 0) { count.none++; continue; }
    const x = free.splice(at, 1)[0], how = [...x.how].sort((a, b) => ORDER.indexOf(a.k) - ORDER.indexOf(b.k));
    // a Japan-only recipe: the English we show for its source names the event
    if (!how.length) for (const m of String(r.from || '').matchAll(/"([^"]+)"/g)) { const ev = eventOf(m[1]); if (ev && !how.some(h => h.ev === ev)) how.push({ k: 'event', ev }); }
    if (!how.length && /^Expedition/i.test(r.from || '')) how.push({ k: 'exped', name: null });
    if (!how.length && r.from) { how.push({ k: 'text', text: r.from }); count.text++; left[r.from] = (left[r.from] || 0) + 1; } else if (how.length) count.linked++;
    count.recipes++; how.forEach(h => { kinds[h.k] = (kinds[h.k] || 0) + 1; });
    r.id = x.id; r.how = how;
    const own = pages[x.r.name], fee = (own || (list.length === 1 ? pages[j.name] : null))?.match(/\n\|\s*rec_gil\s*=\s*([\d,]+)/)?.[1];
    if (fee) r.fee = +fee.replace(/,/g, ''); else delete r.fee;
    if (x.eo.length) { r.eo = x.eo; count.eo++; } else delete r.eo;
  }
  if (JSON.stringify(j) !== before) { files++; if (!dry) fs.writeFileSync(path.join(DATA, 'items', `${k}.json`), JSON.stringify(j)); }
}
console.log(`${dry ? 'would write' : 'wrote'} ${files} item files`, count, kinds);
if (process.argv.includes('list') || dry) console.log('shops without a page', [...lost.shop].join(', '), '\nnames not matched', [...lost.names].join(' | '), '\ndisagree\n' + odd.join('\n'), '\nonly text:\n' + Object.entries(left).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${n} ${t}`).join('\n'));
