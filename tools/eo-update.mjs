// eo-update.mjs: keep the Exvius Offline side of the site on the fan project's newest release
// (github.com/Elvlin/exvius-offline). The pinned release lives in tools/exvius-offline.json.
//
//   node tools/eo-update.mjs check        is there a newer release than the pinned one? (exit code 10 when there is;
//                                         in GitHub Actions it also writes newer/tag/date to $GITHUB_OUTPUT and the
//                                         release notes to eo-release.md, for .github/workflows/eo-check.yml)
//   node tools/eo-update.mjs art          fetch only the banner pictures the site still lacks, for the pinned release
//   node tools/eo-update.mjs pull [tag]   move the pin to the newest release (or <tag>) and fetch everything the
//                                         build reads: the repository files at the new commit, the summon pools and
//                                         repository banner art, the data-pack index, the newest unit and text tables
//                                         from the packs, and the summon / event banner pictures the site lacks
//                                         (converted to WebP). Then run the build chain (see README).
//
// Needs node 22, python3 (tools/remote-zip.py reads members of the multi-GB release packs by HTTP range requests,
// never downloading a whole pack) and cwebp. In Docker:
//   docker run --rm -v "%CD%:/work" -w /work node:22-alpine sh -c "apk add --no-cache python3 libwebp-tools >/dev/null && node tools/eo-update.mjs pull"
// Exvius Offline data and files are used from the FFBE Offline repo, with the permission of its author (Elvlin).
import fs from 'node:fs/promises';
import { existsSync, readFileSync, readdirSync, statSync, rmSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const PIN_FILE = path.join(ROOT, 'tools', 'exvius-offline.json');
const OFF = path.join(ROOT, 'tools', 'cache', 'offline');
const ASSETS = path.join(ROOT, 'site', 'games', 'ffbe', 'assets', 'offline');
const UA = 'ffbe-companion-data-build/1.0 (fan reference site; low request rate)';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJson = async p => JSON.parse(await fs.readFile(p, 'utf8'));

async function get(url, { json = false, tries = 4, ok404 = false } = {}) {
  for (let i = 1; ; i++) {
    try {
      // GitHub Actions passes its token, so the shared runner addresses don't hit the anonymous API limit
      const auth = process.env.GITHUB_TOKEN && url.startsWith('https://api.github.com/') ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: json ? 'application/vnd.github+json' : '*/*', ...auth } });
      if (ok404 && r.status === 404) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return json ? await r.json() : Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await sleep(1500 * i);
    }
  }
}
const run = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, stdio: 'inherit' });

async function latestRelease(repo, tag) {
  const rel = await get(`https://api.github.com/repos/${repo}/releases/${tag ? `tags/${tag}` : 'latest'}`, { json: true });
  let c = await get(`https://api.github.com/repos/${repo}/commits/${rel.tag_name}`, { json: true });
  // A tag can sit on the wrong commit: v0.2.11's points at "Release Exvius Offline v0.2.10 and data r53" (10b934f);
  // the real release is c0f75f1, "Release Exvius Offline v0.2.11 and data r54" (2026-12-17). Built from the tag, the
  // site had v0.2.10's summons (no restored Step-Ups). So the commit whose message names this release wins.
  const named = m => new RegExp(`^Release Exvius Offline ${rel.tag_name.replace(/\./g, '\\.')}\\b`).test(m || '');
  if (!named(c.commit.message)) {
    const recent = await get(`https://api.github.com/repos/${repo}/commits?per_page=30`, { json: true });
    const hit = recent.find(x => named(x.commit.message));
    if (hit) { log(`the tag ${rel.tag_name} is on ${c.sha.slice(0, 7)} ("${c.commit.message.split('\n')[0]}"); using ${hit.sha.slice(0, 7)} ("${hit.commit.message.split('\n')[0]}")`); c = hit; }
    else log(`warning: no commit names ${rel.tag_name}; using the tag's ${c.sha.slice(0, 7)} ("${c.commit.message.split('\n')[0]}")`);
  }
  return { tag: rel.tag_name, commit: c.sha, date: c.commit.committer.date.slice(0, 10), notes: rel.body || '' };
}

