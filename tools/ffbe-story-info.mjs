// ffbe-story-info.mjs: what the story tracker tells about a place and a mission when it is opened (site/app/story.js).
//
//   node tools/ffbe-story-info.mjs wiki     downloads the wiki pages of the story's towns and dungeons (tools/cache/wiki/places-more.json),
//                                           the addresses of their marked maps (map-images.json) and the new pictures (wiki-maps/)
//   node tools/ffbe-story-info.mjs build    writes site/games/ffbe/data/story-places.json and story-missions.json
//
// Runs after ffbe-story.mjs. Towns: the game's own description (English, Japanese) and shops with their stock; the price of a thing is
// the game's, the price of a recipe the wiki's. Marked maps (chests, quests, enemies) and gathering points are the wiki's. Missions:
// energy, battles, challenges and rewards from the datamine; bosses, enemies and drops from the wiki.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), CACHE = path.join(ROOT, 'tools', 'cache'), SRC = path.join(CACHE, 'offline', 'story'), WIKI = path.join(CACHE, 'wiki');
const J = f => JSON.parse(fs.readFileSync(f, 'utf8')), has = f => fs.existsSync(f);
const S = J(path.join(DATA, 'story.json')), C = J(path.join(DATA, 'campaign.json'));
const dungeons = C.worlds.flatMap(w => w.regions.flatMap(r => r.subs.flatMap(x => x.d.map(d => ({ id: d[0], n: d[1], ms: d[2] })))));
const main = J(path.join(WIKI, 'places.json')), MORE = path.join(WIKI, 'places-more.json'), IMG = path.join(WIKI, 'map-images.json'), more = has(MORE) ? J(MORE) : {};
const page = n => main[n] || more[n]?.w || '', exploration = n => page(`${n} - Exploration`) || page(`${n}/Exploration`);
const MAPS = /\[\[File:((?:Treasure Map|Quest Map|Map|Encounter Map)[^\]|]*)/g;
const mapsIn = w => [...w.matchAll(MAPS)].map(m => m[1].trim());

if (process.argv[2] === 'wiki') {
  const api = async q => { const r = await fetch('https://exvius.fandom.com/api.php?' + new URLSearchParams({ action: 'query', format: 'json', ...q }), { headers: { 'User-Agent': 'ffbe-companion-build/1.0' } }); if (!r.ok) throw new Error(`wiki ${r.status}`); await new Promise(s => setTimeout(s, 250)); return (await r.json()).query; };
  const want = [...new Set([...Object.values(S.towns).map(t => t.n), ...dungeons.flatMap(d => [d.n, `${d.n} - Exploration`])])].filter(n => !(n in main) && !/[\[\]|#{}぀-ヿ㐀-鿿]/.test(n)), out = {};
  for (let i = 0; i < want.length; i += 40) {
    const part = want.slice(i, i + 40), q = await api({ prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: part.join('|') });
    const to = new Map([...(q.normalized || []), ...(q.redirects || [])].map(x => [x.from, x.to])), by = new Map(Object.values(q.pages).map(p => [p.title, p]));
    for (const n of part) { let t = n; for (let k = 0; k < 3 && to.has(t); k++) t = to.get(t); const p = by.get(t); if (p?.revisions) out[n] = { t, w: p.revisions[0].slots.main['*'] }; }
  }
  fs.writeFileSync(MORE, JSON.stringify(out));
  const at = n => main[n] || out[n]?.w || '', names = [...new Set([...Object.values(S.towns).map(t => t.n), ...dungeons.flatMap(d => [d.n, `${d.n} - Exploration`, `${d.n}/Exploration`])].flatMap(n => mapsIn(at(n))))], pics = {};
  for (let i = 0; i < names.length; i += 50) {
    const q = await api({ prop: 'imageinfo', iiprop: 'url|size', titles: names.slice(i, i + 50).map(n => 'File:' + n).join('|') });
    const to = new Map((q.normalized || []).map(x => [x.from, x.to])), by = new Map(Object.values(q.pages).map(p => [p.title, p]));
    for (const n of names.slice(i, i + 50)) { const p = by.get(to.get('File:' + n) || 'File:' + n); if (p?.imageinfo) pics[n] = { url: p.imageinfo[0].url, w: p.imageinfo[0].width, h: p.imageinfo[0].height }; }
  }
  fs.writeFileSync(IMG, JSON.stringify(pics));
  const dir = path.join(WIKI, 'wiki-maps'); fs.mkdirSync(dir, { recursive: true }); let got = 0;
  const todo = Object.entries(pics).filter(([n]) => !has(path.join(dir, n.replace(/[^\w.-]+/g, '-'))));
  const work = async () => { for (let x; (x = todo.shift());) { const r = await fetch(x[1].url, { headers: { 'User-Agent': 'ffbe-companion-build/1.0' } }); if (r.ok) { fs.writeFileSync(path.join(dir, x[0].replace(/[^\w.-]+/g, '-')), Buffer.from(await r.arrayBuffer())); got++; } } };
  await Promise.all([work(), work(), work()]);
  console.log('pages', Object.keys(out).length, 'of', want.length, '· maps', Object.keys(pics).length, 'of', names.length, '·', got, 'pictures fetched');
  process.exit(0);
}

const nd = f => fs.readFileSync(path.join(SRC, `${f}.ndjson`), 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l));
const items = J(path.join(DATA, 'items.json')).rows, dm = f => ({ ...J(path.join(CACHE, 'datamine', 'jp', `${f}.json`)), ...J(path.join(CACHE, 'datamine', 'gl', `${f}.json`)) });
const recipes = dm('recipes'), DM = { 20: dm('items'), 21: dm('equipment'), 22: dm('materia') }, K = { 20: 'i', 21: 'e', 22: 'm' };
const wikiPages = J(path.join(WIKI, 'pages.json')), units = J(path.join(DATA, 'units.json')).rows;
const num = s => +String(s).replace(/,/g, '') || 0;
const thing = (kind, id) => { const k = K[kind] + id; return items[k] ? [k, items[k][0]] : [null, DM[kind]?.[id]?.name || '']; };
// [page key or null, name without a page, 1 for its recipe, gil or 0]
const listed = new Map(); // "Recipe for [[Potion]] ... {{Gil|30}}" in a town's shop table, for recipes whose own page has no price
for (const w of [...Object.values(main), ...Object.values(more).map(x => x.w)]) for (const m of String(w).matchAll(/Recipe for \[\[([^\]|]+)[^\n]*?\{\{Gil\|([\d,]+)/g)) if (!listed.has(m[1])) listed.set(m[1], num(m[2]));
const goods = (kind, id) => {
  if (K[kind]) { const [k, n] = thing(kind, id); return k || n ? [k, k ? '' : n, 0, DM[kind]?.[id]?.price_buy || 0] : null; }
  if (kind !== '60') return null;
  const r = recipes[id], [a, b] = String(r?.item || '').split(':'), t = K[a] ? thing(a, b) : [null, r?.name || '']; if (!t[0] && !t[1]) return null;
  return [t[0], t[0] ? '' : t[1], 1, num(/\n\s*\|\s*buy_rec\s*=\s*([\d,]+)/.exec(wikiPages[r.name] || wikiPages[t[1]] || '')?.[1]) || listed.get(r.name) || 0];
};

/* ---------- places ---------- */
const imgs = has(IMG) ? J(IMG) : {}, OUT = path.join(ROOT, 'site', 'games', 'ffbe', 'assets', 'maps', 'wiki');
const file = n => n.replace(/\.\w+$/, '').replace(/[^\w-]+/g, '-').replace(/-+$/, '').toLowerCase() + '.webp';
const LABEL = { 'Treasure Map': 'c', Map: 'c', 'Quest Map': 'q', 'Encounter Map': 'e' }, used = {};
const maps = w => [...new Set(mapsIn(w))].filter(n => imgs[n]).map(n => { used[n] = file(n); return [LABEL[/^(Treasure Map|Quest Map|Encounter Map|Map)/.exec(n)[1]], file(n), imgs[n].w, imgs[n].h]; }).filter(m => has(path.join(OUT, m[1])) || process.argv[3] === 'names');
const nameKey = new Map(); for (const [k, r] of Object.entries(items)) if (k[0] === 'i' && !nameKey.has(r[0].toLowerCase())) nameKey.set(r[0].toLowerCase(), k);
const links = s => [...String(s || '').matchAll(/\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]/g)].map(m => m[1].trim());
const gather = w => { const body = /Collection Points\s*([\s\S]*?)(?:\n\|\}|\n==)/.exec(w)?.[1] || ''; return [...new Set(links(body))].filter(n => !/^(File|Category):/.test(n)).map(n => [nameKey.get(n.toLowerCase()) || null, nameKey.has(n.toLowerCase()) ? '' : n]); };
const en = new Map(nd('F_TEXT_TOWN_EXPLAIN').map(r => [r.key.split('_').pop(), (r.v || [])[0] || ''])), ja = new Map(nd('F_TOWN_EXPLAIN_MST').map(r => [String(r.Gh92V3Tx), r.VC9F3eJn || '']));
const storeName = new Map(nd('F_TEXT_TOWN_STORE').filter(r => /STORE_NAME/.test(r.key)).map(r => [r.key.split('_').pop(), r.v[0]])), stock = new Map(), stores = new Map();
for (const x of nd('F_STORE_ITEM_MST')) { if (!stock.has(x.Z20mNDvL)) stock.set(x.Z20mNDvL, []); stock.get(x.Z20mNDvL).push([x.YWF08vZS, x['6uIYE15X']]); }
const CRAFT = { 1: 'Forge', 2: 'Abilities', 3: 'Synthesis' };
for (const s of nd('F_TOWN_STORE_MST')) { // kind 1 sells, kind 2 crafts; the rest are the exchange counters of events
  if (!['1', '2'].includes(s.kaG4xf3I) || (s.juA0Z4m7 && s.juA0Z4m7 !== '0')) continue;
  const l = (stock.get(s.Z20mNDvL) || []).map(x => goods(...x)).filter(Boolean); if (s.kaG4xf3I === '1' && !l.length) continue;
  const n = storeName.get(s.Z20mNDvL); if (!stores.has(s.Gh92V3Tx)) stores.set(s.Gh92V3Tx, []); stores.get(s.Gh92V3Tx).push([n && n !== 'null' ? n : CRAFT[s.ChNp40MG] || s.G4L0YIB2, s.kaG4xf3I === '2' ? 0 : l]);
}
const TOWN = J(path.join(ROOT, 'tools', 'town-texts.json')).towns;
const P = {}, put = (k, o) => { for (const x in o) if (!o[x] || (Array.isArray(o[x]) && !o[x].length)) delete o[x]; if (Object.keys(o).length) P[k] = o; };
const clean = s => (s && s !== 'null' ? s.replace(/<br\s*\/?>/g, ' ').replace(/\s+/g, ' ').trim() : '');
for (const [id, t] of Object.entries(S.towns)) { const w = page(t.n), town = /\{\{Town Infobox/.test(w); put('t' + id, { d: clean(en.get(id)), ja: clean(ja.get(id)), es: TOWN[id]?.es, id: TOWN[id]?.id, sh: stores.get(id), mp: town || /Map-/.test(w) ? maps(w) : [], w: town ? 1 : 0 }); }
for (const d of dungeons) { const w = exploration(d.n), own = /\{\{Dungeon Infobox/.test(page(d.n)) ? page(d.n) : ''; put('d' + d.id, { mp: maps(w + '\n' + own), ga: gather(w), w: w || own ? 1 : 0 }); }
if (process.argv[3] === 'names') { fs.writeFileSync(path.join(WIKI, 'wiki-maps.json'), JSON.stringify(Object.fromEntries(Object.entries(used).map(([n, f]) => [n.replace(/[^\w.-]+/g, '-'), f])))); console.log('names of', Object.keys(used).length, 'maps'); process.exit(0); }

/* ---------- missions ---------- */
const M = {}, texts = [], tid = new Map(), T = s => { if (!tid.has(s)) { tid.set(s, texts.length); texts.push(s); } return tid.get(s); };
const missions = dm('missions'), KIND = { ITEM: 20, EQUIP: 21, MATERIA: 22 };
const reward = r => { const [k, id, n = 1] = r || []; if (k === 'LAPIS') return [null, n, 'Lapis']; if (k === 'GIL') return [null, n, 'Gil']; if (k === 'UNIT') return [units[id] ? 'u' + id : null, n, units[id]?.[0] || 'Unit']; if (k === 'RECIPE') { const g = goods('60', String(id)); return g ? [g[0], n, g[1], 1] : null; } if (!KIND[k]) return null; const [key, name] = thing(KIND[k], id); return key || name ? [key, n, key ? '' : name] : null; };
const foes = new Map(); for (const [id, r] of Object.entries(J(path.join(DATA, 'bestiary.json')).rows)) { const k = r[0].toLowerCase(); foes.set(k, foes.has(k) ? null : id); } // two of one name: no link
const foe = n => [foes.get(n.replace(/ \((?:Monster|Boss|Esper)\)$/, '').toLowerCase()) || null, n.replace(/ \((?:Monster|Boss|Esper)\)$/, '')];
const boxes = new Map(); // mission name -> the wiki's battle box
const low = s => String(s).toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9]+/g, ' ').trim();
const fields = b => { const f = {}; for (const x of b.matchAll(/\n\|\s*([a-z-]+\d*)\s*=([\s\S]*?)(?=\n\|\s*[a-z-]+\d*\s*=|$)/g)) f[x[1]] = x[2].trim(); return f; };
const read = (d, w, name) => { const m = /\{\{Battle Infobox([\s\S]*?)\n\}\}/.exec(w); if (m) boxes.set(`${d}|${low(name)}`, fields(m[1])); };
for (const d of dungeons) { const w = page(d.n); for (const part of w.split(/\n(?===[^=])/)) { const h = /^==\s*([^=]+?)\s*==/.exec(part); if (h) read(d.id, part, h[1]); } read(d.id, exploration(d.n), `${d.n} - Exploration`); }
let wikiN = 0, gameN = 0;
// who you fight and what they carry: the game's own tables (written by eo-detail.mjs), then what only the wiki names
const FOES = has(path.join(ROOT, 'tools/cache/offline/mission-foes.json')) ? J(path.join(ROOT, 'tools/cache/offline/mission-foes.json')) : { M: [], R: [], m: {} };
const rowsOf = J(path.join(DATA, 'bestiary.json')).rows, ft = [], fAt = new Map(), dt = [], dAt = new Map(), plain = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const put1 = (t, at, row) => { const k = JSON.stringify(row); if (!at.has(k)) { at.set(k, t.length); t.push(row); } return at.get(k); };
const foeRow = ([name, lv, hp, , , res, sp], boss) => { const r = [rowsOf[sp] ? sp : null, name, lv || 0, boss ? hp || 0 : 0, boss ? Object.keys(res || {}).filter(e => res[e] < 0) : []]; while (r.length > 2 && (!r.at(-1) || !r.at(-1).length && typeof r.at(-1) === 'object')) r.pop(); return r; };
const fightOf = (id, w) => {
  const g = FOES.m[id], rows = (g?.[0] || []).map(i => FOES.M[i]).filter(r => !/[\u3040-\u9fff]/.test(r[0])), had = new Set(rows.map(r => plain(r[0]))), o = {};
  if (rows.length) gameN++;
  const named = new Set(links(w.boss).map(n => plain(foe(n)[1]))), lead = r => !!r[3] || named.has(plain(r[0])); // the wiki knows a few bosses the tables do not mark
  const pick = (boss, wiki) => [...new Set([...rows.filter(r => lead(r) === boss).map(r => put1(ft, fAt, foeRow(r, boss))), ...links(wiki).map(foe).filter(([k, n]) => !had.has(plain(n))).map(([k, n]) => put1(ft, fAt, [k, n]))])];
  o.bo = pick(true, w.boss); o.mo = pick(false, w.monster);
  const item = r => (items[r.id] ? put1(dt, dAt, [r.id]) : units[String(r.id).replace(/^u/, '')] ? put1(dt, dAt, ['u' + String(r.id).replace(/^u/, ''), r.name]) : put1(dt, dAt, [null, r.name])), of = how => [...new Set((g?.[1] || []).filter(l => how.includes(l[1])).sort((a, b) => [b[3]].flat().at(-1) - [a[3]].flat().at(-1)).map(l => item(FOES.R[l[0]])))];
  o.dr = [...new Set([...of('dru'), ...links(w.drop).map(n => { const k = nameKey.get(n.toLowerCase()); return put1(dt, dAt, k ? [k] : [null, n]); })])]; o.st = of('sS').filter(i => !o.dr.includes(i));
  return o;
};
for (const d of dungeons) for (const [id, name] of d.ms) {
  const m = missions[id]; if (!m) continue;
  const w = boxes.get(`${d.id}|${low(name)}`) || {}; if (w.monster || w.boss) wikiN++;
  const o = { e: m.cost_type === 'NRG' ? m.cost : 0, b: m.wave_count, x: m.exp, g: m.gil,
    c: (m.challenges || []).map(c => [T(/[぀-ヿ㐀-鿿]/.test(c.string) ? (c.parsed || []).join(', ') || c.string : c.string), reward(c.reward)]), r: (m.rewards || []).map(reward).filter(Boolean),
    ...fightOf(id, w) };
  for (const k in o) if (!o[k] || (Array.isArray(o[k]) && !o[k].length)) delete o[k];
  if (Object.keys(o).length) M[id] = o;
}
// the Colosseum: who stands in each round, and its boss (the offline app's own file; rounds from D up were put back together from the wiki)
const pinned = path.join(ROOT, 'tools/cache/offline', J(path.join(ROOT, 'tools/exvius-offline.json')).commit.slice(0, 12)), CO = {};
{ const f = n => path.join(pinned, `source__server__${n}.json`), E8 = ['fire', 'ice', 'lightning', 'water', 'wind', 'earth', 'light', 'dark'];
  const own = has(f('colosseum_names')) ? J(f('colosseum_names')) : {}, names = { ...(has(f('battle_names')) ? J(f('battle_names')).monster || {} : {}), ...own };
  const who = (groups, boss) => { const seen = new Map(); for (const { bundle: b } of groups || []) { const sp = new Map((b.wbet57nF || []).map(r => [r.xqartN26, r.V9j8wJcC])), part = new Map((b.bV34YIJQ || []).map(r => [r.xqartN26, r]));
      const slots = b.Bi6hVv34 || [], lead = s => s['3t7pZM5V'] !== '0', all = !slots.some(lead); // no one marked: the whole group is the boss fight
      for (const s of slots) { const id = s.xqartN26, r = part.get(id) || {}, k = sp.get(id), name = names[id] || rowsOf[k]?.[0]; if (!name || /[\u3040-\u9fff]/.test(name)) continue; const big = boss && (all || lead(s)), res = {}; String(r.hn42BL3Q || '').split(',').slice(0, 8).forEach((v, i) => { if (+v) res[E8[i]] = +v; }); const key = name + big; if (!seen.has(key)) seen.set(key, [big, foeRow([name, +r['7wV3QZ80'] || 0, +r.fh31sk7B || 0, 0, 0, res, k], big)]); } }
    return [...seen.values()]; };
  if (has(f('colosseum_encounters'))) for (const [id, r] of Object.entries(J(f('colosseum_encounters')).rounds)) { const B = who(r.boss, true), N = who(r.normal, false), at = x => put1(ft, fAt, x), o = { bo: B.filter(x => x[0]).map(x => at(x[1])), wi: B.filter(x => !x[0]).map(x => at(x[1])), mo: N.map(x => at(x[1])) }; for (const k in o) if (!o[k].length) delete o[k]; if (Object.keys(o).length) CO[id] = o; } }
// a challenge in the other languages: Japanese is the Japanese game's own text for the same mission (the commonest one, as a few missions
// differ between the versions); Spanish and Indonesian are put together from the few sentences there are, with the game's own names
// the two versions can ask different things in the same mission: a Japanese sentence counts only when it is of the same kind
const SAME = [[/limit burst$/, /^(?!Use)/, /ＬＢでフィニッシュ/], [/magic$/, /^Defeat/, /魔法でフィニッシュ/], [/an esper$/, /^Defeat/, /幻獣でフィニッシュ/], [/within \d+ turns/, /^Defeat/, /ターン以内/], [/^Use a limit burst$/, /./, /ＬＢを使用して/], [/^Use (?!a limit)/, /./, /使用して|使って|以上|回|唱え|設置/], [/^Evoke/, /./, /召喚/], [/^Deal/, /./, /属性/], [/in party/i, /./, /編成/], [/^Party of/, /./, /人|編成/], [/^No items \(/, /./, /鍵以外/], [/^No items$/, /./, /^アイテムを使用せず/], [/^No limit/, /./, /ＬＢを使用せず/], [/^No (?!items|limit|continues)/, /./, /せず/], [/^No continues/, /./, /コンティニュー/], [/KO'd/, /./, /戦闘不能/], [/^Complete/, /./, /^クエストをクリア$/], [/^Defeat/, /^(?!.*(with|using|within) )/, /倒して|撃破/]];
const same = (en, ja) => { const r = SAME.find(([a, b]) => a.test(en) && b.test(en)); return (r ? r[2].test(ja) : !/鍵以外|戦闘不能|コンティニュー|^クエストをクリア$/.test(ja)) && [...en.matchAll(/\d+/g)].every(n => ja.includes(n[0]) || ja.includes(String.fromCharCode(...[...n[0]].map(d => d.charCodeAt(0) + 0xfee0)))); };
const jm = J(path.join(CACHE, 'datamine', 'jp', 'missions.json')), votes = new Map();
for (const [id, o] of Object.entries(M)) (o.c || []).forEach((c, i) => { const s = jm[id]?.challenges?.[i]?.string; if (s && same(texts[c[0]], s)) { const v = votes.get(c[0]) || votes.set(c[0], new Map()).get(c[0]); v.set(s, (v.get(s) || 0) + 1); } });
const EL = { es: { fire: 'fuego', ice: 'hielo', lightning: 'rayo', water: 'agua', wind: 'viento', earth: 'tierra', light: 'luz', dark: 'oscuridad' }, id: { fire: 'api', ice: 'es', lightning: 'petir', water: 'air', wind: 'angin', earth: 'tanah', light: 'cahaya', dark: 'kegelapan' } };
const COLOR = { es: { black: 'negra', white: 'blanca', green: 'verde' }, id: { black: 'hitam', white: 'putih', green: 'hijau' } };
const FIXED = { // the sentence, Spanish, Indonesian ($1 $2: numbers)
  'Complete the quest': ['Completa la misión', 'Selesaikan quest'], "Clear without an ally being KO'd": ['Supera la misión sin que caiga ningún aliado', 'Selesaikan tanpa ada sekutu yang KO'], 'No continues': ['Sin continuar', 'Tanpa continue'], 'No items (except keys)': ['Sin objetos (salvo llaves)', 'Tanpa item (kecuali kunci)'],
  'No items': ['Sin objetos', 'Tanpa item'], 'No magic': ['Sin magia', 'Tanpa sihir'], 'No recovery magic': ['Sin magia curativa', 'Tanpa sihir pemulihan'], 'No limit bursts': ['Sin Estallidos Límite', 'Tanpa Limit Burst'], 'No espers': ['Sin espers', 'Tanpa esper'], 'No escapes': ['Sin huir', 'Tanpa kabur'], 'Set up a tent': ['Usa una tienda de lona', 'Pasang tenda'],
  'Use a limit burst': ['Usa un Estallido Límite', 'Gunakan Limit Burst'], 'Use an item': ['Usa un objeto', 'Gunakan item'], 'Use magic': ['Usa magia', 'Gunakan sihir'], 'Use an esper': ['Usa un esper', 'Gunakan esper'], 'Evoke an esper': ['Invoca a un esper', 'Panggil esper'], 'Defeat the enemy with a limit burst': ['Derrota al enemigo con un Estallido Límite', 'Kalahkan musuh dengan Limit Burst'], 'Defeat all shadow bahamuts and bahamut': ['Derrota a todos los Shadow Bahamut y a Bahamut', 'Kalahkan semua Shadow Bahamut dan Bahamut'] };
const RULES = [[/^Party of (\d+) or more( \(Companion included\))?$/, (m, l) => (l === 'es' ? `Grupo de ${m[1]} o más${m[2] ? ' (con el compañero)' : ''}` : `Party ${m[1]} unit atau lebih${m[2] ? ' (termasuk Companion)' : ''}`)], [/^Party of (\d+) or less( \(Companion included\))?$/, (m, l) => (l === 'es' ? `Grupo de ${m[1]} o menos${m[2] ? ' (con el compañero)' : ''}` : `Party ${m[1]} unit atau kurang${m[2] ? ' (termasuk Companion)' : ''}`)],
  [/^(.+) in party(?: \(Companion included\))?$/i, (m, l) => (l === 'es' ? `${N(m[1], l)} en el grupo` : `${N(m[1], l)} ada di party`) + (/Companion/.test(m[0]) ? (l === 'es' ? ' (con el compañero)' : ' (termasuk Companion)') : '')],
  [/^Use (\d+) or more limit bursts$/, (m, l) => (l === 'es' ? `Usa ${m[1]} o más Estallidos Límite` : `Gunakan ${m[1]} Limit Burst atau lebih`)], [/^Use magic (\d+) or more times$/, (m, l) => (l === 'es' ? `Usa magia ${m[1]} veces o más` : `Gunakan sihir ${m[1]} kali atau lebih`)], [/^Use no more than (\d+) items$/, (m, l) => (l === 'es' ? `Usa ${m[1]} objetos como máximo` : `Gunakan paling banyak ${m[1]} item`)],
  [/^(Use|No) (black|white|green)(?: and (black|white|green))? magic$/, (m, l) => { const c = [m[2], m[3]].filter(Boolean).map(x => COLOR[l][x]).join(l === 'es' ? ' y ' : ' dan '); return l === 'es' ? `${m[1] === 'Use' ? 'Usa' : 'Sin'} magia ${c}` : `${m[1] === 'Use' ? 'Gunakan' : 'Tanpa'} sihir ${c}`; }],
  [/^Evoke an esper (\d+) times or more$/, (m, l) => (l === 'es' ? `Invoca a un esper ${m[1]} veces o más` : `Panggil esper ${m[1]} kali atau lebih`)], [/^Evoke (.+)$/, (m, l) => (l === 'es' ? `Invoca a ${N(m[1], l)}` : `Panggil ${N(m[1], l)}`)],
  [/^Use (?:an? )?(.+)$/, (m, l) => (l === 'es' ? `Usa ${N(m[1], l)}` : `Gunakan ${N(m[1], l)}`)], [/^No (dispelga)$/, (m, l) => (l === 'es' ? `Sin ${N(m[1], l)}` : `Tanpa ${N(m[1], l)}`)],
  [/^Deal ([a-z, ]+?)(?: and ([a-z]+))? damage(?: (\d+) times(?: or)?(?: more)?(?: or)?(?: each)?)?(?: to (.+))?$/, (m, l) => { const e = [...m[1].split(/, */), m[2]].filter(Boolean).map(x => EL[l][x.trim()]), and = l === 'es' ? ' y ' : ' dan ', list = e.length > 1 ? e.slice(0, -1).join(', ') + and + e.at(-1) : e[0], each = /each/.test(m[0]), more = /more/.test(m[0]), foe = !m[4] ? '' : m[4] === 'an enemy' ? (l === 'es' ? ' a un enemigo' : ' pada musuh') : (l === 'es' ? ' a ' : ' pada ') + N(m[4], l);
    return l === 'es' ? `Inflige daño de ${list}${m[3] ? ` ${m[3]} veces${more ? ' o más' : ''}${each ? ' cada uno' : ''}` : ''}${foe}` : `Beri damage ${list}${m[3] ? ` ${each ? 'masing-masing ' : ''}${m[3]} kali${more ? ' atau lebih' : ''}` : ''}${foe}`; }],
  [/^Defeat (?:the |an? )?(.+?)(?: in the (forest|cave|mountains|reef))?(?: (?:with|using) (a limit burst|magic|an esper|Bahamut|Asura))?(?: within (\d+) turns)?$/, (m, l) => { const at = { forest: ['en el bosque', 'di hutan'], cave: ['en la cueva', 'di gua'], mountains: ['en las montañas', 'di pegunungan'], reef: ['en el arrecife', 'di terumbu karang'] }[m[2]], how = { 'a limit burst': ['con un Estallido Límite', 'dengan Limit Burst'], magic: ['con magia', 'dengan sihir'], 'an esper': ['con un esper', 'dengan esper'] }[m[3]] || (m[3] ? [`con ${m[3]}`, `dengan ${m[3]}`] : null), i = l === 'es' ? 0 : 1, p = /^(.+?)'s? party$/.exec(m[1]);
    return [i ? 'Kalahkan' : 'Derrota a', p ? (i ? `party ${N(p[1], l)}` : `l grupo de ${N(p[1], l)}`) : N(m[1], l), at?.[i], how?.[i], m[4] ? (i ? `dalam ${m[4]} giliran` : `en ${m[4]} turnos`) : ''].filter(Boolean).join(' ').replace('Derrota a l grupo', 'Derrota al grupo'); }],
  [/^Clear (?:within|in) (\d+) turns(?: or less)?$/, (m, l) => (l === 'es' ? `Supera la misión en ${m[1]} turnos o menos` : `Selesaikan dalam ${m[1]} giliran atau kurang`)], [/^Clear in (\d+) turns or more$/, (m, l) => (l === 'es' ? `Supera la misión en ${m[1]} turnos o más` : `Selesaikan dalam ${m[1]} giliran atau lebih`)], [/^(?:Clear|Finish) battle (\d+) within (\d+) turns$/i, (m, l) => (l === 'es' ? `Gana el combate ${m[1]} en ${m[2]} turnos` : `Menangkan battle ${m[1]} dalam ${m[2]} giliran`)],
  [/^Clear the last battle within (\d+) turns$/, (m, l) => (l === 'es' ? `Gana el último combate en ${m[1]} turnos` : `Menangkan battle terakhir dalam ${m[1]} giliran`)], [/^Clear before the enemy's (\d+)th turn$/, (m, l) => (l === 'es' ? `Supera la misión antes del turno ${m[1]} del enemigo` : `Selesaikan sebelum giliran ke-${m[1]} musuh`)],
  [/^Collect from (\d+) harvest points$/, (m, l) => (l === 'es' ? `Recoge en ${m[1]} puntos de recolección` : `Kumpulkan dari ${m[1]} titik panen`)], [/^Obtain all items during the quest \((\d+) total\)$/, (m, l) => (l === 'es' ? `Consigue todos los objetos de la misión (${m[1]} en total)` : `Dapatkan semua item selama quest (total ${m[1]})`)],
  [/^Activate an element chain (\d+) times or more in 1 turn$/, (m, l) => (l === 'es' ? `Activa una cadena elemental ${m[1]} veces o más en 1 turno` : `Aktifkan element chain ${m[1]} kali atau lebih dalam 1 giliran`)], [/^Get a chain of (\d+) or more in 1 turn$/, (m, l) => (l === 'es' ? `Consigue una cadena de ${m[1]} o más en 1 turno` : `Raih chain ${m[1]} atau lebih dalam 1 giliran`)]];
const own = Object.fromEntries(['es', 'id'].map(l => [l, new Map(Object.entries(J(path.join(DATA, 'lang', l, 'names.json'))).map(([k, v]) => [k.toLowerCase(), v]))])), cap = s => s.replace(/(^|[\s-])([a-z])/g, (x, a, b) => a + b.toUpperCase()).replace(/\b(Of|The|And|To)\b/g, x => x.toLowerCase());
const N = (n, l) => { const v = own[l].get(n.toLowerCase()); return typeof v === 'string' ? v : cap(n); };
const jaOwn = new Map([...Object.entries(J(path.join(DATA, 'lang', 'ja', 'names.json'))).map(([k, v]) => [k.toLowerCase(), v]), ...Object.values(J(path.join(DATA, 'bestiary.json')).rows).filter(r => r[1]).map(r => [r[0].toLowerCase(), r[1]])]);
const jaSay = t => { const m = /^Defeat (?:the |an? )?(.+?)(?: (?:with|using) (a limit burst|magic|an esper))?(?: within (\d+) turns)?$/.exec(t), u = /^(Use|Evoke) (?:an? )?(.+)$/.exec(t), n = x => jaOwn.get(x.replace(/'s? party$/, '').toLowerCase()); if (m && n(m[1])) return m[3] ? `「${n(m[1])}」戦を${m[3]}ターン以内でクリア` : m[2] ? `「${n(m[1])}」を${{ 'a limit burst': 'ＬＢ', magic: '魔法', 'an esper': '幻獣' }[m[2]]}でフィニッシュ` : `「${n(m[1])}」を倒してクリア`; if (u && n(u[2])) return u[1] === 'Use' ? `「${n(u[2])}」を使用してクリア` : `${n(u[2])}を召喚してクリア`; return ''; };
const JA = { 'No white magic': '「白」魔法を使用せずにクリア', 'Clear in 5 turns or more': '5ターン以上でクリア', 'Lid in party (Companion included)': 'リドをパーティに編成（同行者含む）', 'No escapes': '逃げずにクリア', 'Defeat the enemy with a limit burst': '敵をＬＢでフィニッシュ', 'Defeat all shadow bahamuts and bahamut': 'すべての「バハムートの幻影」と「バハムート」を倒してクリア', 'Obtain all items during the quest (8 total)': 'クエスト内のアイテムを全て獲得してクリア（合計8個）', 'Obtain all items during the quest (4 total)': 'クエスト内のアイテムを全て獲得してクリア（合計4個）' };
// two missions of the game have a number where the enemy's name should be
const unknown = { 'Defeat 302161001 with a limit burst': 'Defeat the enemy with a limit burst', 'Defeat 302161002 with a limit burst': 'Defeat the enemy with a limit burst', 'Unknown rule 2064: ': 'Obtain all items during the quest (8 total)', 'Unknown rule 2081: ': 'Obtain all items during the quest (4 total)' }, left = [], noJa = []; // read off the Japanese text
const out = texts.map((t0, i) => { let t = unknown[t0] || t0; const v = votes.get(i), ja = JA[t] ? JA[t] : v ? [...v].sort((a, b) => b[1] - a[1])[0][0] : jaSay(t); if (!ja) noJa.push(t); if (/^Unknown rule 2065/.test(t)) return ['Defeat the strong enemy of the Trial of Fire and Ice', '「火氷の試練」の強敵を撃破してクリア', 'Derrota al enemigo fuerte de la Prueba de Fuego y Hielo', 'Kalahkan musuh kuat di Ujian Api dan Es'];
  const say = l => { if (FIXED[t]) return FIXED[t][l === 'es' ? 0 : 1]; for (const [re, f] of RULES) { const m = re.exec(t); if (m) return f(m, l); } if (l === 'es') left.push(t); return ''; }; return [t, ja, say('es'), say('id')]; });
if (left.length) console.log('challenges with no Spanish or Indonesian:', left.join(' | '));
if (noJa.length) console.log('challenges shown in English to Japanese readers:', noJa.join(' | '));
fs.writeFileSync(path.join(DATA, 'story-places.json'), JSON.stringify(P)); fs.writeFileSync(path.join(DATA, 'story-missions.json'), JSON.stringify({ t: out, f: ft, d: dt, m: M, o: CO }));
const kb = f => (fs.statSync(path.join(DATA, f)).size / 1e3).toFixed(0) + ' KB', tn = Object.entries(P).filter(([k]) => k[0] === 't');
console.log('story-places.json', kb('story-places.json'), '· towns', tn.length, 'described', tn.filter(x => x[1].d || x[1].ja).length, 'with shops', tn.filter(x => x[1].sh).length, '· marked maps', Object.values(P).flatMap(x => x.mp || []).length, '· gathering points in', Object.values(P).filter(x => x.ga).length);
console.log('story-missions.json', kb('story-missions.json'), '· missions', Object.keys(M).length, 'enemies known in', Object.values(M).filter(o => o.bo || o.mo).length, '(game', gameN + ', wiki', wikiN + ')', '· challenge texts', texts.length, '· Colosseum rounds', Object.keys(CO).length);
console.log('recipes without a price', Object.values(P).flatMap(x => x.sh || []).flatMap(s => s[1] || []).filter(g => g[2] && !g[3]).length, 'things without a price', Object.values(P).flatMap(x => x.sh || []).flatMap(s => s[1] || []).filter(g => !g[2] && !g[3]).length);
