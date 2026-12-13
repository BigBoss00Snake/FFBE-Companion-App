// release-dates.mjs: when each unit form, piece of equipment, materia, esper and vision card came out, per server, for the
// Team Builder's "Cap to event date" (owner, 2026-12-12: only what was out when the event was released can be picked).
//   node tools/release-dates.mjs        (after units, items, gear and extras; writes data/release/units.json and gear.json)
// Units: the wiki's Update Schedule (tools/cache/wiki/update-schedule.json). "Unit" rows give the release and the stars a
//   unit came out with ("[[Gabranth -Neo Vision-]] NV", "[[Larsa]] 5~7★"), "U. Awakening" rows when an older unit got its
//   6★, 7★, NV or NV+. Where a step has no row: not before the unit itself, nor before that rank existed on the server.
// Gear: the earliest dated source: an event that gives or sells it, or the unit whose trust reward it is (Super Trust: that
//   unit's 7★). Espers: "Esper" rows per star. Vision cards: the unit they belong to.
// What has no date at all is placed between its neighbours by id, where ids run in release order (checked by this tool: it
// prints how far off that is for the ones whose date is known), and marked with "~".
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixYears } from './schedule-years.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data');
const json = p => JSON.parse(fs.readFileSync(path.join(DATA, p), 'utf8'));
const { text: sched, fixed: fixedYears } = fixYears(JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'cache', 'wiki', 'update-schedule.json'), 'utf8'))['Update Schedule']);
const LAUNCH = { GL: '2016-06-29', JP: '2015-10-22' };
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = n => String(n).padStart(2, '0');

