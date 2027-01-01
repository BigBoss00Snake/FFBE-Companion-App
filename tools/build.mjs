// build.mjs: one command for everything. New events, units, summons and items need no other step.
//
//   node tools/build.mjs                   build the site's data from what is in tools/cache, in the right order, until a second
//                                          round changes nothing; refresh the picture tables; then check every record
//   node tools/build.mjs new               first move to the newest Exvius Offline release (tools/eo-update.mjs pull), then the same
//   node tools/build.mjs from <step>       start at a step: items gear units offline extras team tiers jptext kit save icons eo-items recipes
//                                          tidy-text release-dates search
// Stops at the first step that fails and shows its message. The data before the build is kept in tools/cache/data-before, and
// put back when a step fails, so a broken build never reaches the site.
// "new" and the picture tables use Docker (images node:22-alpine and ffbe-ocr); without it the commands to run are printed.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), ASSETS = path.join(ROOT, 'site', 'games', 'ffbe', 'assets');
const CACHE = path.join(ROOT, 'tools', 'cache'), BEFORE = path.join(CACHE, 'data-before');
const STEPS = [['items', 'ffbe-items', 'build'], ['gear', 'ffbe-gear'], ['units', 'ffbe-units', 'build'], ['offline', 'ffbe-offline', 'build'], ['extras', 'ffbe-extras', 'build'], ['rules', 'ffbe-rules'], ['team', 'ffbe-team', 'build'],
  ['tiers', 'ffbe-tiers'], ['jptext', 'ffbe-jptext'], ['kit', 'ffbe-kit'], ['save', 'ffbe-save', 'build'], ['ways', 'unit-ways'], ['ex', 'unit-ex'], ['lb-choice', 'eo-lb-choice'], ['bios', 'unit-bios'], ['icons', 'ffbe-icons'], ['eo-items', 'eo-items'], ['bestiary', 'ffbe-bestiary'], ['recipes', 'ffbe-recipes'], ['story', 'ffbe-story', 'build'], ['story-info', 'ffbe-story-info', 'build'], ['tidy-text', 'tidy-text'], ['release-dates', 'release-dates'], ['handbook', 'ffbe-handbook'], ['itemtags', 'ffbe-itemtags'], ['skills', 'ffbe-skills'], ['weapon-enh', 'ffbe-weapon-enh'], ['search', 'ffbe-search'], ['lang', 'ffbe-lang'], ['lang-guides', 'ffbe-lang-guides']];
const AGAIN = 'offline'; // a later round starts here: role ratings read ability texts that jptext translates after them
const arg = process.argv[2], win = p => p.replace(/\\/g, '/');
const docker = (image, ...cmd) => {
  const r = spawnSync('docker', ['run', '--rm', '-v', `${win(ROOT)}:/work`, '-w', '/work', image, ...cmd], { stdio: 'inherit', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  return r.error ? null : r.status;
};
const byHand = (image, ...cmd) => `docker run --rm -v "${win(ROOT)}:/work" -w /work ${image} ${cmd.map(c => (/\s/.test(c) ? `"${c}"` : c)).join(' ')}`;

if (arg === 'new') {
  const cmd = ['node:22-alpine', 'sh', '-c', 'apk add --no-cache python3 libwebp-tools >/dev/null && node tools/eo-update.mjs pull'];
  console.log('== newest Exvius Offline release');
  const s = docker(...cmd);
  if (s !== 0) { console.error(s === null ? `Docker is not running. Start it, or run:\n  ${byHand(...cmd)}` : 'The update did not finish: nothing was built.'); process.exit(1); }
}
const start = arg === 'from' ? STEPS.findIndex(s => s[0] === process.argv[3]) : 0;
if (start < 0 || (arg && !['new', 'from'].includes(arg))) { console.error(`usage: node tools/build.mjs [new | from <${STEPS.map(s => s[0]).join('|')}>]`); process.exit(1); }

/* the picture tables: which pictures they don't know yet */
const files = (d, re = /\.(webp|png)$/) => (fs.existsSync(d) ? fs.readdirSync(d).filter(f => re.test(f)) : []);
const readJson = p => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return {}; } };
function pictures() {
  const ground = readJson(path.join(CACHE, 'unit-ground.json')), feet = readJson(path.join(CACHE, 'unit-feet.json')), box = readJson(path.join(DATA, 'art-box.json')).files || {};
  const U = path.join(ASSETS, 'units'), moving = ['anim', 'idle'].flatMap(d => files(path.join(U, d)).map(f => `${d}/${f}`));
  const art = ['banners', 'events', 'summons', 'offline/summons', 'offline/events'].flatMap(d => files(path.join(ASSETS, d)).filter(f => box[d]?.[f.replace(/\.webp$/, '')] == null));
  const jobs = [];
  if (moving.some(f => !(f in ground))) jobs.push('ffbe-ground.py');
  if (jobs.length || moving.some(f => !(f in feet))) jobs.push('ffbe-feet.py');
  if (art.length) jobs.push('ffbe-art-box.py');
  for (const j of jobs) {
    const cmd = ['ffbe-ocr', 'python', '-I', `tools/${j}`];
    console.log(`== pictures: ${j}`);
    if (docker(...cmd) !== 0) console.log(`  not done. With Docker running:\n  ${byHand(...cmd)}`);
  }
}

