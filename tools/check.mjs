// check.mjs: does every record follow its template, and what do new ones still lack? Run after a build (build.mjs does it).
//
//   node tools/check.mjs               every record against site/app/template.js, lists against files, pictures, names; then
//                                      each NEW record (since the last "accept") with what it lacks and what to do about it;
//                                      then the search tests (tools/check-search.mjs) and the link and coverage check
//                                      (tools/check-links.mjs: nothing dropped, a way to get every unit, links both
//                                      ways, release-note names, new upstream fields). Exit code 1 when something is wrong
//   node tools/check.mjs pages [n]     open every main page (lists, My Box, Team Builder, Account), the page of every new record, and n (default 5) of every
//                                      other kind at random, on a
//                                      computer and a phone screen: errors, missing pictures, "undefined", too wide
//   node tools/check.mjs broken        take every field away from a record of each kind, one by one, and open its page: a page
//                                      must never fail because a new record lacks something
//   node tools/check.mjs accept        what is there now is known: the next run calls only later records new
//   node tools/check.mjs tabs [route …]  press the tabs, chips and menus of one page of each kind and watch them frame by frame:
//                                        nothing may jump and come back, go blank or slide from under the finger (about 6 minutes)
// pages, tabs and broken use Docker: the running ffbe-companion container and the ffbe-pw image (Playwright).
import { readGroups } from './groups.mjs';
import { groupFile } from '../site/app/i18n-key.js';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { TEMPLATES, spec, kindOf } from '../site/app/template.js';

const ROOT = path.resolve(import.meta.dirname, '..'), GAME = path.join(ROOT, 'site', 'games', 'ffbe'), DATA = path.join(GAME, 'data');
const CACHE = path.join(ROOT, 'tools', 'cache'), KNOWN = path.join(CACHE, 'known-records.json');
const cmd = process.argv[2] || 'data';
const json = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const read = f => { try { return json(path.join(DATA, f)); } catch { return null; } };
const rel = p => path.relative(GAME, p).replace(/\\/g, '/');

/* ---------- every record ---------- */
const records = new Map(Object.keys(TEMPLATES).map(k => [k, new Map()])); // kind -> file name -> record
const errors = new Map(), notes = []; // what is wrong (the same for a kind of record) -> the records
const bad = (what, where, kind = '') => { const k = `${kind}${kind ? ': ' : ''}${what}`; if (!errors.has(k)) errors.set(k, new Set()); errors.get(k).add(where); };
for (const dir of ['units', 'items', 'events', 'battles', 'team-events', 'summons', 'visioncards', 'espers', 'offline/units', 'offline/items', 'offline/events', 'offline/banners', 'offline/shops']) {
  for (const f of fs.existsSync(path.join(DATA, dir)) ? fs.readdirSync(path.join(DATA, dir)) : []) {
    const p = path.join(DATA, dir, f), kind = kindOf(rel(p));
    if (!kind) { bad('no template for this kind of file (site/app/template.js)', rel(p)); continue; }
    try { records.get(kind).set(f.replace(/\.json$/, ''), json(p)); } catch (e) { bad(`not readable: ${e.message}`, rel(p)); }
  }
}
for (const [kind, dir] of [['enemy', 'bestiary'], ['fights', 'fights']]) for (const [id, r] of Object.entries(readGroups(DATA, dir))) records.get(kind).set(id, r); // kept together in 64 files
const nameOf = r => r.name || r.title || r.key || r.id || '?';
const total = [...records.values()].reduce((a, m) => a + m.size, 0);

/* ---------- what is new ---------- */
const now = Object.fromEntries([...records].map(([k, m]) => [k, [...m.keys()].sort()]));
if (cmd === 'accept') { fs.writeFileSync(KNOWN, JSON.stringify(now)); console.log(`${total} records are known now.`); process.exit(0); }
const first = !fs.existsSync(KNOWN);
if (first) { fs.writeFileSync(KNOWN, JSON.stringify(now)); notes.push('First run: everything that is here now counts as known. Later runs list what is new.'); }
const known = Object.fromEntries(Object.entries(json(KNOWN)).map(([k, l]) => [k, new Set(l)]));
const isNew = (kind, id) => !known[kind]?.has(id);

