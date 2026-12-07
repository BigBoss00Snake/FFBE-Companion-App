// docker-build.mjs: build the Docker image with this build's version and build number (site/version.json).
//   node tools/docker-build.mjs     ->  ffbe-companion:<version>, ffbe-companion:build-<n>, ffbe-companion:latest
//   then: docker run -d --name ffbe-companion -p 8820:80 ffbe-companion:<version>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'site', 'version.json'), 'utf8'));
const tags = [v.version, `build-${v.build}`, 'latest'].flatMap(t => ['-t', `ffbe-companion:${t}`]);
console.log(`Building ffbe-companion v${v.version} (build ${v.build})`);
execFileSync('docker', ['build', '--build-arg', `VERSION=${v.version}`, '--build-arg', `BUILD=${v.build}`, ...tags, ROOT], { stdio: 'inherit' });
console.log(`Done: ffbe-companion:${v.version}, ffbe-companion:build-${v.build}, ffbe-companion:latest`);
