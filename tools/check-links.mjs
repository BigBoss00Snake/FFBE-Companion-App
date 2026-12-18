// check-links.mjs: is everything the sources have on the site, and does it link up? Read-only (2026-12-17).
//   node tools/check-links.mjs          the report below; exit code 1 when something was dropped or a link leads nowhere
// Run by tools/check.mjs, so every build runs it. The full lists go to tools/cache/link-report.md.
//
// 1. Nothing dropped: every unit in Exvius Offline's summon pools, featured lists and shops is on the site's page for it,
//    linked to a unit page. (Until 2026-12-17 the build silently dropped 4,652 pool rows of 76 units the offline app
//    numbers itself, Journey Seeker Bartz among them.)
// 2. Every listed unit has a way to get it, on each side it exists on.
// 3. Links go both ways: a summon or shop that has a unit is on that unit's page; every item a page names has a page.
// 4. Release notes: every name in the notes of the releases since the last update is looked up in the search index;
//    names not found are listed for a person to check (many are features, not content).
// 5. New upstream fields: fields the new Exvius Offline release has and the previous one didn't, and whether any build
//    step reads them. A new field nobody reads is information the site is missing (bonus_rewards, 2026-12-17).
import fs from 'node:fs';
import path from 'node:path';
import { unpackEntries, norm } from '../site/app/search-index.js';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), TOOLS = path.join(ROOT, 'tools');
const OFF = path.join(TOOLS, 'cache', 'offline');
const j = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const jd = f => j(path.join(DATA, f));
const has = f => fs.existsSync(path.join(DATA, f));
const files = d => (fs.existsSync(path.join(DATA, d)) ? fs.readdirSync(path.join(DATA, d)).filter(f => f.endsWith('.json')) : []);
const PIN = j(path.join(TOOLS, 'exvius-offline.json'));
const RAWDIR = path.join(OFF, PIN.commit.slice(0, 12));
const raw = f => j(path.join(RAWDIR, f));

const fail = [], warn = [], report = [];
const section = (title, lines, max = 400) => { report.push(`\n## ${title}\n`, ...(lines.length ? lines.slice(0, max).map(l => `- ${l}`) : ['- none']), lines.length > max ? `- … and ${lines.length - max} more` : ''); };

const ui = jd('units.json');
const F = Object.fromEntries(ui.fields.map((k, i) => [k, i]));
const shift = ui.shiftOf || {}, copies = new Set(ui.copies || []);
const listed = Object.keys(ui.rows).filter(id => !shift[id] && !copies.has(id));
const uname = id => ui.rows[id]?.[F.name] || id;
const unitFile = id => (has(`units/${id}.json`) ? jd(`units/${id}.json`) : null);

