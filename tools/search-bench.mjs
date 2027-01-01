// search-bench.mjs: how well the search copes with the way people really type (owner, 2026-12-31). Read-only.
//   node tools/search-bench.mjs [each]     each: how many names per kind of mistake (default 120). -v lists the misses
// Takes real names and spoils them: no spaces, a space too many, one or two typos, a name half typed with a typo, by sound,
// words in another order. Counts how often the right name is first, among the first 5, or found at all.
import fs from 'node:fs';
import path from 'node:path';
import { search, unpackEntries, norm } from '../site/app/search-index.js';
const DATA = path.resolve(import.meta.dirname, '..', 'site', 'games', 'ffbe', 'data');
const E = unpackEntries(JSON.parse(fs.readFileSync(path.join(DATA, 'search.json'), 'utf8')), '');
let r = 11; const rnd = n => { r = (r * 48271) % 2147483647; return r % n; };
const N = +process.argv.find(a => /^\d+$/.test(a)) || 120, V = process.argv.includes('-v');
const pool = E.filter(e => ['Unit', 'Equipment', 'Materia', 'Item', 'Vision Card', 'Esper', 'Enemy', 'Event'].includes(e.type) && /^[\x20-\x7e]{5,32}$/.test(e.name) && !/\d|fragment|recipe/i.test(e.name));
const U = pool.filter(e => e.type === 'Unit'), any = () => (rnd(2) ? U[rnd(U.length)] : pool[rnd(pool.length)]);
const L = 'abcdefghijklmnopqrstuvwxyz';
const typo = s => { // not on a space; letters only
  for (;;) { const i = 1 + rnd(s.length - 1), c = s[i], k = rnd(4); if (!/[a-z]/.test(c)) continue;
    if (k === 0) return s.slice(0, i) + s.slice(i + 1); if (k === 1) return s.slice(0, i) + L[rnd(26)] + s.slice(i + 1);
    if (k === 2) return s.slice(0, i) + c + s.slice(i); if (/[a-z]/.test(s[i + 1] || '') && s[i + 1] !== c) return s.slice(0, i) + s[i + 1] + c + s.slice(i + 2); } };
const sound = s => { const t = s.replace(/ph/g, 'f').replace(/([a-z])\1/g, '$1').replace(/ck/g, 'k').replace(/x/g, 'ks').replace(/y\b/g, 'ie').replace(/c(?=[aou])/g, 'k'); return t === s ? null : t; };
const KINDS = {
  'no spaces': n => (n.includes(' ') ? n.replace(/ /g, '') : null),
  'no apostrophe or dash': (n, e) => (/[a-z]['’.-][a-z]/i.test(e.name) ? norm(e.name.replace(/['’.-]/g, '')) : null),
  'extra space': n => { const i = 2 + rnd(Math.max(1, n.length - 4)); return /[a-z][a-z]/.test(n.slice(i - 1, i + 1)) ? n.slice(0, i) + ' ' + n.slice(i) : null; },
  'one typo': n => typo(n), 'two typos': n => (n.length >= 9 ? typo(typo(n)) : null),
  'typo, no spaces': n => (n.includes(' ') && n.length >= 8 ? typo(n.replace(/ /g, '')) : null),
  'half typed + typo': n => (n.length >= 10 ? typo(n.slice(0, Math.ceil(n.length * 0.7)).trim()) : null),
  'by sound': n => sound(n), 'words swapped': n => { const w = n.split(' '); return w.length === 2 ? `${w[1]} ${w[0]}` : null; },
};
let bad = 0; const all = [0, 0, 0, 0], times = [];
for (const [k, f] of Object.entries(KINDS)) {
  const c = [0, 0, 0], miss = []; let n = 0;
  for (let t = 0; n < N && t < N * 60; t++) {
    const e = any(), name = norm(e.name), q = f(name, e); if (!q || q === name) continue; n++;
    const t0 = performance.now(), res = search(E, q); times.push(performance.now() - t0);
    const at = res.findIndex(x => norm(x.entry.name) === name);
    if (at === 0) c[0]++; if (at >= 0 && at < 5) c[1]++; else miss.push(`${q} → ${e.name} (${at < 0 ? 'not found' : `no. ${at + 1}`}; first: ${res[0]?.entry.name ?? '-'})`); if (at >= 0) c[2]++;
  }
  c.forEach((x, i) => (all[i] += x)); all[3] += n;
  const p = x => `${Math.round(x / n * 100)}%`.padStart(5);
  console.log(`${k.padEnd(24)}${String(n).padStart(4)}   first ${p(c[0])}   top 5 ${p(c[1])}   found ${p(c[2])}`); if (V) miss.slice(0, 12).forEach(m => console.log('     ' + m));
}
times.sort((a, b) => a - b);
console.log(`all: first ${(all[0] / all[3] * 100).toFixed(1)}%, top 5 ${(all[1] / all[3] * 100).toFixed(1)}%, found ${(all[2] / all[3] * 100).toFixed(1)}%; ${times[times.length >> 1].toFixed(0)} ms typical, ${times[Math.floor(times.length * .95)].toFixed(0)} ms slow ones`);
if (all[1] / all[3] < 0.9) { console.log('search bench: below 90% in the first 5'); bad = 1; } process.exitCode = bad;
