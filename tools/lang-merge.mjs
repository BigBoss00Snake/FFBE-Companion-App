// lang-merge.mjs: puts the parts of a language together into site/lang/<l>.json (the app's words) and tools/lang/handbook.<l>.json
// (the guides), in the order draft, review, later fixes: tools/lang/work/<l>-1.json, <l>-2.json, <l>-more*.json, then
// <l>-review*.json ({ English: [new text, reason] } or { English: new text }).   node tools/lang-merge.mjs <ja|id>
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), W = path.join(ROOT, 'tools', 'lang', 'work'), l = process.argv[2], J = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const files = fs.readdirSync(W).filter(f => f.startsWith(`${l}-`) && f.endsWith('.json')).sort(), has = p => (fs.existsSync(p) ? J(p) : {});
const put = (file, parts, reviews) => {
  const out = has(file); for (const f of parts) for (const [k, v] of Object.entries(J(path.join(W, f)))) if (v && v !== null) out[k] = v;
  let n = 0; for (const f of reviews) for (const [k, v] of Object.entries(J(path.join(W, f)))) { const x = Array.isArray(v) ? v[0] : v; if (x && out[k] !== x) { out[k] = x; n++; } }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(out, null, 1)); console.log(`${path.relative(ROOT, file)}: ${Object.keys(out).length} texts, ${n} changed by review`);
};
put(path.join(ROOT, 'site', 'lang', `${l}.json`), files.filter(f => new RegExp(`^${l}-(?:[1-4]|more\\w*)\\.json$`).test(f)), files.filter(f => new RegExp(`^${l}-review\\w*\\.json$`).test(f)));
const hb = files.filter(f => new RegExp(`^${l}-hb-[12]\\.json$`).test(f)); if (hb.length) put(path.join(ROOT, 'tools', 'lang', `handbook.${l}.json`), hb, files.filter(f => new RegExp(`^${l}-hbreview\\w*\\.json$`).test(f)));
// the guides' titles and categories are also shown outside the Handbook (search, links): into the app's words
{ const D = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), hbT = has(path.join(ROOT, 'tools', 'lang', `handbook.${l}.json`)), file = path.join(ROOT, 'site', 'lang', `${l}.json`), ui = has(file), ix = J(path.join(D, 'handbook.json'));
  for (const t of [...ix.guides.flatMap(g => [g.title, g.summary]), ...ix.cats.map(c => c.id)]) if (hbT[t] && !ui[t]) ui[t] = hbT[t]; fs.writeFileSync(file, JSON.stringify(ui, null, 1)); }