/* ---------- 1. nothing dropped from Exvius Offline ---------- */
const dropped = [], unlinkedFeat = [];
const index = raw('source__server__summon__index.json');
for (const ib of index.banners || []) {
  const rf = path.join(RAWDIR, `source__server__summon__full__${ib.id}.json`);
  if (!fs.existsSync(rf) || !has(`offline/banners/${ib.id}.json`)) continue;
  const full = j(rf), site = jd(`offline/banners/${ib.id}.json`);
  // an explicit pool lists every unit with its rate: the site must have as many unit rows (a tier pool is expanded by rules)
  if (Array.isArray(full.pool)) {
    const want = new Set(full.pool.filter(r => r.unit_id != null).map(r => String(r.unit_id)));
    const got = site.pool.filter(r => r.t === 'u').length;
    if (want.size && got < want.size) dropped.push(`summon ${ib.id} "${site.name}": ${want.size} units upstream, ${got} on the site (#/banner/eo-${ib.id})`);
  }
  if ((ib.preview_units || []).length && site.featured.some(f => !f.uid)) unlinkedFeat.push(`summon ${ib.id} "${site.name}": featured ${ib.preview_units.join(', ')} not linked to a unit`);
}
// every unit link leads to a page: a site unit, or an offline-only unit's own page (offline/units/<id>.json)
const unitPage = uid => !!ui.rows[uid] || (String(uid).startsWith('eo-') && has(`offline/units/${String(uid).slice(3)}.json`));
const deadUnit = [];
for (const f of files('offline/banners')) {
  const b = jd(`offline/banners/${f}`);
  for (const r of [...b.pool.filter(x => x.t === 'u'), ...b.featured]) if (r.uid && !unitPage(r.uid)) deadUnit.push(`offline summon ${b.id} "${b.name}": ${r.name} links to #/unit/${r.uid}, which has no page`);
}
for (const f of files('summons')) for (const x of jd(`summons/${f}`).featured || []) if (x.uid && !unitPage(x.uid)) deadUnit.push(`summon ${f.replace('.json', '')}: ${x.name} links to #/unit/${x.uid}, which has no page`);
for (const f of files('offline/shops')) for (const p of jd(`offline/shops/${f}`).products || []) if (p.k === 'u' && !unitPage(p.id) || p.k === 'eu' && !unitPage(`eo-${p.id}`)) deadUnit.push(`offline shop ${f.replace('.json', '')}: ${p.name} links to a unit with no page`);
section('Unit links that lead nowhere', [...new Set(deadUnit)]);
if (deadUnit.length) fail.push(`${new Set(deadUnit).size} unit links lead to no page`);
const shopUnlinked = [];
for (const f of files('offline/shops')) for (const p of jd(`offline/shops/${f}`).products || []) if (p.k === 'eu' || (p.k === 'u' && !ui.rows[p.id])) shopUnlinked.push(`shop ${f.replace('.json', '')}: "${p.name}" (${p.id}) has no unit page`);
section('Units dropped from Exvius Offline summons', dropped);
section('Featured units not linked', unlinkedFeat);
section('Shop units without a unit page', shopUnlinked);
if (dropped.length) fail.push(`${dropped.length} Exvius Offline summons lost units the source lists`);
if (unlinkedFeat.length) fail.push(`${unlinkedFeat.length} Exvius Offline summons have a featured unit that links nowhere`);
if (shopUnlinked.length) warn.push(`${shopUnlinked.length} shop offers of a unit with no unit page (offline-only units have eo- pages)`);

/* ---------- 2. every unit has a way to get it ---------- */
const eoSrc = has('offline/unit-sources.json') ? jd('offline/unit-sources.json') : {};
const eoBan = has('offline/unit-banners.json') ? jd('offline/unit-banners.json') : {};
const noWay = [], noWayEo = [];
let withOfficial = 0, withOffline = 0;
for (const id of listed) {
  const u = unitFile(id);
  if (!u) continue;
  const official = (u.banners || []).length + (u.shops || []).length + (u.acquisition ? 1 : 0) + (u.related || []).length + (u.get?.events?.length || 0);
  const offline = (eoSrc[id] || []).length + (eoBan[id] || []).length;
  if (official) withOfficial++; if (offline) withOffline++;
  if (!official && !offline) noWay.push(`${uname(id)} (${id}, ${u.server || '?'}) #/unit/${id}`);
  else if (!offline) noWayEo.push(`${uname(id)} (${id}, ${u.server || '?'})`);
}
section('Units with no way to get them on either side', noWay);
section('Units with no way to get them in Exvius Offline (only official sources)', noWayEo, 200);
if (noWay.length) warn.push(`${noWay.length} of ${listed.length} units have no way to get them on either side`);