// every release after the pinned one, oldest first: a jump from v0.2.6 to v0.2.11 skips v0.2.7 and v0.2.10, whose notes
// name most of the new content (2026-12-17). Written to tools/cache/offline/release-notes.md for tools/check-links.mjs.
const vcmp = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
async function notesSince(repo, pinned, upTo) {
  const list = await get(`https://api.github.com/repos/${repo}/releases?per_page=30`, { json: true });
  const keep = list.filter(r => vcmp(r.tag_name, pinned) > 0 && (!upTo || vcmp(r.tag_name, upTo) <= 0)).sort((a, b) => vcmp(a.tag_name, b.tag_name));
  const md = keep.map(r => `# ${r.tag_name} (${r.published_at.slice(0, 10)})\n\n${r.body || ''}`).join('\n\n');
  await fs.mkdir(OFF, { recursive: true });
  await fs.writeFile(path.join(OFF, 'release-notes.md'), `<!-- Exvius Offline releases after ${pinned}${upTo ? ` up to ${upTo}` : ''} -->\n\n${md}\n`);
  return { tags: keep.map(r => r.tag_name), md };
}

async function cmdCheck() {
  const pin = await readJson(PIN_FILE);
  const rel = await latestRelease(pin.repo);
  const newer = rel.commit !== pin.commit;
  if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, `newer=${newer}\ntag=${rel.tag}\ndate=${rel.date}\npinned=${pin.version}\n`);
  if (!newer) { log(`up to date: ${pin.version} (${pin.commit.slice(0, 7)})`); return; }
  if (process.env.GITHUB_ACTIONS) await fs.writeFile(path.join(ROOT, 'eo-release.md'), [
    `[Exvius Offline ${rel.tag}](https://github.com/${pin.repo}/releases/tag/${rel.tag}) was released on ${rel.date}. This site is built from ${pin.version} (${pin.date}).`,
    '', '**To update** (on the PC with the project folder, after a backup of `site/games/ffbe/data` and `assets/offline`):', '',
    '```', 'node tools/build.mjs new', 'node tools/check.mjs pages', 'node tools/check.mjs accept', '```',
    '', 'The first fetches the release, builds everything and lists what is new, what it lacks, and which summons, events and units moved to another season; the second opens the new pages; the third marks them as known (README, Adding new content).',
    '', '<details><summary>Release notes</summary>', '', rel.notes.slice(0, 60000), '', '</details>'].join('\n'));
  log(`newer release: ${rel.tag} (${rel.commit.slice(0, 7)}, ${rel.date}); pinned ${pin.version} (${pin.commit.slice(0, 7)}, ${pin.date})`);
  // the notes of EVERY release since the pinned one, not just the newest (2026-12-17)
  const all = await notesSince(pin.repo, pin.version, rel.tag);
  log(`${all.tags.length} release(s) since ${pin.version}: ${all.tags.join(', ')} (notes in tools/cache/offline/release-notes.md)`);
  console.log(all.md.split('\n').slice(0, 120).join('\n'));
  process.exitCode = 10;
}

