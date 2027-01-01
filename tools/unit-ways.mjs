// unit-ways.mjs: how to get the units no summon and no shop gave: story units (season, place and quest) and event reward units
// (owner, 2026-12-31). Writes units/<id>.json > ways: [{ kind, season, path, quest, id, then, event, key, mission, notes }].
//   story   tools/unit-story.json, by hand; each quest number must be in data/campaign.json, and must agree with the story rewards
//           Exvius Offline gives (story_reward_repairs.json), or the build stops
//   events  the original game's own quest rewards and missions (tools/cache/datamine/<gl|jp>/missions.json), by unit number
//   dates   tools/unit-dates.json: release dates for the units no banner dates (units/<id>.json and units.json)
// Runs after ffbe-save.mjs, which writes campaign.json. Safe to run again.   node tools/unit-ways.mjs [-v]
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), CACHE = path.join(ROOT, 'tools', 'cache');
const json = f => JSON.parse(readFileSync(f, 'utf8')), CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
const hand = json(path.join(ROOT, 'tools', 'unit-story.json')).units, camp = json(path.join(DATA, 'campaign.json'));
const events = json(path.join(DATA, 'events-index.json')).rows, ix = json(path.join(DATA, 'units.json')), copies = new Set(ix.copies);
const pin = json(path.join(ROOT, 'tools', 'exvius-offline.json'));

const quests = new Map(); // story quest -> { name, path }
for (const w of camp.worlds) for (const r of w.regions) for (const s of r.subs) for (const [, dungeon, list] of s.d) for (const [id, name] of list) quests.set(id, { name, path: [...new Set([w.name.replace(/ \d+$/, ''), r.name, dungeon])] });
const keyOf = new Map(Object.entries(events).map(([k, r]) => [r[0].toLowerCase(), k]));

const wrong = [];
const repairs = path.join(CACHE, 'offline', pin.commit.slice(0, 12), 'source__server__content__story_reward_repairs.json');
const theirs = new Map((existsSync(repairs) ? json(repairs).rewards : []).filter(r => /^10:/.test(r.reward)).map(r => [r.reward.split(':')[1], [r.mission, ...(r.evidence?.alternate_missions || r.alternate_missions || [])]]));
for (const [id, x] of Object.entries(hand)) {
  if (ix.rows[id]?.[0] !== x.name) wrong.push(`${id}: the site calls this unit ${ix.rows[id]?.[0]}, not ${x.name}`);
  if (x.quest && !quests.has(x.quest)) wrong.push(`${x.name}: no story quest ${x.quest}`);
  if (x.quest && theirs.has(id) && !theirs.get(id).includes(x.quest)) wrong.push(`${x.name}: quest ${x.quest} here, ${theirs.get(id).join('/')} in Exvius Offline`);
  if (x.key && !events[x.key]) wrong.push(`${x.name}: no event page ${x.key}`);
}
for (const id of theirs.keys()) if (!hand[id] && ix.rows[id]) wrong.push(`${ix.rows[id][0]} (${id}) comes from story quest ${theirs.get(id)[0]} in Exvius Offline: add it to tools/unit-story.json`);
if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); }