/* ---------- 3. links both ways ---------- */
const oneWay = [];
// official summons: a featured unit lists the summon on its page
for (const f of files('summons')) {
  const s = jd(`summons/${f}`), key = f.replace('.json', '');
  for (const x of s.featured || s.units || []) {
    if (!x.uid || shift[x.uid] || copies.has(x.uid)) continue;
    const u = unitFile(x.uid);
    if (u && !(u.banners || []).some(b => b.key === key)) oneWay.push(`summon ${key} features ${uname(x.uid)}, whose page doesn't list it`);
  }
}
// offline summons: a featured unit has the summon in its offline summons; offline shops: the unit lists the shop
for (const f of files('offline/banners')) {
  const b = jd(`offline/banners/${f}`);
  for (const x of b.featured || []) if (x.uid && !shift[x.uid] && !(eoBan[x.uid] || []).some(r => String(r[0]) === String(b.id))) oneWay.push(`offline summon ${b.id} "${b.name}" features ${uname(x.uid)}, whose page doesn't list it`);
}
for (const f of files('offline/shops')) {
  const s = jd(`offline/shops/${f}`);
  for (const p of s.products || []) if (p.k === 'u' && ui.rows[p.id] && !(eoSrc[p.id] || []).some(r => r[1] === s.name)) oneWay.push(`offline shop "${s.name}" sells ${uname(p.id)}, whose page doesn't list it`);
}
// every item a record names has a page
const dangling = new Map();
const itemPage = key => has(`items/${key}.json`) || has(`offline/items/${key}.json`) || has(`offline/items/eo-${key}.json`);
const walk = (o, where) => {
  if (Array.isArray(o)) { for (const x of o) walk(x, where); return; }
  if (!o || typeof o !== 'object') return;
  const key = o.key && typeof o.key === 'string' && /^[iemvk]\d|^eo-/.test(o.key) ? o.key : null;
  if (key && (o.k === undefined || o.k === 'i') && /^[iem]\d/.test(key) && !itemPage(key)) dangling.set(key, `${o.name || key} (named in ${where})`);
  for (const v of Object.values(o)) walk(v, where);
};
for (const id of listed) { const u = unitFile(id); if (u) walk({ trust: u.trust, awaken: u.awaken }, `unit ${id}`); }
for (const f of files('offline/banners')) walk(jd(`offline/banners/${f}`).costs, `offline summon ${f}`);
for (const f of files('offline/shops')) walk(jd(`offline/shops/${f}`).products, `offline shop ${f}`);
// a unit's own fragment, spent on its EX awakening, names the unit on its page (320 of 419 didn't, 2026-12-17)
const fragNoUnit = [];
for (const id of listed) {
  const u = unitFile(id);
  for (const a of u?.awaken || []) for (const n of a.needs || []) {
    if (!/ Fragment$/.test(n.name || '') || !has(`items/${n.key}.json`)) continue;
    const it = jd(`items/${n.key}.json`);
    if (!(it.use?.awaken || []).some(x => x.uid === id) && !fragNoUnit.some(l => l.startsWith(n.key))) fragNoUnit.push(`${n.key} ${n.name}: its page doesn't name ${uname(id)}`);
  }
}
section('Unit fragments whose page does not name the unit', fragNoUnit);
if (fragNoUnit.length) fail.push(`${fragNoUnit.length} unit fragments don't name their unit`);
// and says how to get it (no Japan fragment did before fragment conversion was added, 2026-12-17)
const fragNoWay = [];
for (const f of files('items')) {
  const it = jd(`items/${f}`), g = it.get;
  if (it.category !== 'Awakening material' || !/Fragment|の欠片/.test(it.name) || !(it.use?.awaken || []).length || !g) continue;
  if (!(g.convert?.length || g.exchange?.length || g.missions?.length || g.events?.length || g.recipes?.length || g.trust?.length || g.wiki?.length)) fragNoWay.push(`${it.key} ${it.name} (${it.server})`);
}
section('Unit fragments with no way to get them', fragNoWay);
if (fragNoWay.length) warn.push(`${fragNoWay.length} unit fragments have no way to get them (see the report)`);
// a name the build couldn't find, written as a number ("12 Item 882000170" under Journey Seeker Bartz's shop, 2026-12-17)
const unnamed = new Map();
const PLACEHOLDER = /\b(Item|Unit|Banner|Ticket|Summon|Event) \d{6,}\b/i; // any case: "1 × ticket 882000232" (a cost left unnamed, 2026-12-17)
// (notes the source writes for people, such as a summon's provenance, can quote ids: not names)
const NOTE_KEYS = new Set(['provenance', 'notes', 'source', 'rateNotice', 'sources', 'desc', 'url']);
const scanText = (o, where) => {
  if (typeof o === 'string') { const m = o.match(PLACEHOLDER); if (m) unnamed.set(`${where}: ${m[0]}`, `${where}: "${o.slice(0, 90)}"`); return; }
  if (Array.isArray(o)) { for (const x of o) scanText(x, where); return; }
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!NOTE_KEYS.has(k)) scanText(v, where);
};
for (const f of ['offline/unit-sources.json', 'offline/item-sources.json', 'offline/banners-index.json', 'offline/shops-index.json', 'offline/eo-items.json']) if (has(f)) scanText(jd(f), f);
for (const d of ['offline/banners', 'offline/shops', 'offline/items', 'units']) for (const f of files(d)) scanText(jd(`${d}/${f}`), `${d}/${f}`);
section('Names written as a number (the build found no name)', [...unnamed.values()]);
if (unnamed.size) fail.push(`${unnamed.size} names are written as a number ("Item 882000170")`);
// an effect line that still shows the game's codes ("Remove effects 27, 28 … 34", "skill effect type 22", a record
// number, "Error: unexpected value"): skill-text.mjs names them; a new code means a new name to work out (2026-12-17)
const CODE = /Remove effects \d|skill effect type \d|Error: unexpected|(?<!(?:barrier|damage) ?)\(\d{5,}\)/, coded = new Map();
const scanFx = (o, where, inFx) => {
  if (typeof o === 'string') { if (inFx && CODE.test(o)) coded.set(`${where}: ${o.match(CODE)[0]}`, `${where}: "${o.slice(0, 100)}"`); return; }
  if (Array.isArray(o)) { for (const x of o) scanFx(x, where, inFx); return; }
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) scanFx(v, where, inFx || ['effects', 'min', 'max'].includes(k));
};
for (const d of ['units', 'items', 'offline/units']) for (const f of files(d)) { const x = jd(`${d}/${f}`); scanFx({ skills: x.skills, lb: x.lb, lbs: x.lbs, enhancements: x.enhancements, latent: x.latent, grants: x.grants, effects: x.effects }, `${d}/${f}`, false); }
section('Effect lines that show a code, not words (name it in tools/skill-text.mjs)', [...coded.values()]);
if (coded.size) fail.push(`${coded.size} effect lines show a game code instead of words`);
section('One-way links (a page names something that doesn\'t name it back)', oneWay);
section('Items named without a page of their own', [...dangling.values()]);
if (oneWay.length) fail.push(`${oneWay.length} one-way links`);
if (dangling.size) warn.push(`${dangling.size} items are named without a page`);

