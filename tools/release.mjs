// release.mjs: version and build numbers. site/version.json is the single source of truth:
//   { "version": "1.0.0", "build": 1, "date": "2026-12-07" }
// The app shows it (About page, home), the Android app uses version as versionName and build as versionCode,
// Docker images are tagged <version>, build-<build> and latest, and every release file name carries both.
//
//   node tools/release.mjs              show the current version and build
//   node tools/release.mjs patch        1.0.0 -> 1.0.1, build +1   (also: minor, major, or an exact 1.2.3)
//   node tools/release.mjs build        same version, build +1 (a rebuild)
// It also renames the service worker cache (sw.js VERSION = b<build>) so installed apps drop the old copy.
// Then commit, and push the tag it prints (git tag v1.0.1 && git push origin v1.0.1): GitHub builds the release.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const FILE = path.join(ROOT, 'site', 'version.json');
const SW = path.join(ROOT, 'site', 'sw.js');
const cur = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const arg = process.argv[2];
if (!arg) { console.log(`v${cur.version} (build ${cur.build}, ${cur.date})`); process.exit(0); }

let [ma, mi, pa] = cur.version.split('.').map(Number);
let version;
if (arg === 'major') version = `${ma + 1}.0.0`;
else if (arg === 'minor') version = `${ma}.${mi + 1}.0`;
else if (arg === 'patch') version = `${ma}.${mi}.${pa + 1}`;
else if (arg === 'build') version = cur.version;
else if (/^\d+\.\d+\.\d+$/.test(arg)) version = arg;
else { console.error('usage: node tools/release.mjs [patch|minor|major|build|<x.y.z>]'); process.exit(1); }

const next = { version, build: cur.build + 1, date: new Date().toISOString().slice(0, 10) };
fs.writeFileSync(FILE, JSON.stringify(next) + '\n');
const sw = fs.readFileSync(SW, 'utf8').replace(/const VERSION = '[^']*';/, `const VERSION = 'b${next.build}';`);
fs.writeFileSync(SW, sw);
console.log(`v${next.version} (build ${next.build}, ${next.date})`);
console.log(`next: commit, then  git tag v${next.version} && git push origin v${next.version}`);
