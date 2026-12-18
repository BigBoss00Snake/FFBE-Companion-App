// ffbe-handbook.mjs: the Handbook (#/handbook, site/app/handbook.js; owner, 2026-12-17: "all the helpful information for players
// to understand and look up things they don't understand").
//   node tools/ffbe-handbook.mjs     run by build.mjs: checks every guide in tools/handbook/*.json and writes
//                                    data/handbook.json (the index) and data/handbook/<id>.json (each guide)
// A guide: { id, title, cat, level, summary, tags[], body[{h}|{p}|{ul}|{ol}|{tip}|{table:{head,rows}}], links[[label, #/route]],
// sources[wiki page titles] } (see tools/handbook/_meta.json for the categories and the recommended list). Guides are written
// from the FFBE Wiki pages cached in tools/cache/wiki/handbook-sources.json (drafted from those pages only, then checked:
// every number in a guide must appear in its sources, see the "numbers" check below), or for the site's own guides from
// this repository. A guide that fails a check stops the build.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIR = path.join(ROOT, 'tools', 'handbook'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data');
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const meta = read(path.join(DIR, '_meta.json'));
const wiki = (() => { try { return read(path.join(ROOT, 'tools', 'cache', 'wiki', 'handbook-sources.json')); } catch { return { pages: {} }; } })();
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'], CATS = meta.cats.map(c => c.id);
const ROUTES = /^#\/(units|tiers|team|box|espers|visioncards|expeditions|items|events|banners|shops|account|about|handbook)(\?[\w=&-]+)?$|^#\/(unit|item|handbook|esper|vc|event|banner)\/[\w.-]+$/;

const errors = [], guides = [];
const text = b => (b.p || b.tip || b.h || (b.ul || b.ol || []).join(' ') || (b.table ? [...b.table.head, ...b.table.rows.flat()].join(' ') : '') || '');
for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.json') && !f.startsWith('_')).sort()) {
  const g = read(path.join(DIR, f)), where = `tools/handbook/${f}`;
  const bad = m => errors.push(`${where}: ${m}`);
  if (g.id !== f.replace(/\.json$/, '')) bad(`id "${g.id}" doesn't match the file name`);
  for (const k of ['title', 'summary']) if (typeof g[k] !== 'string' || !g[k].trim()) bad(`no ${k}`);
  if (!CATS.includes(g.cat)) bad(`category "${g.cat}" is not one of ${CATS.join(', ')}`);
  if (!LEVELS.includes(g.level)) bad(`level "${g.level}"`);
  if (!Array.isArray(g.body) || !g.body.some(b => b.h)) bad('body needs sections');
  (g.body || []).forEach((b, i) => { if (b.h && (!g.body[i + 1] || g.body[i + 1].h)) bad(`section "${b.h}" is empty`); });
  for (const b of g.body || []) {
    const keys = Object.keys(b);
    if (keys.length !== 1 || !['h', 'p', 'ul', 'ol', 'tip', 'table'].includes(keys[0])) bad(`a block with keys ${keys.join(',')}`);
    if (b.table && (!Array.isArray(b.table.head) || !b.table.rows?.every(r => Array.isArray(r) && r.length === b.table.head.length))) bad(`table "${b.table.head}" has rows of the wrong length`);
  }
  for (const [label, href] of g.links || []) if (!label || !ROUTES.test(href)) bad(`link ${label} → ${href} is not a site page`);
  // sources: wiki pages (must be in the cache) or "site:…" for the site's own guides
  const src = (g.sources || []).map(s => (s.startsWith('site:') ? null : wiki.pages[s]?.text)).filter(Boolean).join('\n');
  for (const s of g.sources || []) if (!s.startsWith('site:') && !wiki.pages[s]) bad(`source "${s}" is not in tools/cache/wiki/handbook-sources.json`);
  // numbers: every figure in a wiki-based guide appears in its sources (a drafting slip shows up here)
  if (src) {
    const plain = src.replace(/,(?=\d{3})/g, '');
    const nums = new Set(g.body.flatMap(b => text(b).replace(/,(?=\d{3})/g, '').match(/\d+(?:\.\d+)?/g) || []));
    // (the source as written and with thousands commas taken out: wikitext lists such as "1,375000" are not thousands)
    const missing = [...nums].filter(n => +n > 3 && ![plain, src].some(t => new RegExp(`(^|[^\\d.])${n.replace('.', '\\.')}(?![\\d])`).test(t)));
    if (missing.length) (meta.numbersOk?.[g.id] ? null : bad(`numbers not in its sources: ${missing.join(', ')} (check them, or list the guide in _meta.json numbersOk with why)`));
  }
  const words = g.body.map(text).join(' ').split(/\s+/).filter(Boolean).length;
  guides.push({ ...g, words });
}
for (const id of meta.recommended) if (!guides.some(g => g.id === id)) errors.push(`_meta.json: recommended "${id}" has no guide`);
if (errors.length) { console.error(`handbook: ${errors.length} problems\n  ${errors.join('\n  ')}`); process.exit(1); }

fs.mkdirSync(path.join(DATA, 'handbook'), { recursive: true });
for (const f of fs.readdirSync(path.join(DATA, 'handbook'))) if (!guides.some(g => `${g.id}.json` === f)) fs.unlinkSync(path.join(DATA, 'handbook', f));
const wikiUrl = t => `https://exvius.fandom.com/wiki/${encodeURIComponent(t.replace(/ /g, '_'))}`;
for (const g of guides) fs.writeFileSync(path.join(DATA, 'handbook', `${g.id}.json`), JSON.stringify({ ...g,
  sources: g.sources.map(s => (s.startsWith('site:') ? { label: s.slice(5) } : { label: `FFBE Wiki: ${s}`, url: wikiUrl(s), read: wiki.read })) }));
// the index carries what the Handbook home and its search need: headings and the plain text, no layout
fs.writeFileSync(path.join(DATA, 'handbook.json'), JSON.stringify({ cats: meta.cats, recommended: meta.recommended, start: meta.start,
  guides: guides.map(g => ({ id: g.id, title: g.title, cat: g.cat, level: g.level, summary: g.summary, tags: g.tags || [], words: g.words,
    heads: g.body.filter(b => b.h).map(b => b.h), text: g.body.filter(b => !b.h).map(text).join(' ') })) }));
console.log(`handbook: ${guides.length} guides, ${guides.reduce((n, g) => n + g.words, 0)} words · ${CATS.map(c => `${c} ${guides.filter(g => g.cat === c).length}`).join(' · ')}`);
