// ffbe-forms.mjs: per-form art for the unit page's star switch (5★ → 7★ → NV → NV+).
// Every rarity of a unit is its own "entry" in the datamine, and the content-server dumps keep a still
// sprite (unit_ills_<entry>.png) and an idle sprite sheet (unit_anime_<entry>.png + csv) for each one.
//
//   node tools/ffbe-forms.mjs     copies each form's still sprite to site/games/ffbe/assets/units/forms/<entry>.png
//                                 and lists every form id in tools/cache/cdn/anim-ids-forms.txt for ffbe-anim.py:
//     docker run --rm -v "%CD%:/w" -w /w ffbe-ocr python -I tools/ffbe-anim.py tools/cache/cdn/anim-gl,tools/cache/cdn/anim-jp site/games/ffbe/assets/units/anim tools/cache/cdn/anim-ids-forms.txt
//   then: node tools/ffbe-units.mjs build (it reads which form files exist), then ffbe-team.mjs build.
// It only ever adds files: existing ones are kept (nginx caches images for a week, so a changed one needs a new name).
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE = path.join(ROOT, 'tools', 'cache');
const GAME = path.join(ROOT, 'site', 'games', 'ffbe');
const X = ['x-gl', 'x-jp'].map(d => path.join(CACHE, 'cdn', d)); // extracted stills, Global first
const ANIM = ['anim-gl', 'anim-jp'].map(d => path.join(CACHE, 'cdn', d));
const readJson = async p => JSON.parse(await fs.readFile(p, 'utf8'));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const have = {};
for (const d of [...X, ...ANIM]) have[d] = new Set(await fs.readdir(d).catch(() => []));
const find = (dirs, name) => { for (const d of dirs) if (have[d].has(name)) return path.join(d, name); return null; };

// both servers: a unit's page can use the Japan record, which often has more forms (NV+) than the Global one
const dmU = await Promise.all(['gl', 'jp'].map(s => readJson(path.join(CACHE, 'datamine', s, 'units.json'))));
const entriesOf = uid => [...new Set(dmU.flatMap(D => Object.keys(D[uid]?.entries || {})))];
const idx = await readJson(path.join(GAME, 'data', 'units.json'));
const outDir = path.join(GAME, 'assets', 'units', 'forms');
await fs.mkdir(outDir, { recursive: true });
const done = new Set(await fs.readdir(outDir));

let copied = 0, noStill = 0;
const animIds = [];
for (const uid of Object.keys(idx.rows)) {
  for (const eid of entriesOf(uid)) {
    const still = find(X, `unit_ills_${eid}.png`);
    if (still && !done.has(`${eid}.png`)) { await fs.copyFile(still, path.join(outDir, `${eid}.png`)); copied++; }
    if (!still) noStill++;
    if (find(ANIM, `unit_standby_cgs_${eid}.csv`) && find(ANIM, `unit_anime_${eid}.png`) && find(ANIM, `unit_cgg_${eid}.csv`)) animIds.push(eid);
  }
}
await fs.writeFile(path.join(CACHE, 'cdn', 'anim-ids-forms.txt'), animIds.join('\n'));
log(`forms: ${copied} stills copied, ${noStill} forms without a still, ${animIds.length} forms listed for ffbe-anim.py`);
