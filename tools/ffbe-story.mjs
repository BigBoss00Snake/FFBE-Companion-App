// ffbe-story.mjs: the data behind Account > Story and the story map (site/app/story.js).
//
//   node tools/ffbe-story.mjs build    writes site/games/ffbe/data/story.json (and maps.json, the list tools/ffbe-maps.py joins)
//   node tools/ffbe-story.mjs list     writes tools/cache/offline/story/list.txt: the game tables to fetch from the packs with
//                                      tools/remote-zip.py getmany tools/cache/offline/packs-index.json <list> tools/cache/offline/story newest
//
// Runs after ffbe-save.mjs (campaign.json). Everything comes from the game's own tables, as Exvius Offline carries them:
//   places     where each dungeon and town stands on its map, the path to it, and the switch that opens it
//   chests     content/field_treasures.json: only the chests whose town or story dungeon is known
//   quests     F_QUEST_MST and F_QUEST_SUB_MST; the English steps are the game's, guides and hiding places the wiki's
//   strongboxes F_STRONGBOX_MST; Colosseum rounds F_CLSM_ROUND_MST
// A switch is written "type:bit", the way a save keeps it (progress.switches[type] holds the bits that are on).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), OFF = path.join(ROOT, 'tools', 'cache', 'offline'), SRC = path.join(OFF, 'story');
const MST = ['F_QUEST_MST', 'F_QUEST_SUB_MST', 'F_TOWN_MST', 'F_LAND_MST', 'F_AREA_MST', 'F_DUNGEON_MST', 'F_MAP_ROUTE_MST', 'F_SWITCH_MST', 'F_MISSION_MST', 'F_STRONGBOX_MST', 'F_CLSM_ROUND_MST', 'F_WORLD_MST', 'F_TOWN_EXPLAIN_MST', 'F_TOWN_STORE_MST', 'F_STORE_ITEM_MST'];
const TXT = ['F_TEXT_QUEST', 'F_TEXT_QUEST_SUB_NAME', 'F_TEXT_QUEST_SUB_DETAIL', 'F_TEXT_QUEST_SUB_TARGET_PARAM', 'F_TEXT_TOWN_NAME', 'F_TEXT_IMPORTANT_ITEM_NAME', 'F_TEXT_TOWN_EXPLAIN', 'F_TEXT_TOWN_STORE'];
if (process.argv[2] === 'list') {
  fs.mkdirSync(SRC, { recursive: true });
  fs.writeFileSync(path.join(SRC, 'list.txt'), [...MST.map(t => `static/mst_decoded/${t}.ndjson`), ...TXT.map(t => `static/text_decoded/${t}.ndjson`)].join('\n') + '\n');
  process.exit(0);
}
const J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const nd = f => fs.readFileSync(path.join(SRC, `${f}.ndjson`), 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l));
const by = (f, k) => new Map(nd(f).map(r => [String(r[k]), r]));
const CJK = /[぀-ヿ㐀-鿿＀-￯]/;
const text = f => new Map(nd(f).map(r => [r.key.split('_').pop(), String((r.v || [])[0] || '').replace(/<br\s*\/?>/g, ' ').replace(/\s+/g, ' ').trim()]));
const pin = J(path.join(ROOT, 'tools', 'exvius-offline.json')), dir = fs.readdirSync(OFF).filter(d => fs.existsSync(path.join(OFF, d, 'source__server__content__field_treasures.json')));
const rel = path.join(OFF, dir.find(d => JSON.stringify(pin).includes(d)) || dir.at(-1));

const camp = J(path.join(DATA, 'campaign.json')), items = J(path.join(DATA, 'items.json')).rows;
const recipes = { ...J(path.join(ROOT, 'tools/cache/datamine/jp/recipes.json')), ...J(path.join(ROOT, 'tools/cache/datamine/gl/recipes.json')) };
const important = text('F_TEXT_IMPORTANT_ITEM_NAME');
const sws = new Map(nd('F_SWITCH_MST').map(r => [String(r['8vAYn3IX']), `${r['5opcUT9t']}:${r.QLfe23bu}`]));
// a gate: '' is always open; "a|b": one of the two switches is enough
const gate = v => String(v || '').split('|').filter(x => x && x !== '0').map(x => sws.get(x)).filter(Boolean).join('|');

