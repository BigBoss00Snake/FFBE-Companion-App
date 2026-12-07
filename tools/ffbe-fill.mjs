// ffbe-fill.mjs: fills missing icons and art from the game's own files, extracted from the
// end-of-service content-server dumps on archive.org (see tools/ffbe-cdn.md for fetch + extract).
//
//   node tools/ffbe-fill.mjs     copies what is missing into site/games/ffbe/assets/ and records it in the
//                                same art maps the builds read (tools/cache/icons.json, unit-art.json,
//                                extras-art.json). Then re-run: ffbe-items build, ffbe-units build, ffbe-extras build.
//
// It only ever ADDS: anything the wiki already supplied stays as it is. Global files win over Japanese ones.
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE = path.join(ROOT, 'tools', 'cache');
const GAME = path.join(ROOT, 'site', 'games', 'ffbe');
const X = ['x-gl', 'x-jp'].map(d => path.join(CACHE, 'cdn', d)); // extracted images, Global first
const readJson = async (p, d = null) => JSON.parse(await fs.readFile(p, 'utf8').catch(() => (d === null ? '{}' : JSON.stringify(d))));
const writeJson = (p, o) => fs.writeFile(p, JSON.stringify(o));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const have = {};
for (const d of X) have[d] = new Set(await fs.readdir(d).catch(() => []));
const find = name => { for (const d of X) if (name && have[d].has(name)) return path.join(d, name); return null; };
const copy = async (src, dir, name) => { await fs.mkdir(path.join(GAME, 'assets', dir), { recursive: true }); await fs.copyFile(src, path.join(GAME, 'assets', dir, name)); };
const dm = (s, f) => readJson(path.join(CACHE, 'datamine', s, `${f}.json`));

/* ---------- units: icon + full sprite (unit_icon_<entry>.png, unit_ills_<entry>.png) ---------- */
const unitArt = await readJson(path.join(CACHE, 'unit-art.json'));
const units = { ...(await dm('jp', 'units')), ...(await dm('gl', 'units')) };
const idx = await readJson(path.join(GAME, 'data', 'units.json'));
let ui = 0, us = 0;
for (const uid of Object.keys(idx.rows)) {
  const entries = Object.entries(units[uid]?.entries || {}).sort((a, b) => a[1].rarity - b[1].rarity).map(([id]) => id);
  const ids = [...entries.reverse(), uid]; // top form first: that is how the unit looks at its best
  if (!unitArt[`icon:${uid}`]) {
    const src = ids.map(id => find(`unit_icon_${id}.png`)).find(Boolean);
    if (src) { await copy(src, 'units', `icon-${uid}.png`); unitArt[`icon:${uid}`] = `icon-${uid}.png`; ui++; }
  }
  if (!unitArt[`sprite:${uid}`]) {
    const src = ids.map(id => find(`unit_ills_${id}.png`)).find(Boolean);
    if (src) { await copy(src, 'units', `sprite-${uid}.png`); unitArt[`sprite:${uid}`] = `sprite-${uid}.png`; us++; }
  }
}
// idle animations: tools/ffbe-anim.py renders assets/units/anim/<form id>.webp from the ids listed here
const ANIM_IN = ['anim-gl', 'anim-jp'].map(d => path.join(CACHE, 'cdn', d));
const animHave = new Set((await Promise.all(ANIM_IN.map(d => fs.readdir(d).catch(() => [])))).flat());
const animDone = new Set(await fs.readdir(path.join(GAME, 'assets', 'units', 'anim')).catch(() => []));
const animIds = [];
let ua = 0;
for (const uid of Object.keys(idx.rows)) {
  const entries = Object.entries(units[uid]?.entries || {}).sort((a, b) => b[1].rarity - a[1].rarity || Number(b[0]) - Number(a[0])).map(([id]) => id);
  const fid = [...entries, uid].find(id => animHave.has(`unit_standby_cgs_${id}.csv`) && animHave.has(`unit_anime_${id}.png`));
  if (!fid) continue;
  animIds.push(fid);
  if (animDone.has(`${fid}.webp`)) { if (unitArt[`anim:${uid}`] !== `anim/${fid}.webp`) { unitArt[`anim:${uid}`] = `anim/${fid}.webp`; ua++; } }
}
await fs.writeFile(path.join(CACHE, 'cdn', 'anim-ids.txt'), animIds.join('\n'));
await writeJson(path.join(CACHE, 'unit-art.json'), unitArt);
log('units: icons added', ui, '· sprites added', us, '· animations mapped', ua, `(${animIds.length} forms listed for tools/ffbe-anim.py)`);

