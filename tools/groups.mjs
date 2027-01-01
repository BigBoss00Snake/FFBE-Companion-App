// groups.mjs: small records kept together in 64 files (site/app/i18n-key.js groupFile), so the site has fewer files to
// upload and serve. Started when v1.2.0 passed the 65,535 files an Android app can hold; since v1.3.0 the app packs the site itself.
import fs from 'node:fs';
import path from 'node:path';
import { groupFile } from '../site/app/i18n-key.js';

export function writeGroups(DATA, dir, records) {
  const files = new Map(Array.from({ length: 64 }, (_, i) => [`data/${dir}/${String(i).padStart(2, '0')}.json`, {}]));
  for (const [id, r] of Object.entries(records)) files.get(groupFile(dir, id))[id] = r;
  const out = path.join(DATA, dir);
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  for (const [f, o] of files) fs.writeFileSync(path.join(DATA, '..', f), JSON.stringify(o));
}
export const readGroups = (DATA, dir) => { const p = path.join(DATA, dir); return fs.existsSync(p) ? Object.assign({}, ...fs.readdirSync(p).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(p, f), 'utf8')))) : {}; };