/* ---------- rewards: [page key or null, count, name when it has no page, 1 when it is the recipe for it] ---------- */
const KIND = { 20: 'i', 21: 'e', 22: 'm' };
const one = r => {
  const [k, id, n] = r.split(':');
  if (k === '60') { const x = recipes[id]; if (!x) return null; const [k2, id2] = x.item.split(':'), key = KIND[k2] + id2; return [items[key] ? key : null, 1, items[key] ? '' : x.name, 1, id]; }
  if (k === '50' || k === '30') return [null, +n || +id || 0, k === '50' ? 'Lapis' : 'Gil'];
  if (k === '23') return important.get(id) ? [null, +n || 1, important.get(id)] : null;
  const key = KIND[k] && KIND[k] + id;
  return key && items[key] ? [key, +n || 1] : null;
};
const reward = s => String(s || '').split(',').filter(Boolean).map(one).filter(Boolean);

/* ---------- places ---------- */
const land = by('F_LAND_MST', 'Esxe71j3'), area = by('F_AREA_MST', 'uv60hgDW'), dungeon = by('F_DUNGEON_MST', 'U9iHsau3');
const xy = s => { const m = /^(-?\d+)[:,](-?\d+)$/.exec(s || ''); return m ? [+m[1], +m[2]] : null; };
const route = new Map(); for (const r of nd('F_MAP_ROUTE_MST')) { const k = String(r.AVE2m0TD); if (!route.has(k)) route.set(k, []); route.get(k).push([+r['5IscaBG0'], r['5BD2EqeT']]); }
const pathOf = id => (id && route.has(String(id)) ? route.get(String(id)).sort((a, b) => a[0] - b[0]).flatMap(x => String(x[1]).split(',').map(xy).filter(Boolean)) : []);
const explore = new Set(camp.worlds.flatMap(w => w.regions.flatMap(r => r.subs.flatMap(x => x.d.flatMap(d => d[2].filter(m => m[3] === 'x').map(m => m[0]))))));
const mg = {}; // a story mission's own switch, when it has one
const maps = {}, regions = {}, areas = {}, D = {}, missionD = new Map(), missions = by('F_MISSION_MST', 'qo3PECw6');
const opens = new Map(); // switch -> the missions that turn it on
for (const [id, m] of missions) for (const s of String(m.dIPkNn61 || '').split(',')) { const p = sws.get(s); if (p) { if (!opens.has(p)) opens.set(p, []); opens.get(p).push(id); } }
const worldRow = by('F_WORLD_MST', '9Pb24aSy'), worlds = {};
for (const w of camp.worlds) { const m = (worldRow.get(w.id)?.['7DTnc2Lt']?.replace(/\.jpg$/, '') || '').replace('world_map4_2_2', 'world_map4_2_1'); /* 4_2_2 is not readable in the pack: the same map one chapter earlier */ if (m) maps[m] = [1, 1, [`${m}.jpg`]]; worlds[w.id] = m; }
for (const w of camp.worlds) for (const r of w.regions) {
  const l = land.get(r.id), rm = l?.['7DTnc2Lt']?.replace(/\.jpg$/, '');
  const own = rm && r.subs.length > 1 && !maps[rm] ? rm : ''; // a picture is the first region's that uses it, and a stand-in in the later ones
  if (own) maps[own] = [1, 1, [`${own}.jpg`]];
  regions[r.id] = { m: own, p: xy(l?.bgo1wq3u), g: gate(l?.juA0Z4m7) };
  for (const s of r.subs) {
    const a = area.get(s.id), t = (a?.['7DTnc2Lt'] || '').split(',').filter(Boolean), [c, n] = (a?.['89LXCa5K'] || '1:1').split(':').map(Number);
    if (t.length) maps[`area_${s.id}`] = [c, n, t];
    const b = (a?.['6J57toUs'] || '').split(':').map(Number); // the box this area has on its region's picture
    areas[s.id] = { p: b.length === 4 && b.every(Number.isFinite) ? [b[0] + b[2] / 2, b[1] + b[3] / 2] : null, g: gate(a?.juA0Z4m7) };
    for (const d of s.d) {
      const x = dungeon.get(d[0]), g = gate(x?.juA0Z4m7);
      for (const m of d[2]) { missionD.set(m[0], d[0]); const k = gate(missions.get(m[0])?.juA0Z4m7); if (k) mg[m[0]] = k; }
      D[d[0]] = { p: xy(x?.MxLFKZ13), g, r: pathOf(x?.DutE7B3F) };
    }
  }
}
const gates = new Set([...Object.values(regions), ...Object.values(areas), ...Object.values(D)].flatMap(x => x.g.split('|')).filter(Boolean));
fs.writeFileSync(path.join(SRC, 'maps.json'), JSON.stringify(maps));
const sizes = fs.existsSync(path.join(SRC, 'map-sizes.json')) ? J(path.join(SRC, 'map-sizes.json')) : {};
const storyD = new Set(Object.keys(D)), storyAreas = new Set(Object.keys(areas));
const townEn = text('F_TEXT_TOWN_NAME'), towns = {}, dNames = new Map(camp.worlds.flatMap(w => w.regions.flatMap(r => r.subs.flatMap(s => s.d.map(d => [d[0], d[1]])))));
for (const [id, t] of by('F_TOWN_MST', 'Gh92V3Tx')) {
  const en = townEn.get(id), inStory = t['9Pb24aSy'] !== '2' && storyAreas.has(t.uv60hgDW) && xy(t.MxLFKZ13)?.[0] < 6000;
  const g = gate(t.juA0Z4m7);
  towns[id] = { n: en && en !== 'null' ? en : t.G4L0YIB2, ja: t.G4L0YIB2, a: inStory ? t.uv60hgDW : '', p: inStory ? xy(t.MxLFKZ13) : null, g, r: inStory ? pathOf(t.DutE7B3F) : [] };
}