/* ---------- the template ---------- */
const empty = v => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
const typeOf = v => (Array.isArray(v) ? 'arr' : typeof v === 'string' ? 'str' : typeof v === 'number' ? 'num' : typeof v === 'boolean' ? 'bool' : 'obj');
const lacks = new Map(); // "kind id" -> [fields]
const unknown = new Map(); // "kind.field" -> how many records have a field the template doesn't name
function against(rec, tpl, at, where, want, label) {
  const bad1 = (what, w) => bad(what, w, label);
  for (const [k, s] of Object.entries(tpl)) {
    const f = spec(s), v = rec[k];
    if (f.mark === '!' && empty(v)) bad1(`"${at}${k}" is empty: the page can't do without it`, where);
    else if (v === undefined && f.mark !== '*') bad1(`has no "${at}${k}" (the page shows it as empty)`, where);
    else if (v === null && !f.nul && f.mark !== '*') bad1(`"${at}${k}" is null, but its template has no null there`, where);
    else if (v !== null && v !== undefined && f.type !== 'any' && typeOf(v) !== (f.type === 'pair' ? 'arr' : f.type)) bad1(`"${at}${k}" is ${typeOf(v)}, its template says ${f.type}`, where);
    if (f.mark === '?' && empty(v)) want?.add(at + k);
  }
  for (const k of Object.keys(rec)) if (!(k in tpl)) { const u = `${label}: ${at}${k}`; unknown.set(u, (unknown.get(u) || 0) + 1); }
}
for (const [kind, m] of records) {
  const T = TEMPLATES[kind];
  for (const [id, r] of m) {
    const where = `${T.label} ${id} (${nameOf(r)})`, want = new Set();
    against(r, T.fields, '', where, want, T.label);
    for (const [list, tpl] of Object.entries(T.of || {})) (Array.isArray(r[list]) ? r[list] : []).forEach((x, i) => {
      if (!x || typeof x !== 'object') bad(`entry ${i + 1} of "${list}" is not a record`, where); else against(x, tpl, `${list} › `, where, want, T.label);
    });
    for (const [k, tpl] of Object.entries(T.within || {})) { const [a, b] = k.split('.'); for (const x of b ? r[a] || [] : [r]) { const o = x?.[b || a]; if (o && typeof o === 'object' && !empty(o)) against(o, tpl, `${k.replace('.', ' › ')} › `, where, want, T.label); } }
    if (want.size) lacks.set(`${kind} ${id}`, want);
  }
}

/* ---------- lists and files name the same records ---------- */
const ids = (f, pick = j => Object.keys(j.rows)) => { const j = read(f); if (!j) { bad('missing or not readable', `data/${f}`); return []; } return pick(j).map(String); };
const eoUnitIds = () => Object.entries(read('offline/units-index.json')?.rows || {}).flatMap(([id]) => [id, ...[records.get('unit').get(id)?.shift].filter(Boolean).map(x => x.replace(/^eo-/, ''))]); // a file each for the unit and its Brave Shift side; NV+ is a form in them
for (const [kind, list, what] of [
  ['unit', [...ids('units.json'), ...eoUnitIds()], 'units.json'], ['item', ids('items.json'), 'items.json'], ['event', ids('events-index.json'), 'events-index.json'],
  ['summon', ids('summons-index.json'), 'summons-index.json'], ['eoSummon', ids('offline/banners-index.json'), 'offline/banners-index.json'], ['visionCard', ids('visioncards.json'), 'visioncards.json'],
  ['esper', ids('espers.json'), 'espers.json'], ['enemy', ids('bestiary.json'), 'bestiary.json'], ['eoItem', ids('offline/eo-items.json'), 'offline/eo-items.json'], ['teamEvent', ids('team-events.json'), 'team-events.json'],
  ['eoEvent', ids('offline/events.json', j => j.events.filter(e => e.detail).map(e => e.area)), 'offline/events.json'],
]) {
  const has = records.get(kind), L = new Set(list.map(x => x.replace(/^eo-/, '')));
  for (const id of L) if (!has.has(id) && !has.has(`eo-${id}`)) bad(`is in ${what} but has no file: its page says "isn't here"`, `${TEMPLATES[kind].label} ${id}`);
  for (const [id, r] of has) if (!L.has(id.replace(/^eo-/, ''))) bad(`has a file but is not in ${what}: no list shows it`, `${TEMPLATES[kind].label} ${id} (${nameOf(r)})`);
}

