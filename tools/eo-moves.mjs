// eo-moves.mjs: what changed place between two Exvius Offline releases, and is everything on the site in the section the
// release puts it in? (owner, 2026-12-31: "make sure the event banners and summon banners and units are in the same season,
// or if they were moved somewhere else"). Read-only; writes tools/cache/moves-report.md.
//   node tools/eo-moves.mjs                 the release before the pinned one ("previous" in tools/exvius-offline.json) -> the pinned one
//   node tools/eo-moves.mjs <old> <new>     two saved releases, by the folder names in tools/cache/offline (commit, 12 letters)
// Moves are news, not faults. Exit code 1 only when the SITE has something in another section than the release does, lacks it, or has
// no name for a section (a new season). Runs in tools/check.mjs, so after every update.
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), OFF = path.join(ROOT, 'tools', 'cache', 'offline'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data');
const json = p => JSON.parse(fs.readFileSync(p, 'utf8')), pin = json(path.join(ROOT, 'tools', 'exvius-offline.json'));
const [a, b] = process.argv.slice(2), newC = (b || pin.commit).slice(0, 12), oldC = (a || pin.previous?.commit || '').slice(0, 12);
if (!fs.existsSync(path.join(OFF, newC))) { console.log('sections: the release files are not on this PC (tools/cache/offline); not checked'); process.exit(0); }
const LABEL = { standard: 'Permanent', permanent: 'Permanent', collaborations: 'Collab', special: 'Special', other: 'no section', limited: 'Limited Time', pay: 'Rare Summon', free: 'Standard Summon' };
const say = g => LABEL[g] || String(g).replace(/^season(\d)$/, 'Season $1'), secs = l => (l.length ? [...l].sort().map(say).join(' + ') : 'no section');
const units = json(path.join(DATA, 'units.json')).rows, eoUnits = json(path.join(DATA, 'offline', 'units-index.json')).rows, unitName = id => units[id]?.[0] || eoUnits[id]?.[0] || null;
// pools name a star form ("204000115" is Dark Knight Cecil at 5★): every form's number -> its unit's
const unitOf = new Map();
for (const d of ['offline/units', 'units']) for (const f of fs.readdirSync(path.join(DATA, d))) { const u = json(path.join(DATA, d, f)), id = String(u.shiftOf || u.id); for (const x of [u.id, ...(u.forms || []).map(y => y.id)]) unitOf.set(String(x), id); }
for (const [x, [id]] of Object.entries(json(path.join(DATA, 'save-map.json')).units)) if (!unitOf.has(x)) unitOf.set(x, unitOf.get(id) || id); // the numbers the offline app gave late units (891000056 = Claude)
const unknown = new Set();

/* ---------- one release ---------- */
function release(c) {
  const f = n => path.join(OFF, c, `source__server__${n}.json`), get = (n, d) => (fs.existsSync(f(n)) ? json(f(n)) : d);
  const index = get('summon__index', { banners: [], groups: [] }), sec = {};
  for (const g of index.groups) for (const id of g.ids) (sec[id] ??= []).push(g.id);
  // a summon opened from inside another one (a step-up tab, a ticket) stands where that one does, as in ffbe-offline.mjs
  for (const p of index.banners) for (const t of [...(p.step_up_tracks || []).map(x => x.id), ...(p.special_ticket_banners || []).map(x => x.id), p.secondary_offer?.source_banner_id]) if (t != null && !sec[t] && sec[p.id]) sec[t] = sec[p.id];
  const summons = new Map(index.banners.map(x => [String(x.id), { name: x.name, sec: sec[x.id] || [], tab: x.tab || '', release: x.release || '', shown: x.preview_units }]));
  const events = new Map(get('event_archive', { events: [] }).events.map(e => [String(e.area), { name: e.name || e.banner_title || `area ${e.area}`, sec: [e.group || 'other'], tab: '', release: e.release || '', menu: e.vortex_tab ?? null }]));
  const shops = new Map(Object.entries(get('content__menu_timeline', { shops: {} }).shops || {}).map(([id, s]) => [id, { name: s.name || null, sec: [s.group || 'other'], tab: '', release: s.release || '' }]));
  // where each unit is had: the sections of the summons that feature it, of those that only hold it, a free claim, a story quest
  const had = new Map(), add = (id, k, v) => { const own = unitOf.get(id); if (!own) { unknown.add(id); return; } const u = had.get(own) || had.set(own, { feat: new Set(), pool: new Set(), other: new Set() }).get(own); u[k].add(v); };
  for (const [id, s] of summons) {
    // pools come as tiers ({ units, featured }) or as plain rows ({ unit_id }), also inside the steps of a Step-Up
    const seen = { pool: new Set(), feat: new Set() };
    const walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (v.unit_id) seen.pool.add(String(v.unit_id)); for (const [k, x] of Object.entries(v)) { if ((k === 'units' || k === 'featured') && Array.isArray(x) && typeof x[0] !== 'object') x.forEach(u => seen[k === 'units' ? 'pool' : 'feat'].add(String(u))); else walk(x); } } };
    if (fs.existsSync(f(`summon__full__${id}`))) { const p = json(f(`summon__full__${id}`)); walk([p.pool, p.steps, p.secondary_offer]); }
    (s.shown || []).forEach(u => seen.feat.add(String(u))); // the units on the banner itself: the later pools don't mark who is featured
    for (const [k, l] of Object.entries(seen)) for (const u of l) for (const g of s.sec) add(u, k, g);
  }
  for (const u of get('content__free_event_units', { units: [] }).units) add(String(u.unit), 'other', 'a free claim');
  for (const r of get('content__story_reward_repairs', { rewards: [] }).rewards || []) if (/^10:/.test(r.reward)) add(r.reward.split(':')[1], 'other', `story quest ${r.mission}`);
  return { summons, events, shops, had };
}