/* ---------- the wiki: where chests are hidden, and how each quest step is done ---------- */
const moreFile = path.join(ROOT, 'tools', 'cache', 'wiki', 'places-more.json'); // tools/ffbe-story-info.mjs wiki
const wiki = { ...(fs.existsSync(moreFile) ? Object.fromEntries(Object.entries(J(moreFile)).map(([n, x]) => [n, x.w])) : {}), ...J(path.join(ROOT, 'tools', 'cache', 'wiki', 'places.json')) };
const plain = s => String(s || '').replace(/\[\[File:[^\]]*(?:\[\[[^\]]*\]\][^\]]*)*\]\]/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').replace(/\{\{(?:Item|Ability|Unit|Monster|Esper)\|([^|}]*)[^}]*\}\}/g, '$1').replace(/\{\{Gil\|([^}|]*)[^}]*\}\}/g, '$1 Gil').replace(/\{\{Lapis\|([^}|]*)[^}]*\}\}/g, '$1 Lapis')
  .replace(/\[\[:?[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[:?([^\]]*)\]\]/g, '$1').replace(/\[https?:\S+ ?([^\]]*)\]/g, '$1').replace(/\{\{[^{}]*\}\}/g, '').replace(/'{2,}/g, '').replace(/<br\s*\/?>|<\/?p>|<li>|\n\*+/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const low = s => String(s).toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9]+/g, ' ').trim();
const pageOf = p => (p[0] === 't' ? [towns[p.slice(1)].n] : [`${dNames.get(p.slice(1))} - Exploration`, `${dNames.get(p.slice(1))}/Exploration`]).map(t => wiki[t]).find(Boolean) || '';
const notesOf = new Map(), numsOf = new Map(); // numsOf: which numbers a thing has on the wiki's marked map
const hidden = (p, name, recipe) => {
  if (!notesOf.has(p)) {
    const m = new Map(), nums = new Map(), body = /==\s*(?:Treasures?|Map)\s*==([\s\S]*?)(?:\n==[^=]|$)/.exec(pageOf(p))?.[1] || '';
    let silver = ''; // the wiki's map numbers silver chests on their own, in blue
    for (const row of body.replace(/\n\|\}[\s\S]*/, '').split(/\n\|-/)) {
      if (/^\s*(?:\n\s*)?!.*chest/im.test(row)) silver = /silver/i.test(row) ? 's' : '';
      const c = row.replace(/^\s*\n?\|/, '').split('||'); if (c.length < 2) continue;
      const what = plain(c[1]), k = low(what.replace(/\(.*\)/, '').replace(/-\s*recipe/, '')) + (/recipe/i.test(what) && !/#\d/.test(what) ? ' recipe' : '');
      const no = plain(c[0]); if (/^\d+$/.test(no)) nums.set(k, [...(nums.get(k) || []), silver + no]);
      const note = plain(c[2]); m.set(k, m.has(k) && m.get(k) !== note ? '' : note); // two of the same thing in different spots: not told apart
    }
    notesOf.set(p, m); numsOf.set(p, nums);
  }
  return notesOf.get(p).get(low(name) + (recipe ? ' recipe' : '')) || '';
};
const HAND = J(path.join(ROOT, 'tools', 'quest-guides.json')).quests; // by hand, from pages laid out in another way
const guide = new Map();
for (const w of Object.values(wiki)) for (const m of String(w).matchAll(/===\s*([^=\n]+?)\s*===\s*\{\{Quest Infobox([\s\S]*?)\n\}\}/g)) {
  const f = {}; for (const x of m[2].matchAll(/\n\|\s*([a-z-]+\d*)\s*=([\s\S]*?)(?=\n\|\s*[a-z-]+\d*\s*=|$)/g)) f[x[1]] = plain(x[2]);
  if (!guide.has(low(m[1]))) guide.set(low(m[1]), f);
}

/* ---------- chests: one per switch (old and new records can name the same chest) ---------- */
const treasures = J(path.join(rel, 'source__server__content__field_treasures.json')).treasures, over = new Map(J(path.join(rel, 'source__server__content__field_treasure_overrides.json')).treasures.map(t => [String(t.id), t]));
const chests = [], seen = new Map(); let noPlace = 0, proto = 0;
for (const t0 of treasures) {
  const t = { ...t0, ...(over.get(String(t0.id)) || {}) }, id = String(t.id), ts = [...(t.towns || []), ...(t.town ? [t.town] : [])].map(String), ms = [...(t.missions || []), ...(t.mission ? [t.mission] : [])].map(String).filter(m => missionD.has(m));
  let p = ts.length && towns[ts[0]]?.a ? `t${ts[0]}` : null;
  if (!p && ms.length) { const ds = [...new Set(ms.map(m => missionD.get(m)))]; p = `d${ds.find(d => id.startsWith(d)) || ds[0]}`; }
  if (!p && /^\d{8}$/.test(id) && storyD.has(id.slice(0, 5)) && !ts.length) p = `d${id.slice(0, 5)}`; // 14206001: chest 1 of dungeon 14206
  // a chest is numbered after its mission (111010401: chest 1 of 1110104). Old records numbered after a battle mission were
  // never placed on a map, and take the switch of a real chest elsewhere (three of Latius Woods' were lost to Earth Shrine's)
  const own = /^\d{9}$/.test(id) && missionD.has(id.slice(0, 7)) ? id.slice(0, 7) : '';
  if (own && !explore.has(own)) { proto++; continue; }
  if (!p && own) p = `d${missionD.get(own)}`; // no mission named, but numbered after an exploration (Earth Key #20: opened in a real save)
  if (!p) { noPlace++; continue; }
  const rw = reward(t.rewards), sw = sws.get(String(t.switch)) || '';
  if (!rw.length || !sw || /^51\d:/.test(sw)) continue; // 510, 511: the Crest chests of a quest the game never finished
  if (seen.has(sw)) { const c = seen.get(sw); if (!c.ids.includes(id)) c.ids.push(id); continue; }
  const name = rw[0][2] || items[rw[0][0]]?.[0] || '', c = { ids: [id], p, sw, k: sw.startsWith('410:') ? 1 : 0, rw, w: hidden(p, name, rw[0][3]), m: own }; c.no = (numsOf.get(p).get(low(name) + (rw[0][3] ? ' recipe' : '')) || []).join(','); if (/^s\d+$/.test(c.no)) c.k = 1;
  seen.set(sw, c); chests.push(c);
}

/* ---------- side quests ---------- */
const qn = text('F_TEXT_QUEST'), sn = text('F_TEXT_QUEST_SUB_NAME'), sd = text('F_TEXT_QUEST_SUB_DETAIL'), target = text('F_TEXT_QUEST_SUB_TARGET_PARAM');
const steps = new Map(); for (const s of nd('F_QUEST_SUB_MST')) { const k = String(s.Z34jU7ue); if (!steps.has(k)) steps.set(k, []); steps.get(k).push(s); }
const jp = s => String(s || '').replace(/<br>/g, '').trim(), good = s => (s && s !== 'null' ? s : '');
const quests = nd('F_QUEST_MST').filter(q => !(steps.get(String(q.Z34jU7ue)) || []).every(x => /<temp>/.test(sd.get(String(x['7Svg2kdT'])) || ''))).map(q => {
  const id = String(q.Z34jU7ue), at = String(q['6uIYE15X']), n = good(qn.get(id)) || q.G4L0YIB2, g = guide.get(low(n));
  const p = towns[at]?.a ? `t${at}` : missionD.has(at) ? `d${missionD.get(at)}` : towns[at] ? `o${at}` : 'o';
  const st = (steps.get(id) || []).sort((a, b) => a.Z0EN6jSh - b.Z0EN6jSh).map((s, i) => [String(s['7Svg2kdT']), good(sn.get(String(s['7Svg2kdT']))), good(sd.get(String(s['7Svg2kdT']))) || s['7EuJK9ZL'], jp(s['7EuJK9ZL']), g?.[`objective-${i + 1}`] || '', g?.[`guide-${i + 1}`] || HAND[id]?.[i] || '']);
  return { id, n, ja: q.G4L0YIB2, p, g: gate(q.juA0Z4m7), rw: reward(q.dX6cor8j), pre: g?.prerequisite || '', st };
});

/* ---------- strongboxes, with where each key is ---------- */
const keyAt = {}; // key item -> the chest or quest that gives it
for (const c of chests) for (const r of c.rw) if (/^i109[23]/.test(r[0] || '') && !r[3]) (keyAt[r[0]] ??= []).push(`c${c.ids[0]}`);
for (const q of quests) for (const r of q.rw) if (/^i109[23]/.test(r[0] || '') && !r[3]) (keyAt[r[0]] ??= []).push(`q${q.id}`);
const { keys: vaults, slates } = J(path.join(ROOT, 'tools', 'item-ways.json'));
const boxes = nd('F_STRONGBOX_MST').filter(b => sws.has(String(b.dIPkNn61))).map(b => {
  const cost = reward(b.wEofF38K), key = cost[0]?.[0] || null, m = /^(.+?) Key(?: #(\d+))?$/.exec(key ? items[key][0] : ''), v = m && vaults[`${m[1]} Key`];
  const piece = /^Sectored Circle - (\w+ \d)$/.exec(key ? items[key][0] : '')?.[1], s = piece && slates.at[piece]; // a slate piece for Madam's Manor: found somewhere, or given there by [after what, who]
  if (s) return { id: String(b.IXxi7Z8A), sw: sws.get(String(b.dIPkNn61)) || '', key, need: cost, rw: reward(b.XPd8xR29), v: "Madam's Manor", at: keyAt[key] || [], w: Array.isArray(s) ? "Madam's Manor" : s, ...(Array.isArray(s) ? { by: s } : {}) };
  return { id: String(b.IXxi7Z8A), sw: sws.get(String(b.dIPkNn61)) || '', key, need: cost, rw: reward(b.XPd8xR29), v: v?.vault || '', at: keyAt[key] || [], w: v?.at?.[m[2]]?.[0] || '' };
});

for (const k of Object.values(mg).flatMap(g => g.split('|'))) gates.add(k);
for (const x of [...Object.values(towns), ...quests]) for (const k of x.g.split('|')) if (k) gates.add(k);
const espers = {}; { const E = J(path.join(DATA, 'espers.json')).rows; const dn = new Map([...dNames].map(([k, v]) => [low(v), k])); for (const [id, r] of Object.entries(E)) { const d = dn.get(low(r[6])); if (d) espers[id] = d; } }
const RANK = ['', 'D', 'C', 'B', 'A', 'S'], rounds = nd('F_CLSM_ROUND_MST').map(r => [String(r.LiQ36UFf), reward(r['1x4bG2J8'])]);
const out = { about: 'Story tracker and map. Built by tools/ffbe-story.mjs.', maps: Object.fromEntries(Object.keys(maps).filter(k => sizes[k]).map(k => [k, sizes[k]])), worlds, opens: Object.fromEntries([...gates].filter(k => opens.has(k)).map(k => [k, opens.get(k)])), mg, regions, areas, d: D, towns, chests: chests.map(c => [c.ids, c.p, c.sw, c.k, c.rw, c.w, c.m, c.no]), quests, boxes, espers, rounds };
fs.writeFileSync(path.join(DATA, 'story.json'), JSON.stringify(out));
const tc = chests.filter(c => c.p[0] === 't').length;
// maps with no picture here: tiles.txt names the ones the packs hold loose (fetch with remote-zip.py getmany into story/maps, then
// ffbe-maps.py and this build again); a tile that only sits in a .cpk needs tools/cpk.py first
{ const none = Object.keys(maps).filter(m => !out.maps[m]), idx = path.join(OFF, 'packs-index.json');
  if (none.length && fs.existsSync(idx)) { const want = new Set(none.flatMap(m => maps[m][2])), found = new Set(); for (const p of Object.values(J(idx))) for (const e of p.entries) if (/^static\/cpk_extract\//.test(e.name) && want.has(e.name.split('/').pop())) found.add(e.name);
    fs.writeFileSync(path.join(SRC, 'tiles.txt'), [...found].join('\n') + '\n'); console.log('maps without a picture:', none.join(', '), '·', found.size, 'tiles to fetch in tiles.txt'); } }
console.log('story.json', (fs.statSync(path.join(DATA, 'story.json')).size / 1e3).toFixed(0) + ' KB', '· maps', Object.keys(out.maps).length, 'of', Object.keys(maps).length, '· chests', chests.length, `(${tc} in towns, ${chests.length - tc} in dungeons, ${noPlace} records without a story place)`, '· with a hiding place', chests.filter(c => c.w).length,
  '\nquests', quests.length, 'in Japanese only', quests.filter(q => CJK.test(q.n)).length, 'with a guide', quests.filter(q => q.st.some(s => s[5])).length, 'elsewhere', quests.filter(q => q.p[0] === 'o').length, '· strongboxes', boxes.length, 'key place known', boxes.filter(b => b.at.length).length, 'or from the wiki', boxes.filter(b => !b.at.length && b.w).length, '· espers', Object.keys(espers).length, '· rounds', rounds.length);
{ const has = new Set(chests.map(c => c.p)); const miss = []; for (const [d, n] of dNames) if (!has.has('d' + d) && /\{\{Item\|/.test(/==\s*Treasures?\s*==([\s\S]*?)(?:\n==[^=]|$)/.exec(pageOf('d' + d))?.[1] || '')) miss.push(n); for (const [t, x] of Object.entries(towns)) if (x.a && !has.has('t' + t)) miss.push('town ' + x.n); if (miss.length) console.log('places whose wiki page lists chests the game records do not tie to them:', [...new Set(miss)].join(', ')); }