/* the units that need it, and every star form's number */
const dir = path.join(DATA, 'units'), U = new Map(), formOf = new Map();
for (const f of readdirSync(dir)) {
  const raw = readFileSync(path.join(dir, f), 'utf8'), u = JSON.parse(raw), id = String(u.id); U.set(id, { u, raw, f });
  if (copies.has(id) || u.shiftOf || u.banners?.length || u.shops?.length || /^90/.test(id)) continue; // 90…: moogles, pots, cactuars
  for (const x of [id, ...(u.forms || []).map(y => String(y.id))]) formOf.set(x, id);
}
const given = new Map(); // unit -> quest -> { name, event, key, mission }
for (const s of ['gl', 'jp']) for (const [m, q] of Object.entries(json(path.join(CACHE, 'datamine', s, 'missions.json')))) {
  const take = (r, mission) => {
    const id = r?.[0] === 'UNIT' && formOf.get(String(r[1])); if (!id || hand[id]) return;
    if (!given.has(id)) given.set(id, new Map());
    const area = camp.areas[camp.dun[m.slice(0, -2)]], name = area && !CJK.test(area[0]) ? area[0] : null, g = given.get(id), old = g.get(m);
    if (old) { if (CJK.test(old.quest || 'ア') && q.name && !CJK.test(q.name)) old.quest = q.name; return; }
    g.set(m, { kind: 'event', quest: q.name || null, id: m, event: name, key: area?.[1] || (name && (keyOf.get(name.toLowerCase()) || keyOf.get(`${name.toLowerCase()} (event)`))) || null, mission });
  };
  for (const r of q.rewards || []) take(r, null);
  for (const c of q.challenges || []) take(c.reward, /^complete the quest$/i.test((c.parsed || []).join()) ? null : (c.parsed || []).join(', '));
}
const names = new Map(); // English names of quests the Global data has in Japanese only
for (const l of readFileSync(path.join(CACHE, 'offline', 'text', 'F_TEXT_MISSION.ndjson'), 'utf8').split('\n')) if (l) { const r = JSON.parse(l), k = r.key.slice(r.key.lastIndexOf('_') + 1); if (r.v?.[0]) names.set(k, r.v[0]); }

const waysOf = id => {
  const x = hand[id];
  if (x) { const q = quests.get(x.quest); return [{ kind: x.kind, season: x.season || null, path: q?.path || [], quest: q?.name || null, id: x.quest || null, then: x.then || null, event: x.event || null, key: x.key || null, mission: null, notes: x.notes || [] }]; }
  const seen = new Set();
  return [...(given.get(id)?.values() || [])].map(w => ({ season: null, path: [], then: null, notes: [], ...w, quest: CJK.test(w.quest || 'ア') ? names.get(w.id) || w.quest : w.quest }))
    .sort((a, b) => !a.key - !b.key || a.id - b.id).filter(w => { const k = w.key || w.event || w.id; return !seen.has(k) && seen.add(k); }); // one card an event: its first quest
};
const SRC = [{ label: 'FFBE Wiki: story quest rewards', url: 'https://exvius.fandom.com/wiki/General_Quests' }];
const DATES = json(path.join(ROOT, 'tools', 'unit-dates.json')).units, DSRC = { label: 'FFBE Wiki: Update Schedule', url: 'https://exvius.fandom.com/wiki/Update_Schedule' };
const cGL = ix.fields.indexOf('released'), cJP = ix.fields.indexOf('releasedJp');
for (const [id, x] of Object.entries(DATES)) if (ix.rows[id]?.[0] !== x.name) { console.error(`${id}: the site calls this unit ${ix.rows[id]?.[0]}, not ${x.name}`); process.exit(1); }
let n = 0, story = 0, dated = 0;
for (const [id, { u, raw, f }] of U) {
  const w = copies.has(id) ? [] : waysOf(u.shiftOf || id); // a Brave Shift form comes with its unit
  if (w.length) { u.ways = w; n++; if (w[0].season) story++; if (process.argv.includes('-v')) console.log(id, u.name, JSON.stringify(w)); } else delete u.ways;
  u.sources = (u.sources || []).filter(s => s.label !== SRC[0].label); if (w[0]?.kind === 'story') u.sources.push(...SRC); const src = hand[id]?.src; if (src) { u.sources = u.sources.filter(x => x.url !== src[1]); u.sources.push({ label: src[0], url: src[1] }); }
  const d = DATES[id], ours = d && (u.sources || []).some(s => s.label === DSRC.label);
  if (d && (ours || (!u.released?.GL && !u.released?.JP))) { // no banner dates this unit: the schedule does
    u.released = { GL: d.GL || null, JP: d.JP || null }; ix.rows[id][cGL] = d.GL || ''; ix.rows[id][cJP] = d.JP || ''; dated++; if (!ours) u.sources.push(DSRC);
  }
  const out = JSON.stringify(u); if (out !== raw) writeFileSync(path.join(dir, f), out);
}
{ const f = path.join(DATA, 'units.json'), out = JSON.stringify(ix); if (out !== readFileSync(f, 'utf8')) writeFileSync(f, out); }
console.log(`release dates from the Update Schedule: ${dated} units`);
console.log(`ways to get units outside summons and shops: ${n} units (Brave Shift forms counted), ${story} from the story`);
