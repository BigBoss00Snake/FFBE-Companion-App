// fx-cover.mjs: how many of the site's effect lines site/app/fx-lang.js can say in Japanese and Indonesian, and what it cannot.
// It also checks that every number of the English is in the translation. Exit 1 when one is lost.
//   node tools/fx-cover.mjs [ja|id] [how many to list] [samples]
import fs from 'node:fs';
import path from 'node:path';
import make from '../site/app/fx-lang.js';
const D = path.join(import.meta.dirname, '..', 'site', 'games', 'ffbe', 'data'), J = p => JSON.parse(fs.readFileSync(p, 'utf8')), [lang = 'ja', nList = 40, nSample = 0] = process.argv.slice(2);
const lines = new Map(), add = s => { for (const x of String(s).split('\n')) if (/[A-Za-z]{2}/.test(x)) lines.set(x.trim(), (lines.get(x.trim()) || 0) + 1); };
const walk = (o, k) => { if (Array.isArray(o)) o.forEach(x => (typeof x === 'string' && /^(fx|effects|lines|was)$/.test(k || '') ? add(x) : walk(x, k))); else if (o && typeof o === 'object') for (const [q, v] of Object.entries(o)) if (typeof v === 'string' && /^(fx|effect|effects)$/.test(q)) add(v); else walk(v, q); };
for (const d of ['skills', 'units', 'visioncards', 'espers']) for (const f of fs.readdirSync(path.join(D, d))) walk(J(path.join(D, d, f)));
const names = J(path.join(D, 'lang', lang, 'names.json')), fx = make(lang, s => (Object.hasOwn(names, s) ? names[s] : s));
// a word of the English left in the translation, or doubled marks: a part was taken for a name (names themselves are English)
const plainNames = new Set([...Object.keys(names), ...Object.values(names)]), left = x => /,,|、、|  |\(\)|（）/.test(x) || /(?:^|[ 、：（(])(?:an? (?:attack|random)|to (?:caster|one|all)|on (?:caster|one|all)|for \d+ turns?|per turn|when |max\.? \d|\/ turn)/.test(x); let odd = 0;
let ok = 0, all = 0, okD = 0, lost = 0; const bad = new Map(), good = [], digits = s => (s.replace(/[.,]/g, '').match(/\d+/g) || []);
for (const [s, n] of lines) {
  all += n; const x = fx(s);
  if (x) { ok += n; okD++; good.push([s, x]); if (left(x) && odd++ < 12) console.log(`English or doubled marks left: ${s}\n   ${x}`); const have = digits(x); if (digits(s.replace(/\([^()]*(?:-\d+|\d{5,})\)|Type-\d+|\d+rd|Dive \d+/g, '')).some(d => !have.includes(d)) && lost++ < 10) console.log(`number lost: ${s}\n   ${x}`); }
  else { const k = s.replace(/\d[\d,.]*/g, '#'), e = bad.get(k) || [0, s]; e[0] += n; bad.set(k, e); }
}
console.log(`${lang}: ${(ok / all * 100).toFixed(1)}% of ${all} effect lines said (${okD} of ${lines.size} different ones), ${lost} with a number lost, ${odd} with English left in`);
[...bad.values()].sort((a, b) => b[0] - a[0]).slice(0, +nList).forEach(([n, s]) => console.log(`${n}\t${s.slice(0, 200)}`));
if (+nSample) { console.log('--- samples'); for (let i = 0; i < +nSample; i++) { const g = good[Math.floor((i + 0.5) * good.length / +nSample)]; console.log(`${g[0]}\n   ${g[1]}`); } }
process.exitCode = lost || odd ? 1 : 0;