/* ---------- items, equipment, materia: the datamine names each icon file ---------- */
const iconMap = await readJson(path.join(CACHE, 'icons.json'));
const copied = new Map();
let ii = 0;
for (const [f, p] of [['items', 'i'], ['equipment', 'e'], ['materia', 'm']]) {
  const all = { ...(await dm('jp', f)), ...(await dm('gl', f)) };
  for (const [id, v] of Object.entries(all)) {
    const key = p + id;
    if (iconMap[key] || !v?.icon) continue;
    const src = find(v.icon);
    if (!src) continue;
    const name = `cdn-${v.icon}`;
    if (!copied.has(name)) { await copy(src, 'icons', name); copied.set(name, true); }
    iconMap[key] = name; ii++;
  }
}
// entries that name the same icon file share whatever icon one of them already has (e.g. ticket variants)
const byIconFile = new Map();
const allItems = [];
for (const [f, p] of [['items', 'i'], ['equipment', 'e'], ['materia', 'm']]) {
  const all = { ...(await dm('jp', f)), ...(await dm('gl', f)) };
  for (const [id, v] of Object.entries(all)) if (v?.icon) { allItems.push([p + id, v.icon]); if (iconMap[p + id] && !byIconFile.has(v.icon)) byIconFile.set(v.icon, iconMap[p + id]); }
}
for (const [key, file] of allItems) if (!iconMap[key] && byIconFile.has(file)) { iconMap[key] = byIconFile.get(file); ii++; }
await writeJson(path.join(CACHE, 'icons.json'), iconMap);
log('items: icons added', ii, 'using', copied.size, 'files');

/* ---------- espers: beast<id><rank>.png and beast_thum<id><rank>.png ---------- */
const extras = await readJson(path.join(CACHE, 'extras-art.json'));
const slug = s => s.toLowerCase().normalize('NFKD').replace(/[★]/g, '7').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
const espers = await readJson(path.join(GAME, 'data', 'espers.json'));
let ea = 0;
for (const [id, r] of Object.entries(espers.rows || {})) {
  const sl = slug(r[0]);
  if (!extras[`espers/thumb-${sl}`]) { const src = find(`beast_thum${id}1.png`); if (src) { await copy(src, 'espers', `thumb-${sl}.png`); extras[`espers/thumb-${sl}`] = `assets/espers/thumb-${sl}.png`; ea++; } }
  for (const rank of [1, 2, 3]) {
    if (extras[`espers/art-${sl}-${rank}`]) continue;
    const src = find(`beast${id}${rank}.png`);
    if (src) { await copy(src, 'espers', `art-${sl}-${rank}.png`); extras[`espers/art-${sl}-${rank}`] = `assets/espers/art-${sl}-${rank}.png`; ea++; }
  }
}
log('espers: images added', ea);

/* ---------- vision cards: the framed card (vc_vignette_icon_s_<id>), else its square item icon ---------- */
const vcs = { ...(await dm('jp', 'vision_cards')), ...(await dm('gl', 'vision_cards')) };
let va = 0, vi = 0;
for (const id of Object.keys(vcs)) {
  if (extras[`visioncards/vc-${id}`]) continue;
  const card = find(`vc_vignette_icon_s_${id}.png`);
  const icon = card ? null : find(`vc_vignette_item_icon_${id}.png`);
  if (!card && !icon) continue;
  await copy(card || icon, 'visioncards', `vc-${id}.png`);
  extras[`visioncards/vc-${id}`] = `assets/visioncards/vc-${id}.png`;
  card ? va++ : vi++;
}
await writeJson(path.join(CACHE, 'extras-art.json'), extras);
log('vision cards: card art added', va, '· square icons added', vi);