/* ---------- 4. release notes against the site ---------- */
const notesFile = path.join(OFF, 'release-notes.md');
const notFound = [];
let named = 0;
if (fs.existsSync(notesFile) && has('search.json')) {
  const notes = fs.readFileSync(notesFile, 'utf8');
  const entries = unpackEntries(jd('search.json'), '');
  const names = new Set(entries.map(e => norm(e.name)));
  const inIndex = n => { const k = norm(n); return k.length > 2 && (names.has(k) || entries.some(e => norm(e.name).includes(k))); };
  // the bold words are section headings ("Step-Up Summons", "Arena Auto-Fill"): what the site must have is the content
  // named in the text under them, written in title case ("Candy Corn", "Otherworld Brave", "Golden Swordsman Blue
  // Pearl"). Runs of capitalised words (with of/the/and/-/& inside), minus sentence starts that are common words.
  const body = notes.replace(/\*\*[^*]+\*\*/g, ' ').replace(/^#.*$/gm, ' ');
  const COMMON = new Set('the a an this that these those each every all after before when while if you your it its now also and or but to in on at for from with by of new restored fixed added updated loading clearing choosing open tap claim repeat completing previously collected newly eligible named normal results ranks watch unless during stop'.split(' '));
  const cap = /(?:[A-Z][\w'’.:-]*|\d+(?:st|nd|rd|th)?)(?:\s+(?:of|the|and|&|-|to|in|for|de|du|a|on)?\s*(?:[A-Z][\w'’.:-]*|-[A-Za-z]+-|\(\w+\)))+/g;
  const phrases = [...body.matchAll(cap)].map(m => m[0].replace(/[.:,;]+$/, '').trim()).filter(p => p.split(/\s+/).length >= 2 && !COMMON.has(p.split(/\s+/)[0].toLowerCase()));
  const unitsNamed = listed.map(uname).filter(n => n.length > 3 && notes.includes(n));
  const headings = [...notes.matchAll(/\*\*([^*]{3,80})\*\*/g)].map(m => m[1].replace(/\.$/, '').trim());
  report.push(`\n(Section headings read but not checked, they name features: ${[...new Set(headings)].join(' · ')})`);
  for (const n of new Set([...phrases, ...unitsNamed])) {
    named++;
    // "Halloween 2021, Olivera and Lara Croft" names three things
    const parts = n.split(/,\s*|\s+and\s+/).map(s => s.trim()).filter(s => s.length > 2);
    const miss = parts.filter(p => !inIndex(p));
    if (miss.length === parts.length) notFound.push(`"${n}" (not in the search index: check by hand whether it is content or an app feature)`);
  }
}
section(`Release notes since the last update: names not found on the site (${named} names read)`, notFound);
if (notFound.length) warn.push(`${notFound.length} of ${named} names in the release notes aren't in the search index (see the report)`);