/* ---------- text that should not reach a reader, and pictures that are not there ---------- */
const LEAK = /\{\{|\}\}|\[\[[^[\]]*\]\]|<br\b|&#\d+;|\bundefined\b|\bNaN\b|\[object /;
const gone = new Set();
const scan = (v, where) => {
  if (typeof v === 'string') {
    if (v.startsWith('assets/')) { for (const p of v.split('|')) if (!gone.has(p) && !fs.existsSync(path.join(GAME, p))) { gone.add(p); bad('a picture that does not exist', `${where}: ${p}`); } }
    else if (LEAK.test(v)) bad('text with leftover markup', `${where}: "${v.slice(0, 80)}"`);
  } else if (Array.isArray(v)) for (const x of v) scan(x, where);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) scan(x, where);
};
for (const [kind, m] of records) for (const [id, r] of m) scan(r, `${TEMPLATES[kind].label} ${id} (${nameOf(r)})`);

/* ---------- what else a new record needs: tables beside its own file ---------- */
const box = read('art-box.json'), team = read('team-units.json')?.rows || {}, atk = read('unit-atk.json') || {}, search = fs.readFileSync(path.join(DATA, 'search.json'), 'utf8');
const ground = fs.existsSync(path.join(CACHE, 'unit-ground.json')) ? json(path.join(CACHE, 'unit-ground.json')) : {};
const boxed = p => { const m = /^assets\/(.+)\/([^/]+?)(?:\.webp)?$/.exec(p || ''); return !m || box?.files[m[1]]?.[m[2]] != null; };
const unitsIx = read('units.json');
const jp = s => /[぀-ヿ㐀-鿿]/.test(s || '');
const HELP = {
  icon: 'its picture: units tools/ffbe-units.mjs art, items tools/ffbe-icons.mjs, or fetch it with tools/remote-zip.py', sprite: 'the still picture (same as icon)', anim: 'animations: tools/ffbe-anim.py, then tools/ffbe-ground.py and ffbe-feet.py',
  'forms › still': 'the form\'s still picture: tools/ffbe-forms.mjs', 'forms › anim': 'tools/ffbe-anim.py', 'forms › idle': 'tools/ffbe-anim.py', 'forms › battle': 'tools/ffbe-anim.py', skills: 'no abilities: is its ability table in the cache? (eo-update.mjs pull)',
  banner: 'no banner: the card and page show its name on a plate', art: 'no banner: the page shows its units on a plate', start: 'no date: lists put it last', release: 'no date: lists put it last', kit: 'run tools/ffbe-kit.mjs', roles: 'run tools/ffbe-team.mjs build',
};
const extra = {
  unit: (id, r) => { const out = [], key = r.only === 'eo' || /^(81|82)/.test(id) ? `eo-${r.id.replace(/^eo-/, '')}` : id;
    if (!r.shiftOf && !team[key] && !team[id]) out.push('no Team Builder profile: tools/ffbe-team.mjs build');
    for (const f of r.forms || []) { if (f.anim && !ground[f.anim.replace('assets/units/', '')]) out.push(`its stand is a guess (${f.label}): tools/ffbe-ground.py, then ffbe-feet.py, then the units build`); if (f.id && !atk[f.id]) out.push(`no attack animation (${f.label}): tools/ffbe-attack.py`); }
    const twin = unitsIx && !r.shiftOf && Object.entries(unitsIx.rows).find(([o, x]) => o !== id && x[0] === r.name && o.slice(0, 7) === id.slice(0, 7) && !unitsIx.shiftOf?.[o] && !unitsIx.shiftOf?.[id]);
    if (twin) out.push(`stands in the list twice (${twin[0]}): is one the other's Brave Shift form? (ffbe-units.mjs shiftOf)`);
    return out; },
  event: (id, r) => (boxed(r.banner) ? [] : ['its banner has no measured edge: tools/ffbe-art-box.py']),
  summon: (id, r) => (boxed(r.art) ? [] : ['its banner has no measured edge: tools/ffbe-art-box.py']),
  eoSummon: (id, r) => [boxed(r.art) ? null : 'its banner has no measured edge: tools/ffbe-art-box.py', r.release > '2025-10-31' ? `dated ${r.release}, after Japan closed: the day it was added, or a new summon?` : null].filter(Boolean),
};
const fresh = [];
for (const [kind, m] of records) for (const [id, r] of m) if (isNew(kind, id)) {
  const list = [...(lacks.get(`${kind} ${id}`) || [])].map(k => `no ${k}${HELP[k] ? ` (${HELP[k]})` : ''}`);
  if (jp(nameOf(r))) list.push('its name is still Japanese: tools/jp-en-unofficial.json');
  list.push(...(extra[kind]?.(id, r) || []));
  if (['unit', 'item', 'event', 'visionCard'].includes(kind) && !r.shiftOf && !search.includes(JSON.stringify(nameOf(r)).slice(1, -1))) list.push('not in the search: tools/ffbe-search.mjs');
  fresh.push({ kind, id, name: nameOf(r), page: TEMPLATES[kind].page?.(r), side: TEMPLATES[kind].side || (r.only === 'eo' ? 'offline' : null), list: [...new Set(list)] });
}