/* ---------- the two releases ---------- */
const N = release(newC), md = [], sum = [], out = (title, rows) => { sum.push(`${rows.length} ${title}`); if (rows.length) md.push(`## ${rows.length} ${title}`, '', ...rows.map(r => `- ${r}`), ''); };
if (oldC && oldC !== newC && fs.existsSync(path.join(OFF, oldC))) {
  const O = release(oldC), same = (x, y) => [...x].sort().join() === [...y].sort().join();
  for (const [kind, k] of [['summon', 'summons'], ['event', 'events'], ['shop', 'shops']]) {
    const moved = [], tabs = [], dates = [], names = [], news = [], gone = [], old = new Map(O[k]), nameOf = (x, id) => x.name || `shop ${id}`;
    const byWhat = new Map(); for (const [id, x] of old) if (!N[k].has(id) && x.name) byWhat.set(`${x.name}|${x.release}`, id);
    for (const [id, x] of N[k]) {
      let o = old.get(id), was = id;
      if (!o) { was = byWhat.get(`${x.name}|${x.release}`); o = was && old.get(was); } // the same thing under a new number
      if (!o) { news.push(`${nameOf(x, id)}: ${secs(x.sec)}`); continue; }
      old.delete(was);
      if (!same(o.sec, x.sec)) moved.push(`${nameOf(x, id)}: ${secs(o.sec)} → **${secs(x.sec)}**`);
      if (o.tab !== x.tab || (o.menu != null && x.menu != null && o.menu !== x.menu)) tabs.push(`${nameOf(x, id)}: ${o.tab !== x.tab ? `${say(o.tab)} → ${say(x.tab)}` : `Vortex tab ${o.menu} → ${x.menu}`}`);
      if (o.release !== x.release) dates.push(`${nameOf(x, id)}: ${o.release || 'no date'} → ${x.release || 'no date'}`);
      if ((o.name || '') !== (x.name || '')) names.push(`${o.name || '(no name)'} → ${x.name || '(no name)'}`);
    }
    for (const [id, x] of old) gone.push(`${nameOf(x, id)}: was in ${secs(x.sec)}`);
    out(`${kind}s moved to another section`, moved); out(`${kind}s moved to another tab`, tabs); out(`${kind}s with another release date`, dates); out(`${kind}s renamed`, names); out(`new ${kind}s`, news); out(`${kind}s gone`, gone);
  }
  const pools = new Map(), feat = [], lost = [], won = [], how = [];
  for (const id of new Set([...O.had.keys(), ...N.had.keys()])) {
    const o = O.had.get(id), n = N.had.get(id), name = unitName(id); if (!name) continue;
    if (!n) { lost.push(`${name}: was in ${secs([...new Set([...o.feat, ...o.pool])])}${o.other.size ? ` (${[...o.other].join(', ')})` : ''}`); continue; }
    if (!o) { won.push(`${name}: ${secs([...new Set([...n.feat, ...n.pool])])}${n.other.size ? ` (${[...n.other].join(', ')})` : ''}`); continue; }
    if (!same(o.feat, n.feat)) feat.push(`${name}: featured in ${o.feat.size ? secs([...o.feat]) : 'none'} → **${n.feat.size ? secs([...n.feat]) : 'none'}**`);
    else if (!same(o.pool, n.pool)) { const k = `${o.pool.size ? secs([...o.pool]) : 'none'} → **${n.pool.size ? secs([...n.pool]) : 'none'}**`; pools.set(k, [...(pools.get(k) || []), name]); }
    if (!same(o.other, n.other)) how.push(`${name}: ${[...o.other].join(', ') || 'not given'} → ${[...n.other].join(', ') || 'no longer given'}`);
  }
  out('units featured in other sections now', feat);
  // a new general pool changes hundreds of units the same way: one line for each such change
  out('changes of which sections\' pools hold a unit', [...pools].sort((x, y) => y[1].length - x[1].length).map(([k, l]) => `${l.length} unit${l.length > 1 ? 's' : ''}, ${k}: ${l.slice(0, 12).join(', ')}${l.length > 12 ? ' …' : ''}`)); out('units given another way', how); out('units you can get now', won); out('units you can no longer get', lost);
}