async function cmdPull(tag) {
  const pin = await readJson(PIN_FILE);
  const rel = await latestRelease(pin.repo, tag);
  const oldDir = path.join(OFF, pin.commit.slice(0, 12));
  const newDir = path.join(OFF, rel.commit.slice(0, 12));
  const raw = f => `https://raw.githubusercontent.com/${pin.repo}/${rel.commit}/${f}`;
  log(`moving ${pin.version} → ${rel.tag} (${rel.commit.slice(0, 7)}, ${rel.date})`);
  await fs.mkdir(newDir, { recursive: true });
  // the notes of every release in between, for tools/check-links.mjs (kept from the first pull when re-pulling the same tag)
  if (vcmp(rel.tag, pin.version) > 0) await notesSince(pin.repo, pin.version, rel.tag);

  // 1. every repository file the tools read: the same set the pinned cache holds (pools come in step 3)
  const names = existsSync(oldDir) ? readdirSync(oldDir).filter(n => !n.startsWith('source__server__summon__full__') && !/^release__notes-/.test(n)) : [];
  const files = [...new Set([...names.map(n => n.replace(/__/g, '/')), 'data/latest.json', `release/notes-${rel.tag}.md`])];
  let got = 0, gone = [];
  for (const f of files) {
    const out = path.join(newDir, f.replace(/\//g, '__'));
    if (existsSync(out)) continue;
    const buf = await get(raw(f), { ok404: true });
    if (!buf) { gone.push(f); continue; }
    await fs.writeFile(out, buf); got++;
    await sleep(40);
  }
  log(`repository files: ${got} fetched${gone.length ? `, ${gone.length} no longer in the repository: ${gone.join(', ')}` : ''}`);

  // 1b. the data pointer can lag behind its own release: v0.2.11's tagged commit says data r53, while the release ships
  // exvius-content-r54.zip and main's data/latest.json names it (2026-12-17). Take main's pointer when it is newer and
  // every pack it names is a download of this release or an earlier one.
  {
    const here = await readJson(path.join(newDir, 'data__latest.json'));
    const buf = await get(`https://raw.githubusercontent.com/${pin.repo}/main/data/latest.json`, { ok404: true });
    const main = buf ? JSON.parse(buf.toString('utf8')) : null;
    const tagOf = u => (String(u).match(/\/releases\/download\/([^/]+)\//) || [])[1];
    if (main && main.revision > here.revision && main.packs.every(p => tagOf(p.url) && vcmp(tagOf(p.url), rel.tag) <= 0)) {
      await fs.writeFile(path.join(newDir, 'data__latest.json'), JSON.stringify(main));
      log(`data pointer: r${here.revision} in the tagged commit, r${main.revision} on main for the same release: using r${main.revision}`);
    }
  }

  // 2. the new pin (the build tools read it from here on)
  const latest = await readJson(path.join(newDir, 'data__latest.json'));
  const next = { ...pin, commit: rel.commit, version: rel.tag, date: rel.date, dataRevision: latest.revision, unitTable: `F_UNIT_MST-r${latest.revision}.ndjson`,
    ...(rel.commit !== pin.commit ? { previous: { commit: pin.commit, version: pin.version } } : {}) }; // the release before: tools/eo-moves.mjs compares the two
  await fs.writeFile(PIN_FILE, JSON.stringify(next, null, 2) + '\n');
  log(`pin: ${next.version}, data revision ${next.dataRevision}`);

  // 3. summon pools and the banner art the repository ships
  run('node', ['tools/ffbe-offline.mjs', 'fetch']);

  // 4. the data packs: their index, then the newest copy of each table the tools read (later packs override earlier)
  const packsIndex = path.join(OFF, 'packs-index.json');
  run('python3', ['-I', 'tools/remote-zip.py', 'list', path.join(newDir, 'data__latest.json'), packsIndex]);
  const packs = Object.values(await readJson(packsIndex));
  const newest = member => { let hit = null; for (const p of packs) if (p.entries.some(e => e.name === member)) hit = p; return hit; };
  const tables = readdirSync(path.join(OFF, 'text')).filter(n => n.endsWith('.ndjson'));
  const sources = { ...(pin.tables || {}) };
  for (const t of tables) {
    const member = [`static/text_decoded/${t}`, `static/mst_decoded/${t}`].find(m => newest(m));
    if (!member) { log(`table ${t}: in no pack, kept`); continue; }
    const p = newest(member);
    if (sources[t] === p.url && existsSync(path.join(OFF, 'text', t))) continue;
    run('python3', ['-I', 'tools/remote-zip.py', 'get', p.url, member, path.join(OFF, 'text', t)]);
    sources[t] = p.url;
  }
  // Limit Burst levels, ability upgrades, EX steps and chain families, for the units only the offline app has (tools/eo-units.mjs);
  // NV+ costs, and its own vision cards' levels and conditions; and every other table this folder holds already: the equipment
  // and materia tables stayed at content-r49 until 2026-12-21, so new gear had no description, stats or picture
  const held = readdirSync(path.join(OFF, 'packs')).filter(n => /^F_.*_MST\.ndjson$/.test(n));
  for (const t of new Set([...held, 'F_UNIT_CLASS_UP_MST.ndjson', 'F_VISION_CARD_LV_ACQUIRE_MST.ndjson', 'F_VISION_CARD_ABILITY_ACT_COND_MST.ndjson', 'F_LIMITBURST_LV_MST.ndjson', 'F_SUBLIMATION_RECIPE_MST.ndjson', 'F_NV_EX_CLASS_UP_MST.ndjson', 'F_CHAIN_FAMILY_DETAIL_MST.ndjson',
    'F_BEAST_BOARD_PIECE_MST.ndjson', 'F_BEAST_STATUS_MST.ndjson', 'F_BEAST_GROW_MST.ndjson', 'F_BEAST_CP_MST.ndjson' /* espers: tools/esper-board.mjs */])) {
    const p = newest(`static/mst_decoded/${t}`), out = path.join(OFF, 'packs', t);
    if (p && (sources[t] !== p.url || !existsSync(out))) { run('python3', ['-I', 'tools/remote-zip.py', 'get', p.url, `static/mst_decoded/${t}`, out]); sources[t] = p.url; }
  }
  // the story tracker and map: quests, places, switches, strongboxes (tools/ffbe-story.mjs reads its own copies)
  run('node', ['tools/ffbe-story.mjs', 'list']);
  for (const member of readFileSync(path.join(OFF, 'story', 'list.txt'), 'utf8').split('\n').filter(Boolean)) {
    const t = member.split('/').pop(), p = newest(member), out = path.join(OFF, 'story', t);
    if (!p) { log(`story table ${t}: in no pack, kept`); continue; }
    if (sources[`story/${t}`] !== p.url || !existsSync(out)) { run('python3', ['-I', 'tools/remote-zip.py', 'get', p.url, member, out]); sources[`story/${t}`] = p.url; }
  }
  const unitPack = newest('static/mst_decoded/F_UNIT_MST.ndjson');
  const unitOut = path.join(OFF, 'packs', next.unitTable);
  if (unitPack && !existsSync(unitOut)) run('python3', ['-I', 'tools/remote-zip.py', 'get', unitPack.url, 'static/mst_decoded/F_UNIT_MST.ndjson', unitOut]);
  next.tables = sources;
  next.unitTablePack = unitPack?.url || null;
  await fs.writeFile(PIN_FILE, JSON.stringify(next, null, 2) + '\n');

  await fetchArt(next, newDir, packs, packsIndex);
  log('done. Now: node tools/build.mjs (node tools/build.mjs new does both).');
}

// banner pictures the site lacks: summon art not shipped in the repository, and the Vortex banner of every event with no
// page of ours. Each event's file is the one the offline app's own archive names (event_<area>.png, jp_event_<area>_en.png,
// spd_<date>_bn_list_*.png ...), looked up by file name across all packs.
async function fetchArt(pin, dir, packs, packsIndex) {
  const byBase = new Map(), sizes = new Map(); // member -> its size in each pack that holds it, oldest pack first
  for (const p of packs) for (const e of p.entries) if (/\.(png|jpe?g)$/i.test(e.name)) { if (!sizes.has(e.name)) sizes.set(e.name, []); sizes.get(e.name).push(e.usize); }
  for (const p of packs) for (const e of p.entries) { const b = e.name.split('/').pop().toLowerCase(); if (!byBase.has(b)) byBase.set(b, []); byBase.get(b).push(e.name); }
  const pick = (base, prefer) => { const c = byBase.get(String(base).toLowerCase()) || []; return c.find(n => n.includes(prefer)) || c[0] || null; };
  const index = await readJson(path.join(dir, 'source__server__summon__index.json'));
  const archive = await readJson(path.join(dir, 'source__server__event_archive.json'));
  const repoArt = new Set(readdirSync(ASSETS));
  const haveS = new Set(existsSync(path.join(ASSETS, 'summons')) ? readdirSync(path.join(ASSETS, 'summons')) : []);
  const haveE = new Set(existsSync(path.join(ASSETS, 'events')) ? readdirSync(path.join(ASSETS, 'events')) : []);
  // a later pack can bring another picture under the same name (57 summon banners until 2026-12-31): the size of the file each stored
  // picture came from is kept, and when the newest pack's differs, the picture is fetched again
  const sizeFile = path.join(OFF, 'art-sizes.json'), had = existsSync(sizeFile) ? await readJson(sizeFile) : {};
  const stale = (m, name, sub) => { const s = sizes.get(m), t = path.join(OFF, `${sub === 'summons' ? 'summon' : 'event'}-banners`, m.split('/').pop()); return !!s && (had[`${sub}/${name}`] ?? (existsSync(t) ? statSync(t).size : s[0])) !== s.at(-1); };
  const webpOf = a => a.split('/').pop().replace(/\.(png|jpe?g)$/i, '.webp');
  const oldS = [...new Set(index.banners.map(b => b.art?.banner).filter(a => a && haveS.has(webpOf(a))))].map(a => pick(a, 'static_banner/gacha/main')).filter(m => m && stale(m, webpOf(m), 'summons'));
  const wantS = [...new Set(index.banners.map(b => b.art?.banner).filter(a => a && !repoArt.has(a) && !repoArt.has(a.replace(/\.(png|jpe?g)$/i, '.webp')) && !haveS.has(a.replace(/\.(png|jpe?g)$/i, '.webp'))))]
    .map(a => pick(a, 'static_banner/gacha/main')).filter(Boolean);
  // only events with no page of ours use this art (same matching as ffbe-offline.mjs build); the rest show the wiki banner
  const evKeys = new Set(Object.keys((await readJson(path.join(ROOT, 'site', 'games', 'ffbe', 'data', 'events-index.json'))).rows));
  const slug = s => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 90);
  const ownPage = e => { const s = slug(e.name || e.banner_title || ''); return evKeys.has(s) || evKeys.has(`${s}--jp`); };
  // [member in the packs, the name the site stores it under]: events are stored as event_<area>.webp whatever the source is called
  const wantE = (archive.events || []).filter(e => !ownPage(e) && e.area != null)
    .map(e => [pick(e.filename || `event_${e.area}.png`, 'native/en/sd/area') || pick(`event_${e.area}.png`, 'native/en/sd/area'), `event_${e.area}.webp`]).filter(x => x[0] && (!haveE.has(x[1]) || stale(...x, 'events')));
  const wantS2 = [...wantS, ...oldS].map(m => [m, m.split('/').pop().replace(/\.(png|jpe?g)$/i, '.webp')]);
  const boxFile = path.join(ROOT, 'site', 'games', 'ffbe', 'data', 'art-box.json'), box = existsSync(boxFile) ? await readJson(boxFile) : {};
  for (const [kind, pairs, sub] of [['summon', wantS2, 'summons'], ['event', wantE, 'events']]) {
    const want = [...new Set(pairs.map(p => p[0]))];
    if (!pairs.length) { log(`${kind} banners: none missing or replaced`); continue; }
    const list = path.join(OFF, `${kind}-banners.txt`), tmp = path.join(OFF, `${kind}-banners`);
    await fs.writeFile(list, want.join('\n') + '\n');
    for (const m of want) rmSync(path.join(tmp, m.split('/').pop()), { force: true }); // an older pack's copy would be kept
    run('python3', ['-I', 'tools/remote-zip.py', 'getmany', packsIndex, list, tmp, 'newest']);
    let n = 0, again = 0;
    await fs.mkdir(path.join(ASSETS, sub), { recursive: true });
    for (const [m, name] of pairs) {
      const src = path.join(tmp, m.split('/').pop()), out = path.join(ASSETS, sub, name);
      if (!existsSync(src)) continue;
      if (existsSync(out)) { again++; delete box.files?.[`offline/${sub}`]?.[name.replace(/\.webp$/, '')]; } else n++; // measured again by build.mjs
      execFileSync('cwebp', ['-quiet', '-q', '82', src, '-o', out]);
      had[`${sub}/${name}`] = statSync(src).size;
    }
    if (again) await fs.writeFile(boxFile, JSON.stringify(box));
    await fs.writeFile(sizeFile, JSON.stringify(had));
    log(`${kind} banners: ${n} new and ${again} replaced, of ${pairs.length} wanted`);
  }
}

async function cmdArt() {
  const pin = await readJson(PIN_FILE);
  const dir = path.join(OFF, pin.commit.slice(0, 12)), packsIndex = path.join(OFF, 'packs-index.json');
  await fetchArt(pin, dir, Object.values(await readJson(packsIndex)), packsIndex);
  log('done. Now run: node tools/ffbe-offline.mjs build (then extras, and the search index).');
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'check') await cmdCheck();
else if (cmd === 'pull') await cmdPull(arg);
else if (cmd === 'art') await cmdArt();
else { console.error('usage: node tools/eo-update.mjs check | pull [tag] | art'); process.exit(1); }
