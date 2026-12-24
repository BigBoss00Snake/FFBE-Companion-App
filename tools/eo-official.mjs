// eo-official.mjs: who you fight and what they can drop, for the event pages on the Official side (owner, 2026-12-24).
// Called by eo-detail.mjs, which has the tables open. Writes data/fights.json (the events that have one) and data/fights/<key>.json:
//   { key, battles: [{ name, at, foes, loot }], monsters, rewards }   at: the wiki battle it belongs to (its place in data/battles), or null
// A quest belongs to an event when the offline app files it there (events.json key), or, for the events it doesn't run, when
// it has the exact name of one of the event's battles on the wiki and nobody else's event has that name.
// This side is the original game: its own tables, without the offline app's corrections. A fight that app rebuilt from the
// wiki's list of enemies shows only who is in it (`only`), and a fight it made up is left out. When the wiki names the bosses of
// an event and not one of them is here, the quest's number was used again for another fight: the event is left out.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const flat = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/\blvl?\b\.?/g, 'lv').replace(/[^a-z0-9]+/g, ' ').trim();

// the wiki's boss under another name in the game's tables (read by hand, 2026-12-24)
const SAME = new Set(['opera-house-stage', 'chronicle-battle-ultros', 'the-calamity-of-ardra--jp', 'land-swarming-with-omega-spawn', 'the-raging-gales-of-chaos--jp']);
const bare = s => flat(s).replace(/ /g, '');

export function officialFights({ DATA, fights, events, byArea, missionName, pictured }) {
  const json = f => JSON.parse(readFileSync(path.join(DATA, f), 'utf8'));
  const index = json('events-index.json').rows, OUT = path.join(DATA, 'fights');
  const wikiOf = k => (existsSync(path.join(DATA, 'battles', `${k}.json`)) ? json(`battles/${k}.json`).battles : []);
  const quests = new Map(), filed = new Map(), taken = new Set();
  for (const ev of events) if (ev.key) for (const m of byArea.get(String(ev.area))?.missions || []) { if (!filed.has(ev.key)) filed.set(ev.key, new Set()); filed.get(ev.key).add(String(m)); }
  for (const ev of events) if (ev.key) for (const m of byArea.get(String(ev.area))?.missions || []) taken.add(String(m));
  const all = fights.missions();
  for (const m of all) { const n = flat(missionName(m)); if (n && !taken.has(m)) { if (!quests.has(n)) quests.set(n, []); quests.get(n).push(m); } }
  const wiki = new Map(Object.keys(index).map(k => [k, wikiOf(k)])), claims = new Map();
  const namesOf = k => { const w = wiki.get(k), l = w.map(b => flat(b.name)).filter(Boolean); return l.length ? l : [flat(index[k][0])]; };
  for (const k of wiki.keys()) if (!filed.has(k)) for (const n of new Set(namesOf(k))) claims.set(n, (claims.get(n) || 0) + 1);
  rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
  const bossesOf = k => (existsSync(path.join(DATA, 'team-events', `${k}.json`)) ? json(`team-events/${k}.json`).groups.flatMap(g => g.bosses.map(b => bare(b.name))).filter(Boolean) : []);
  // HP is shown only where it doesn't contradict the wiki's: some bosses are stored as a base that each level multiplies
  const checkHp = (k, M) => {
    const f = path.join(DATA, 'team-events', `${k}.json`); if (!existsSync(f)) return 0;
    let off = 0;
    for (const b of json(`team-events/${k}.json`).groups.flatMap(g => g.bosses)) {
      const same = M.filter(m => m[2] && bare(m[0]) === bare(b.name)); if (!b.hp || !same.length) continue;
      if (!same.some(m => { const [a, z] = [m[2], m[2]].flat().length > 2 ? m[2] : [m[2], m[2]]; return b.hp >= a * 0.99 && b.hp <= z * 1.01; })) for (const m of same) { m[2] = 0; off++; }
    }
    return off;
  };
  const roster = m => JSON.stringify([...new Set(fights.foesOf(m, true).foes.map(fights.called))].sort());
  const pick = l => (l?.length && new Set(l.map(roster)).size === 1 ? [l[0]] : []); // reruns of one quest: the same enemies, or none
  const n = { filed: 0, named: 0, battles: 0, placed: 0, only: 0, changed: 0, hp: 0 }, other = [], done = [];
  for (const [k, w] of wiki) {
    const mids = filed.has(k) ? [...filed.get(k)] : [...new Set(namesOf(k).filter(x => claims.get(x) === 1).flatMap(x => pick(quests.get(x))))];
    if (!mids.length) continue;
    const t = fights.tables(), list = [];
    for (const m of mids) {
      if (fights.changed(m)) {
        const seen = new Set(), foes = fights.rosterOf(m).filter(x => !seen.has(x.join()) && seen.add(x.join())).map(([name, sp, boss]) => {
          const row = [name, 0, 0, boss ? 1 : 0, [], {}, sp, pictured(sp) ? 1 : 0], key = JSON.stringify(row);
          if (!t.mAt.has(key)) { t.mAt.set(key, t.M.length); t.M.push(row); }
          return t.mAt.get(key);
        });
        if (foes.length) { list.push({ id: m, name: missionName(m) || null, at: null, foes, loot: [], only: true }); n.only++; } else n.changed++;
        continue;
      }
      const f = fights.read(m, t, true); if (f?.foes.length) list.push({ id: m, name: missionName(m) || null, at: null, ...f });
    }
    if (!list.length) continue;
    const want = bossesOf(k), have = t.M.map(x => bare(x[0])).filter(Boolean);
    if (want.length && !SAME.has(k) && !want.some(b => have.some(x => x.includes(b) || b.includes(x)))) { other.push(k); continue; }
    n.hp += checkHp(k, t.M);
    // each fight goes with the wiki's battle of the same name; a lone fight with a lone battle
    for (const b of list) { const same = w.map((x, i) => [flat(x.name), i]).filter(x => x[0] && x[0] === flat(b.name)); if (same.length === 1 && list.filter(x => flat(x.name) === flat(b.name)).length === 1) b.at = same[0][1]; }
    if (w.length === 1 && list.length === 1) list[0].at = 0;
    writeFileSync(path.join(OUT, `${k}.json`), JSON.stringify({ key: k, battles: list, monsters: t.M, rewards: t.R }));
    done.push(k); n[filed.has(k) ? 'filed' : 'named']++; n.battles += list.length; n.placed += list.filter(b => b.at != null).length;
  }
  writeFileSync(path.join(DATA, 'fights.json'), JSON.stringify(done)); // so the page doesn't ask for a file that isn't there
  return `official events: ${n.filed + n.named} of ${wiki.size} with their enemies (${n.filed} by the offline app's list, ${n.named} by the name of the quest), ${n.battles} fights, ${n.placed} beside their wiki battle; ${n.only} with names only, ${n.hp} bosses without HP (the wiki has another figure), ${n.changed} left out as the offline app's own; another fight under the same number: ${other.length} ${other.join(', ')}`;
}
