// lang-todo.mjs: from the crawl's list of English texts (tools/lang-crawl.py) to a work list for the draft role: without the game
// names that never had an official form, without what the words now cover.   node tools/lang-todo.mjs <ja|id> <miss.json> [--write name]
import fs from 'node:fs'; import path from 'node:path';
import { useWords, tr, nm, trMisses } from '../site/app/i18n.js'; import make from '../site/app/fx-lang.js';
const ROOT = path.resolve(import.meta.dirname, '..'), J = p => JSON.parse(fs.readFileSync(p, 'utf8')), [l, file] = process.argv.slice(2), w = process.argv.indexOf('--write');
useWords(J(path.join(ROOT, 'site/lang', `${l}.json`)), J(path.join(ROOT, 'site/games/ffbe/data/lang', l, 'names.json')), make, l);
// texts that are already in the language (a guide, a name): seen again by the page, not missing
const already = new Set([...Object.values(J(path.join(ROOT, 'site/lang', `${l}.json`))), ...Object.values(J(path.join(ROOT, 'site/games/ffbe/data/lang', l, 'names.json'))), ...Object.values(J(path.join(ROOT, 'tools/lang', `handbook.${l}.json`))).flatMap(t => [t, ...t.split(/\*\*/).map(x => x.trim())])]);
const left = new Set(J(path.join(ROOT, 'tools/cache', `lang-left-${l}.json`))), M = J(file).misses, out = new Map();
for (const [t, [n, r]] of Object.entries(M)) { if (left.has(t) || already.has(t.trim())) continue; for (const piece of t.split(/(?:<\d+>\s*)+/)) if (/[A-Za-z]{2}/.test(piece)) tr(piece.trim()); for (const [x] of trMisses()) if (!left.has(x) && !already.has(x.trim()) && !out.has(x)) out.set(x, r); }
console.log(`${l}: ${Object.keys(M).length} seen, ${out.size} still without a translation (game names without an official form not counted)`);
if (w > 0) fs.writeFileSync(path.join(ROOT, 'tools/lang/work', process.argv[w + 1]), JSON.stringify([...out].map(([en, at]) => ({ en, at })), null, 0).replace(/\},\{/g, '},\n{')); else [...out].slice(0, 20000).forEach(([x, r]) => console.log(`${r.slice(0, 26)}\t${x.slice(0, 600)}`));