/* ---------- the schedule's rows ---------- */
const rows = [];
{
  const L = sched.split('\n');
  let server = null;
  for (let i = 0; i < L.length; i++) {
    if (/^==\s*Japanese Update History/.test(L[i])) server = 'JP';
    else if (/^==\s*Global Update History/.test(L[i])) server = 'GL';
    else if (/^==\s*References/.test(L[i])) server = null;
    const d = server && L[i].match(/^\|\s*(\d{1,2})-([A-Za-z]+)-(\d{4})/);
    if (!d || !/^\|/.test(L[i + 1] || '')) continue;
    rows.push({ server, date: `${d[3]}-${pad(MON[d[2].slice(0, 3).toLowerCase()] || 1)}-${pad(d[1])}`, kind: L[i + 1].replace(/^\|\s*/, '').trim(), text: L[i + 2] || '' });
  }
}
const links = t => [...t.matchAll(/\[\[([^\]|#]+)(?:[^\]]*)?\]\]\s*([\d~★]*(?:NV\+?)?|\{\{Rarity\|[^}]+\}\})/gi)].map(m => ({ title: m[1].trim().replace(/\/JP$/, ''), note: (m[2] || '').replace(/\{\{Rarity\|([^}]+)\}\}/i, '$1★').replace('NV★', 'NV') }));
const RANK = { '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, NV: 8, 'NV+': 9 };
const top = note => { const m = [...note.matchAll(/NV\+|NV|[3-7]/g)].map(x => RANK[x[0]]); return m.length ? Math.max(...m) : 0; };
const first = {}; // server -> rank -> the first day anything had it
for (const r of rows) if (r.kind === 'Unit' || r.kind === 'U. Awakening') for (const l of links(r.text)) for (let k = 6; k <= top(l.note); k++) { const f = (first[r.server] ??= {}); if (!f[k] || r.date < f[k]) f[k] = r.date; }

/* ---------- units ---------- */
const ix = json('units.json'), F = ix.fields, at = k => F.indexOf(k);
const team = json('team-units.json');
const unitTop = id => { const r = ix.rows[id][at('maxRarity')] || ix.rows[id][at('rarity')] || ''; return /NV/.test(r) ? (/\+/.test(r) ? 9 : 8) : +(r.match(/\d/) || [0])[0]; };
const unitLow = id => { const r = ix.rows[id][at('rarity')] || ''; return /NV/.test(r) ? 8 : +(r.match(/\d/) || [0])[0]; };
const byName = new Map();
for (const [id, r] of Object.entries(ix.rows)) { const k = r[0].toLowerCase(); (byName.get(k) || byName.set(k, []).get(k)).push(id); }
const wrongRelease = new Set(fixedYears.map(x => x.slice(0, 13))); // the site's own dates come from the same rows
// several units share a name (Dark Fina 5★, Dark Fina NV): the one whose stars fit the row
const key = s => s.toLowerCase().replace(/[_\s]+/g, ' ').trim();
const find = (title, note, kind) => {
  const k = key(title), c = byName.get(k) || (l => (l.length === 1 ? byName.get(l[0]) : []))([...byName.keys()].filter(x => x.startsWith(`${k} (`) || key(x).replace(/ -.*-$/, '') === k));
  if (c.length < 2) return c;
  const n = top(note), low = +(note.match(/\d/) || [0])[0] || (n >= 8 ? 8 : 0);
  if (kind === 'Unit') { const fit = c.filter(id => !low || unitLow(id) === low); return fit.length ? fit : c.slice(0, 1); }
  const fit = c.filter(id => unitTop(id) >= n && unitLow(id) < n); return fit.length ? fit : c;
};
const U = {}; // id -> server -> { rank: date }
const put = (id, s, rank, date) => { const o = ((U[id] ??= {})[s] ??= {}); if (!o[rank] || date < o[rank]) o[rank] = date; };
let used = 0, lost = new Set();
for (const r of rows) {
  if (r.kind !== 'Unit' && r.kind !== 'U. Awakening') continue;
  for (const l of links(r.text)) {
    const ids = find(l.title, l.note, r.kind);
    if (!ids.length) { lost.add(l.title); continue; }
    used++;
    for (const id of ids) {
      const t = top(l.note);
      if (r.kind === 'Unit') { put(id, r.server, 0, r.date); for (let k = unitLow(id); k <= t; k++) put(id, r.server, k, r.date); }
      else { const from = RANK[(l.note.match(/NV|[3-7]/) || [])[0]] || t; for (let k = Math.min(from, t); k <= t; k++) if (k) put(id, r.server, k, r.date); }
    }
  }
}
// the release the site already shows (the schedule, and a Brave Shift form's date from its unit)
for (const [id, r] of Object.entries(ix.rows)) for (const [s, f] of [['GL', 'released'], ['JP', 'releasedJp']]) if (r[at(f)] && !wrongRelease.has(`${s} ${r[at(f)]}`)) put(id, s, 0, r[at(f)]);
// units of the first day: the standard and story units no row mentions
const own = (s, id) => U[id]?.[s]?.[0];
for (const [id, r] of Object.entries(ix.rows)) if (/^Story Units$|^Standard Summon$/.test(r[at('acquisition')] || '') && !own('GL', id)) { put(id, 'GL', 0, LAUNCH.GL); if (!own('JP', id)) put(id, 'JP', 0, LAUNCH.JP); }

/* ---------- placing what has no date between its neighbours (ids of one series run in release order) ---------- */
// known: [[id number, date]] sorted by id -> the median date of the nearest known ids on both sides
const day = d => Date.parse(d) / 864e5, iso = n => new Date(Math.round(n) * 864e5).toISOString().slice(0, 10);
function neighbours(known, id, n = 2) {
  let i = known.findIndex(([k]) => k > id); if (i < 0) i = known.length;
  const near = [...known.slice(Math.max(0, i - n), i), ...known.slice(i, i + n)].map(([, d]) => day(d)).sort((a, b) => a - b);
  return near.length ? iso((near[Math.floor((near.length - 1) / 2)] + near[Math.ceil((near.length - 1) / 2)]) / 2) : null;
}
const off = []; // [what, how many checked, median days off]
function place(label, list, key, get, set) { // list: ids; key(id): its series; get(id): known date
  const by = new Map();
  for (const id of list) { const g = key(id); (by.get(g) || by.set(g, []).get(g)).push(id); }
  let n = 0; const err = [];
  for (const ids of by.values()) {
    const known = ids.filter(get).map(id => [+id, get(id)]).sort((a, b) => a[0] - b[0]);
    if (known.length < 4) continue;
    if (known.length > 20) for (const [id, d] of known.filter((_, i) => i % 5 === 2)) { const g = neighbours(known.filter(x => x[0] !== id), id); if (g) err.push(Math.abs(day(g) - day(d))); }
    for (const id of ids) if (!get(id)) { const d = neighbours(known, +id); if (d) { set(id, d); n++; } }
  }
  err.sort((a, b) => a - b);
  off.push(`${label}: ${n} placed by id; checked on ${err.length} known ones: half within ${Math.round(err[err.length >> 1] ?? -1)} days, 80% within ${Math.round(err[Math.floor(err.length * .8)] ?? -1)}`);
}
const guessed = { GL: new Set(), JP: new Set() };
for (const s of ['GL', 'JP']) {
  // a unit only the other server had stays without a date here
  const here = Object.keys(ix.rows).filter(id => !id.startsWith('eo-') && (ix.rows[id][at('server')] || 'GL') !== (s === 'GL' ? 'JP' : '-') && !(s === 'JP' && !own('JP', id) && own('GL', id)));
  place(`units ${s}`, here, id => id.slice(0, 3), id => own(s, id), (id, d) => { put(id, s, 0, d); guessed[s].add(id); });
}
const unitsOut = {}, stat = { GL: { dated: 0, awk: 0, era: 0 }, JP: { dated: 0, awk: 0, era: 0 } };
for (const id of Object.keys(ix.rows)) {
  const o = {};
  for (const s of ['GL', 'JP']) {
    const r = U[id]?.[s], low = unitLow(id); if (!r?.[0] && !r?.[low]) continue;
    stat[s].dated++;
    // an estimate gives way to the day its first star is known, and nothing is older than its stars
    if (!r[0] || (guessed[s].has(id) && r[low])) { r[0] = r[low]; guessed[s].delete(id); }
    if (first[s]?.[low] && r[0] < first[s][low]) r[0] = first[s][low];
    const steps = [];
    for (let k = 6; k <= Math.max(unitTop(id), unitLow(id)); k++) {
      if (k <= unitLow(id)) continue;
      const known = r[k]; if (known) stat[s].awk++; else stat[s].era++;
      const d = [known || r[0], r[0], known ? '' : first[s]?.[k] || ''].sort().at(-1);
      if (d > r[0]) steps.push(`${Object.keys(RANK).find(x => RANK[x] === k)}:${d}${known ? '' : '~'}`);
    }
    o[s] = [r[0] + (guessed[s].has(id) ? '~' : ''), ...steps].join(' ');
  }
  if (o.GL || o.JP) unitsOut[id] = [o.GL || '', o.JP || ''];
}
fs.mkdirSync(path.join(DATA, 'release'), { recursive: true });
const write = (f, o) => fs.writeFileSync(path.join(DATA, 'release', f), JSON.stringify(o));
write('units.json', { about: 'Unit id -> [Global, Japan]: release date, then "rank:date" for stars it got later. "~": estimated (tools/release-dates.mjs).', first, rows: unitsOut });

/* ---------- gear: equipment, materia, espers, vision cards ---------- */
const unitDate = (id, s, rank) => { const t = unitsOut[id]?.[s === 'GL' ? 0 : 1]; if (!t) return null; const [base, ...st] = t.split(' '); const x = rank && st.find(y => y.startsWith(rank + ':')); return (x ? x.slice(rank.length + 1) : base).replace('~', ''); };
const gear = json('gear.json'), G = { e: {}, m: {}, es: {}, vc: {} }, src = { event: 0, trust: 0 };
for (const t of ['e', 'm']) for (const id of Object.keys(gear[t])) {
  let x; try { x = json(`items/${t}${id}.json`); } catch { continue; }
  const d = { GL: [], JP: [] };
  for (const e of x.get?.events || []) if (e.start && d[e.server]) d[e.server].push(e.start);
  for (const r of x.get?.trust || []) for (const s of ['GL', 'JP']) { const y = unitDate(r.uid, s, /super/i.test(r.kind) ? '7' : /NV|vision/i.test(r.kind) ? 'NV' : null); if (y) d[s].push(y); }
  const o = ['GL', 'JP'].map(s => d[s].sort()[0] || '');
  if (o[0] || o[1]) { G[t][id] = o; src[(x.get?.events || []).length ? 'event' : 'trust']++; }
}
for (const t of ['e', 'm']) for (const [k, s] of [[0, 'GL'], [1, 'JP']]) {
  const all = Object.keys(gear[t]);
  place(`${t === 'e' ? 'equipment' : 'materia'} ${s}`, all, id => id.slice(0, 3) + id.length, id => { const v = G[t][id]?.[k]; return v && !v.endsWith('~') ? v : ''; }, (id, d) => { (G[t][id] ??= ['', ''])[k] = d + '~'; });
}
const es = json('espers.json');
for (const [id, r] of Object.entries(es.rows)) {
  const o = ['', ''];
  for (const [k, s] of [[0, 'GL'], [1, 'JP']]) {
    const st = {};
    for (const x of rows) if (x.server === s && x.kind === 'Esper') for (const l of links(x.text)) if (l.title.toLowerCase() === r[0].toLowerCase() && !/training board/i.test(x.text)) for (const m of (l.note || '1').matchAll(/\d/g)) if (!st[m[0]] || x.date < st[m[0]]) st[m[0]] = x.date;
    st.any = Object.keys(st).length > 0;
    const low = +Object.keys(st).filter(n => n !== 'any').sort()[0] || 0;
    if (st.any) for (let n = 1; n < low; n++) st[n] = `${LAUNCH[s]}~`; // the first espers have no row of their own: there from the start
    const ok = st.any; delete st.any;
    o[k] = ok ? Object.entries(st).sort().map(([n, d]) => `${n}:${d}`).join(' ') : '';
  }
  G.es[id] = o;
}
const vc = json('visioncards.json');
for (const id of Object.keys(vc.rows)) {
  let x; try { x = json(`visioncards/${id}.json`); } catch { continue; }
  const d = { GL: [], JP: [] };
  const uids = new Set((JSON.stringify(x.get || {}) + JSON.stringify(x.units || [])).match(/\b[1-9]\d{8}\b/g) || []);
  for (const s of ['GL', 'JP']) { for (const u of uids) if (unitsOut[u]) { const y = unitDate(u, s); if (y) d[s].push(y); } for (const r of rows) if (r.server === s && links(r.text).some(l => l.title.toLowerCase() === vc.rows[id][0].toLowerCase())) d[s].push(r.date); }
  G.vc[id] = ['GL', 'JP'].map(s => { const y = d[s].sort()[0]; return y ? (y < (first[s]?.[8] || '') ? first[s][8] : y) : ''; });
}
for (const [k, s] of [[0, 'GL'], [1, 'JP']]) place(`vision cards ${s}`, Object.keys(G.vc), id => id.slice(0, 3), id => { const v = G.vc[id][k]; return v && !v.endsWith('~') ? v : ''; }, (id, d) => { G.vc[id][k] = d + '~'; });
write('gear.json', { about: 'Equipment (e), materia (m) and vision card (vc) id -> [Global, Japan] first date; espers (es) -> "star:date". "~": estimated (tools/release-dates.mjs).', ...G });

/* ---------- events whose page gives no start: the schedule names most of them ---------- */
const te = json('team-events.json'), tf = te.fields, noStart = {};
const plain = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const named = new Map(); // server|name -> earliest date
for (const r of rows) if (/Event|Trial|Challenge|Story|Feature/.test(r.kind)) for (const m of r.text.matchAll(/\[\[([^\]|#]+)(?:\|([^\]]*))?\]\]/g)) for (const n of [m[1], m[2]]) if (n) { const k = `${r.server}|${plain(n.replace(/\/JP$/, ''))}`; if (!named.has(k) || r.date < named.get(k)) named.set(k, r.date); }
let missing = 0;
for (const [id, r] of Object.entries(te.rows)) {
  const st = r[tf.indexOf('start')], early = st && st < LAUNCH[r[tf.indexOf('server')]]; // a start before the game existed is a slip on the wiki
  if (st && !early) continue;
  const d = named.get(`${r[tf.indexOf('server')]}|${plain(r[0])}`);
  if (d) noStart[id] = d; else { if (early) noStart[id] = ''; missing++; }
}
write('events.json', { about: 'Start dates of team-events whose wiki page gives none, or one before the game existed, from the Update Schedule (empty: not known).', rows: noStart });
console.log('events: no start', Object.keys(noStart).length + missing, '· found in the schedule', Object.keys(noStart).length, '· still none', missing);
console.log('years corrected', fixedYears.length, [...new Set(fixedYears)].join('; '));
console.log('schedule rows', rows.length, '· unit links used', used, '· names not found', lost.size, [...lost].slice(0, 12).join(', '));
console.log('first', JSON.stringify(first)); console.log('units', JSON.stringify(stat)); console.log(off.join('\n'));
const cover = (o, n) => ['GL', 'JP'].map((s, k) => `${s} ${Object.values(o).filter(v => v[k] && !String(v[k]).endsWith('~')).length} known, ${Object.values(o).filter(v => String(v[k]).endsWith('~')).length} estimated of ${n}`).join(' · ');
console.log('equipment', cover(G.e, Object.keys(gear.e).length)); console.log('materia', cover(G.m, Object.keys(gear.m).length)); console.log('vision cards', cover(G.vc, Object.keys(vc.rows).length)); console.log('espers', JSON.stringify(Object.fromEntries(Object.entries(G.es).map(([id, v]) => [es.rows[id][0], v]))));
for (const f of ['units.json', 'gear.json', 'events.json']) console.log(f, Math.round(fs.statSync(path.join(DATA, 'release', f)).size / 1024), 'KB');
void team;
