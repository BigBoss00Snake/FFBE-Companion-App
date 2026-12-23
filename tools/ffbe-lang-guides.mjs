// ffbe-lang-guides.mjs: the Handbook in other languages (owner, 2026-12-18). The translations are kept per sentence in
// tools/lang/handbook.<l>.json { English: translation }, so a guide that changes only loses the sentences that changed.
//   node tools/ffbe-lang-guides.mjs           writes data/lang/<l>/handbook/<id>.json and data/lang/<l>/handbook.json
//   node tools/ffbe-lang-guides.mjs --list    writes the work lists tools/lang/work/hb-1.json, hb-2.json (texts not translated yet)
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), J = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const guides = fs.readdirSync(path.join(DATA, 'handbook')).sort().map(f => J(path.join(DATA, 'handbook', f))), index = J(path.join(DATA, 'handbook.json'));
const worded = s => /[A-Za-z]{2}/.test(s);
// every text of a guide through fn (ids, addresses and dates stay)
function through(g, fn) {
  const all = x => (typeof x === 'string' ? (worded(x) ? fn(x) : x) : Array.isArray(x) ? x.map(all) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, all(v)])) : x);
  return { ...g, title: fn(g.title), summary: fn(g.summary), tags: (g.tags || []).map(fn), body: all(g.body), links: (g.links || []).map(([t, u]) => [fn(t), u]) };
}
const LANGS = ['ja', 'id', 'es'], file = l => path.join(ROOT, 'tools', 'lang', `handbook.${l}.json`), T = Object.fromEntries(LANGS.map(l => [l, fs.existsSync(file(l)) ? J(file(l)) : {}]));
if (process.argv.includes('--list')) {
  const list = new Map(); for (const c of index.cats) { list.set(c.id, 'section name'); list.set(c.blurb, 'section'); }
  for (const g of guides) through(g, s => { if (!list.has(s)) list.set(s, g.id); return s; });
  const todo = [...list].filter(([s]) => LANGS.some(l => !T[l][s])).map(([en, at]) => ({ en, at })), total = todo.reduce((n, x) => n + x.en.length, 0), half = [[], []]; let c = 0, last = '';
  for (const x of todo) { if (c > total / 2 && x.at !== last) c = total * 2; half[c >= total * 2 ? 1 : 0].push(x); last = x.at; if (c < total * 2) c += x.en.length; }
  half.forEach((b, i) => fs.writeFileSync(path.join(ROOT, 'tools', 'lang', 'work', `hb-${i + 1}.json`), JSON.stringify(b).replace(/\},\{/g, '},\n{'))); console.log(`to translate: ${todo.length} texts, ${total} characters`, half.map(b => b.length)); process.exit(0);
}
for (const l of LANGS) {
  let miss = 0, n = 0; const t = s => { n++; if (T[l][s]) return T[l][s]; miss++; return s; }, dir = path.join(DATA, 'lang', l, 'handbook'); fs.mkdirSync(dir, { recursive: true });
  const done = new Map(); for (const g of guides) { const x = through(g, t); done.set(g.id, x); fs.writeFileSync(path.join(dir, `${g.id}.json`), JSON.stringify(x)); }
  const plain = b => Object.values(b).flat(9).map(v => (typeof v === 'string' ? v : v && typeof v === 'object' ? plain(v) : '')).join(' ');
  const out = { ...index, cats: index.cats.map(c => ({ ...c, name: t(c.id), blurb: t(c.blurb) })), guides: index.guides.map(g => { const x = done.get(g.id); return { ...g, title: x.title, summary: x.summary, tags: [...x.tags, ...g.tags], heads: x.body.filter(b => b.h).map(b => b.h), text: x.body.map(plain).join('\n') }; }) };
  fs.writeFileSync(path.join(DATA, 'lang', l, 'handbook.json'), JSON.stringify(out)); console.log(`handbook ${l}: ${guides.length} guides, ${n - miss} of ${n} texts translated`);
}