const print = dir => { // a fingerprint of all data, to see when a round changes nothing
  const h = createHash('sha1'), walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else h.update(e.name).update(fs.readFileSync(p)); } };
  walk(dir);
  return h.digest('hex');
};
fs.rmSync(BEFORE, { recursive: true, force: true });
fs.cpSync(DATA, BEFORE, { recursive: true });
const round = from => {
  for (const [name, tool, ...args] of STEPS.slice(from)) {
    const t = Date.now(), r = spawnSync(process.execPath, ['--max-old-space-size=4096', path.join(ROOT, 'tools', `${tool}.mjs`), ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
    const out = `${r.stdout || ''}${r.stderr || ''}`;
    fs.writeFileSync(path.join(CACHE, `build-${name}.log`), out);
    if (r.status !== 0) {
      console.error(`\n✗ ${name} failed (all of it: tools/cache/build-${name}.log)\n${out.trim().split('\n').slice(-12).join('\n')}`);
      fs.rmSync(DATA, { recursive: true, force: true });
      fs.cpSync(BEFORE, DATA, { recursive: true });
      console.error('\nThe data is as it was before this build.');
      process.exit(1);
    }
    const warn = out.split('\n').filter(l => /left empty|MISSING|not found|warning/i.test(l)).slice(0, 6);
    console.log(`  ${name.padEnd(14)} ${((Date.now() - t) / 1000).toFixed(0)}s${warn.length ? `\n${warn.map(w => `      ${w.trim().slice(0, 200)}`).join('\n')}` : ''}`);
  }
};
pictures();
console.log('== build');
round(start);
for (let i = 2, was = print(DATA); ; i++) {
  console.log(`== round ${i}`);
  round(Math.max(start, STEPS.findIndex(s => s[0] === AGAIN)));
  const now = print(DATA);
  if (now === was) { console.log('  nothing changed: done'); break; }
  if (i >= 5) { console.log('  still changing after 5 rounds: two steps are undoing each other\'s work'); break; }
  was = now;
}
// the gear step reads which items the offline app gives (item-sources.json), which is written after it: once more at the end
{ const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'ffbe-gear.mjs')], { cwd: ROOT, encoding: 'utf8' }); if (r.status) { console.error(r.stderr); process.exit(1); } }
console.log('== check');
const c = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'check.mjs')], { stdio: 'inherit' });
if (c.status) process.exit(c.status);
console.log('\nNext: node tools/check.mjs pages   (opens the new pages), then   node tools/check.mjs accept');