/* ---------- 5. new upstream fields ---------- */
// the previous release's files: the cached commit with the highest data revision below the pinned one
const prev = fs.readdirSync(OFF).filter(d => /^[0-9a-f]{12}$/.test(d) && d !== PIN.commit.slice(0, 12) && fs.existsSync(path.join(OFF, d, 'data__latest.json')))
  .map(d => ({ d, rev: j(path.join(OFF, d, 'data__latest.json')).revision })).filter(x => x.rev <= PIN.dataRevision).sort((a, b) => b.rev - a.rev)[0];
const newFields = [];
if (prev) {
  const toolText = fs.readdirSync(TOOLS).filter(f => f.endsWith('.mjs')).map(f => fs.readFileSync(path.join(TOOLS, f), 'utf8')).join('\n');
  const paths = (o, p = '', out = new Set()) => {
    if (Array.isArray(o)) { for (const x of o.slice(0, 50)) paths(x, `${p}[]`, out); return out; }
    // keys that are ids ("107000007A", "105261000:1") are records, not fields
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { const q = /\d{4,}/.test(k) || /^\d+$/.test(k) ? `${p}.#` : `${p}.${k}`; out.add(q); if (out.size < 5000) paths(v, q, out); }
    return out;
  };
  const family = f => f.replace(/__\d+\.json$/, '__*.json');
  const groups = new Map();
  for (const f of fs.readdirSync(RAWDIR).filter(f => f.endsWith('.json'))) { const g = family(f); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(f); }
  for (const [g, list] of groups) {
    const now = new Set(), before = new Set();
    for (const f of list) {
      try { paths(j(path.join(RAWDIR, f)), '', now); } catch { /* not JSON */ }
      const pf = path.join(OFF, prev.d, f);
      if (fs.existsSync(pf)) try { paths(j(pf), '', before); } catch { /* not JSON */ }
    }
    if (!before.size) continue; // a new file altogether: listed once below
    // is the file read at all? (battle_names.json, event_battles.json: fetched, read by no step, 2026-12-17)
    const base = g.replace(/^.*?__([^_][^/]*?)(__\*)?\.json$/, '$1').replace(/^.*__/, '');
    const fileRead = toolText.includes(base.replace(/\.json$/, ''));
    // new records in a file that holds names/records keyed by id: counted, not listed one by one
    const grew = list.length === 1 ? (() => { try { const a = j(path.join(RAWDIR, list[0])), b = j(path.join(OFF, prev.d, list[0])); const n = o => Object.values(o || {}).reduce((s, v) => s + (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).length : Array.isArray(v) ? v.length : 0), 0); return n(a) - n(b); } catch { return 0; } })() : 0;
    if (grew > 0) newFields.push(`${g.replace(/__/g, '/')}: ${grew} more records than before${fileRead ? '' : ' (NO build step reads this file)'}`);
    // a new key brings its children: report the new key once, and test whether a build step names THAT key (testing
    // the children's names said "named" for free_offer.bonus_rewards[].kind, because "kind" is everywhere)
    const isNew = p => now.has(p) && !before.has(p);
    const parentOf = p => p.replace(/(\[\]|\.[^.[\]]+)$/, '');
    for (const p of now) if (isNew(p) && !isNew(parentOf(p))) {
      const leaf = p.split(/[.[\]#]+/).filter(Boolean).pop();
      if (!leaf || /^\d+$/.test(leaf)) continue;
      const kids = [...now].filter(q => q.startsWith(p) && q !== p).length;
      newFields.push(`${g.replace(/__/g, '/')}: \`${p}\`${kids ? ` (+${kids} inside)` : ''}${!fileRead ? ' (NO build step reads this file)' : new RegExp(`\\b${leaf}\\b`).test(toolText) ? ' (a build step names it)' : ' (NO build step reads it)'}`);
    }
  }
  const newFiles = [...groups.keys()].filter(g => !fs.readdirSync(path.join(OFF, prev.d)).some(f => family(f) === g));
  for (const g of newFiles) newFields.push(`new file: ${g.replace(/__/g, '/')}`);
}
// the tables in the newest data pack (exvius-content-r54.zip …): one no build step reads is information the site
// doesn't show (F_MEDAL_EXCHANGE_MST, every event exchange, arrived in r54 and was found by hand, 2026-12-17)
try {
  const packs = j(path.join(OFF, 'packs-index.json'));
  const newest = Object.values(packs).filter(p => new RegExp(`-r${PIN.dataRevision}\\.zip$`).test(p.url || ''));
  const toolText = fs.readdirSync(TOOLS).filter(f => /\.(mjs|py)$/.test(f)).map(f => fs.readFileSync(path.join(TOOLS, f), 'utf8')).join('\n');
  const textDir = new Set(fs.existsSync(path.join(OFF, 'text')) ? fs.readdirSync(path.join(OFF, 'text')) : []);
  for (const p of newest) for (const e of p.entries || []) {
    const m = e.name.match(/static\/(?:mst|text)_decoded\/(F_\w+)\.ndjson$/);
    if (m && !toolText.includes(m[1]) && !textDir.has(`${m[1]}.ndjson`)) newFields.push(`data pack r${PIN.dataRevision}: table ${m[1]} (NO build step reads it)`);
  }
} catch { /* no pack index yet */ }
// upstream files that no build step reads at all, new or not (omitted_global_mission_rewards.json held the quests'
// clear rewards and wasn't new, so the comparison above couldn't see it, 2026-12-17): listed every run
{
  const toolText = fs.readdirSync(TOOLS).filter(f => /\.(mjs|py)$/.test(f)).map(f => fs.readFileSync(path.join(TOOLS, f), 'utf8')).join('\n');
  const never = [...new Set(fs.readdirSync(RAWDIR).filter(f => f.endsWith('.json') && !f.includes('summon__full__')).map(f => f.replace(/\.json$/, '').split('__').pop()))].filter(b => !toolText.includes(b)).sort();
  section(`Upstream files no build step reads (${never.length}): look here when a release note names something the site lacks`, never.map(b => `${b}.json`));
}
const unread = newFields.filter(l => l.includes('NO build step'));
section(`New fields upstream since ${prev ? `data r${prev.rev}` : '(no previous release cached)'} (r${PIN.dataRevision})`, newFields, 300);
if (unread.length) warn.push(`${unread.length} new upstream fields no build step reads: information the site may be missing (see the report)`);

/* ---------- report ---------- */
const out = path.join(TOOLS, 'cache', 'link-report.md');
fs.writeFileSync(out, `# Link and coverage report\n\nExvius Offline ${PIN.version} (data r${PIN.dataRevision}), ${listed.length} listed units: ${withOfficial} with an official way to get them, ${withOffline} with an Exvius Offline one.\n${report.join('\n')}\n`);
console.log(`links: ${listed.length} units (${withOfficial} official ways, ${withOffline} Exvius Offline ways), ${dropped.length} summons with dropped units, ${unlinkedFeat.length} unlinked featured, ${oneWay.length} one-way links, ${dangling.size} items without a page, ${notFound.length}/${named} release-note names not found, ${unread.length} unread new fields`);
for (const w of warn) console.log(`  note: ${w}`);
for (const f of fail) console.log(`  WRONG: ${f}`);
console.log(`  full lists: tools/cache/link-report.md`);
if (fail.length) process.exit(1);