/* ---------- opening pages ---------- */
async function browser(list, title, script = 'check-pages', extra = []) {
  // the pages are independent of each other: three browsers share them (2026-12-21; the tab check stays one, it measures frame by frame)
  const parts = script === 'check-pages' ? Math.min(3, Math.ceil(list.length / 20)) : 1;
  console.log(`${title}: ${list.length} pages …`);
  const win = p => p.replace(/\\/g, '/');
  const codes = await Promise.all(Array.from({ length: parts }, (_, n) => new Promise(done => {
    const dir = parts > 1 ? path.join(CACHE, `check-part-${n}`) : CACHE;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${script}.json`), JSON.stringify(list.filter((_, k) => k % parts === n)));
    const r = spawn('docker', ['run', '--rm', '--network', 'container:ffbe-companion', '-e', 'HOME=/root', '-v', `${win(path.join(ROOT, 'tools'))}:/t:ro`, '-v', `${win(dir)}:/c`, ...extra, 'ffbe-pw', 'python', `/t/${script}.py`], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MSYS_NO_PATHCONV: '1' } }); let out = '';
    for (const s of [r.stdout, r.stderr]) s.on('data', d => { if (parts > 1) out += d; else process.stdout.write(d); });
    r.on('error', () => { console.error('Docker is not running, or the ffbe-companion container or the ffbe-pw image is missing.'); done(1); });
    r.on('close', code => { if (parts > 1) console.log(`part ${n + 1} of ${parts}: ${out.trim()}`); done(code ?? 1); });
  })));
  return Math.max(...codes);
}
if (cmd === 'tabs') {
  const routes = process.argv.slice(3).filter(a => !a.startsWith('--old='));
  const old = process.argv.find(a => a.startsWith('--old='))?.slice(6); // a folder with earlier app files: does the check still find their faults?
  const all = routes.length ? routes : ['box/216000207', 'unit/100005905', 'unit/216000207', 'esper/1', 'team', 'team?ev=the-ambitious-engineer-and-the-darkening-cloud', 'units', 'items', 'skills', 'banners', 'events', 'expeditions', 'event/the-fleeting-fate-of-the-jumi', 'account'];
  process.exit(await browser(all.map(route => ({ route, side: 'official' })), 'Pressing tabs', 'check-tabs', old ? ['-e', 'OLD=1', '-v', `${path.resolve(old).replace(/\\/g, '/')}:/old:ro`] : []));
}
if (cmd === 'pages') {
  const per = +process.argv[3] || 5, list = [];
  const put = (kind, id, r) => { const T = TEMPLATES[kind]; if (!T.page) return; const route = T.page(r); for (const side of T.side ? [T.side] : ['official', 'offline']) list.push({ kind, side, route }); };
  // the pages that are not a record's: lists and tools, on both sides, with My Box empty and filled (My Box failed for a day
  // without any check opening it: 2026-12-13)
  for (const side of ['official', 'offline']) {
    for (const route of ['', 'units', 'items', 'item/lapis', 'bestiary', 'skills', 'banners', 'events', 'shops', 'visioncards', 'espers', 'expeditions', 'team', 'about', 'search?q=rain', 'account', 'account?tab=units', 'account?tab=story', 'map', 'map?w=1&r=11', 'account?tab=events', 'account?tab=records', 'account?tab=custom', 'account?tab=save', 'box']) list.push({ kind: 'main page', side, route });
    for (const route of ['box', 'box/100000102', 'box/216000207', 'team']) list.push({ kind: 'main page, filled box', side, route, box: true, ...(route.startsWith('box') ? { expect: route.includes('0102') ? 'Rain' : 'Jill Warrick' } : {}) });
  }
  for (const x of fresh) put(x.kind, x.id, records.get(x.kind).get(x.id));
  for (const [kind, m] of records) { const l = [...m.values()]; for (let i = 0; i < per && l.length; i++) put(kind, '', l[Math.floor(Math.random() * l.length)]); }
  process.exit(await browser(list, 'Opening pages'));
}
if (cmd === 'broken') {
  // the fullest record of each kind, so that every part of the page is there to fail
  const list = [];
  for (const [kind, m] of records) {
    const T = TEMPLATES[kind];
    const full = [...m].map(([id, r]) => [id, r, Object.keys(T.fields).filter(k => !empty(r[k])).length * 1e6 + Math.min(JSON.stringify(r).length, 9e4)]).sort((a, b) => b[2] - a[2])[0];
    if (!full) continue;
    const dir = { unit: /^(81|82)/.test(full[0]) ? 'offline/units' : 'units', item: 'items', eoItem: 'offline/items', event: 'events', battles: 'battles', fights: 'fights', teamEvent: 'team-events', enemy: 'bestiary', eoEvent: 'offline/events', summon: 'summons', eoSummon: 'offline/banners', eoShop: 'offline/shops', visionCard: 'visioncards', esper: 'espers' }[kind];
    const route = T.page ? T.page(full[1]) : `event/${full[0]}`, side = T.side || 'official', grouped = kind === 'enemy' || kind === 'fights', file = grouped ? groupFile(dir, full[0]) : `data/${dir}/${full[0]}.json`, inside = grouped ? { inside: full[0] } : {};
    for (const k of Object.keys(T.fields)) list.push({ kind, side, route, file, ...inside, drop: k });
    for (const [l, tpl] of Object.entries(T.of || {})) for (const k of Object.keys(tpl)) list.push({ kind, side, route, file, ...inside, drop: k, of: l });
    for (const [w, tpl] of Object.entries(T.within || {})) for (const k of Object.keys(tpl)) list.push({ kind, side, route, file, ...inside, drop: k, of: w });
  }
  process.exit(await browser(list, 'Taking fields away'));
}

/* ---------- the report ---------- */
for (const n of notes) console.log(n);
console.log(`${total} records checked against ${Object.keys(TEMPLATES).length} templates: ${[...records].map(([k, m]) => `${m.size} ${TEMPLATES[k].label}${m.size === 1 ? '' : 's'}`).join(', ')}.`);
for (const [k, n] of unknown) console.log(`  note: ${n} records have a field the template doesn't name: ${k} (add it to site/app/template.js if a page uses it)`);
if (fresh.length) {
  console.log(`\nNEW since the last "accept": ${fresh.length}`);
  for (const x of fresh.slice(0, 80)) console.log(`  ${x.list.length ? '!' : '✓'} ${TEMPLATES[x.kind].label} ${x.name} (${x.id})${x.page ? `  #/${x.page}` : ''}${x.list.map(l => `\n      - ${l}`).join('')}`);
  if (fresh.length > 80) console.log(`  … and ${fresh.length - 80} more`);
  console.log(`  ${fresh.filter(x => !x.list.length).length} complete, ${fresh.filter(x => x.list.length).length} lack something. Next: node tools/check.mjs pages, then node tools/check.mjs accept`);
} else if (!first) console.log('Nothing new since the last "accept".');
if (errors.size) {
  console.log(`\nWRONG: ${errors.size} kinds of mistake, ${[...errors.values()].reduce((a, s) => a + s.size, 0)} records`);
  for (const [what, where] of [...errors].sort((a, b) => b[1].size - a[1].size).slice(0, 40)) console.log(`  ${where.size} × ${what}\n      ${[...where].slice(0, 4).join('\n      ')}`);
  process.exit(1);
}
console.log('\nEvery record follows its template.');
// the searches that must keep working (tools/check-search.mjs, 2026-12-17)
console.log('');
const sr = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'check-search.mjs')], { stdio: 'inherit' });
// the Team Builder's gear picker, the party rules and duplicate units (tools/check-gear.mjs, 2026-12-17)
const gr = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'check-gear.mjs')], { stdio: 'inherit' });
// the other languages (2026-12-18): placeholders, numbers and names in the texts; no number lost and no English left in an effect line
let langBad = 0;
for (const l of ['ja', 'id', 'es']) for (const [tool, ...args] of [['lang-check.mjs', l], ['fx-cover.mjs', l, '0']]) {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', tool), ...args], { encoding: 'utf8' }), out = (r.stdout || '').trim().split('\n');
  console.log(out.at(-1)); if (r.status) { langBad++; console.log(out.filter(x => /^FAULT|left:|lost:/.test(x)).slice(0, 8).join('\n') || r.stderr); }
}
// is everything the sources have on the site, and does it link up (tools/check-links.mjs, 2026-12-17)
console.log('');
const lr = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'check-links.mjs')], { stdio: 'inherit' });
// sections: what the new Exvius Offline release moved, and is everything here where it has it (tools/eo-moves.mjs, 2026-12-31)
console.log('');
const mr = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'eo-moves.mjs')], { stdio: 'inherit' });
if (sr.status || gr.status || lr.status || mr.status || langBad) process.exit(1);