/* ---------- the site against the release ---------- */
const wrong = [];
if (newC === pin.commit.slice(0, 12)) {
  const src = fs.readFileSync(path.join(ROOT, 'site', 'app', 'offline.js'), 'utf8'), table = (src.match(/export const SEASON = \{([\s\S]*?)\}/) || [])[1] || '', named = g => new RegExp(`\\b${g}:`).test(table);
  const bi = json(path.join(DATA, 'offline', 'banners-index.json')), col = k => bi.fields.indexOf(k), TAB = { pay: 'Rare Summon', free: 'Standard Summon', limited: 'Limited Time' };
  const ev = new Map(json(path.join(DATA, 'offline', 'events.json')).events.map(e => [String(e.area), e])), used = new Set();
  for (const [id, s] of N.summons) {
    const r = bi.rows[id]; s.sec.forEach(g => used.add(g));
    if (!r) { wrong.push(`summon ${id} ${s.name}: not on the site`); continue; }
    const here = String(r[col('groups')] || '').split(',').filter(Boolean);
    if ([...here].sort().join() !== [...s.sec].sort().join()) wrong.push(`summon ${id} ${s.name}: ${secs(here)} on the site, ${secs(s.sec)} in the release`);
    if (TAB[s.tab] && r[col('tab')] !== TAB[s.tab]) wrong.push(`summon ${id} ${s.name}: tab ${r[col('tab')]} on the site, ${TAB[s.tab]} in the release`);
    if (!s.sec.length) wrong.push(`summon ${id} ${s.name}: no section in the release, so the site can't place it`);
  }
  for (const id of Object.keys(bi.rows)) if (!N.summons.has(id)) wrong.push(`summon ${id} ${bi.rows[id][0]}: on the site, not in the release`);
  for (const [id, e] of N.events) { used.add(e.sec[0]); const x = ev.get(id); if (!x) wrong.push(`event ${id} ${e.name}: not on the site`); else if (x.group !== e.sec[0]) wrong.push(`event ${id} ${e.name}: ${say(x.group)} on the site, ${say(e.sec[0])} in the release`); }
  for (const id of ev.keys()) if (!N.events.has(id)) wrong.push(`event ${id} ${ev.get(id).name}: on the site, not in the release`);
  for (const g of used) if (g !== 'other' && !named(g)) wrong.push(`the release has a section "${g}" the site has no name for (SEASON in site/app/offline.js)`);
}
const label = c => (c === pin.commit.slice(0, 12) ? pin.version : c === pin.previous?.commit.slice(0, 12) ? pin.previous.version : c);
fs.writeFileSync(path.join(ROOT, 'tools', 'cache', 'moves-report.md'), [`# What moved: ${oldC ? label(oldC) : '?'} → ${label(newC)}`, '', ...(wrong.length ? [`## ${wrong.length} not in the release's section on the site`, '', ...wrong.map(w => `- ${w}`), ''] : []), ...(md.length ? md : ['Nothing moved.', ''])].join('\n'));
const told = sum.filter(s => !s.startsWith('0 '));
console.log(`sections, ${oldC ? label(oldC) : 'no earlier release'} → ${label(newC)}: ${told.length ? told.join(', ') : 'nothing moved'} (tools/cache/moves-report.md)`);
if (unknown.size) console.log(`  ${unknown.size} unit numbers in the pools belong to no unit on the site: ${[...unknown].slice(0, 8).join(', ')}`);
if (wrong.length) { console.log(`${wrong.length} in another section on the site than in the release:\n  ${wrong.slice(0, 15).join('\n  ')}`); process.exit(1); }
if (newC === pin.commit.slice(0, 12)) console.log(`sections: all ${N.summons.size} summons and ${N.events.size} events are where the release has them`);
