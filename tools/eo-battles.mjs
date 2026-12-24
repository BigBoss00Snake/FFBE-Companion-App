// eo-battles.mjs: who you fight in every battle, and what each enemy can drop. Used by eo-detail.mjs.
// The offline app builds a fight from the game's own battle tables, and this follows the same path (its battle_content.py):
//   mission -> waves (F_MISSION_PHASE_MST, type 2) -> the groups a wave can roll (F_BATTLE_LOTTERY_MST) -> the enemies of
//   a group (F_BATTLE_GROUP_MST) -> an enemy's level, HP and drop lists (F_MONSTER_PARTS_MST)
// A fight rebuilt by the offline app (event_encounters.json) wins; a mission tied to another one (event_battles.json) uses
// that one's waves and its corrections. Every group a wave can roll is read, not only the likeliest: the page lists what CAN
// appear. An entry's rate is the one the record gives; which of several entries is rolled is not documented anywhere.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const DROPS = [['9BetM2Ds', 'd'], ['MZn8LC6H', 'r'], ['Vf5DGw07', 'u'], ['3frn4ILX', 's'], ['IRf10dwx', 'S']]; // drop, rare drop, unit, steal, rare steal
const groupBy = (rows, k) => { const m = new Map(); for (const r of rows) { if (!m.has(r[k])) m.set(r[k], []); m.get(r[k]).push(r); } return m; };

// About 60 late bosses are stored on a scale the tables don't explain (HP 200 where the wiki has 100,000,000): a boss of level
// 80 or more with 1,000 HP or less has no HP we can state (2026-12-24, checked against the wiki's bosses)
export const hpOf = (row, boss) => { const hp = +row?.fh31sk7B || 0; return boss && +row['7wV3QZ80'] >= 80 && hp <= 1000 ? 0 : hp; };

export function battleReader({ CACHE, encounters, nameOf, resOf, racesOf, reward, hasPic = () => false, log = console.log }) {
  const file = t => path.join(CACHE, `source__server__content__battle__${t}.tsv`);
  const table = t => {
    const lines = readFileSync(file(t), 'utf8').split('\n').filter(l => l.trim());
    const fields = JSON.parse(lines[0].replace(/^#\s*/, '')).fields;
    return lines.slice(1).map(l => Object.fromEntries(l.replace(/\r$/, '').split('\t').map((v, i) => [fields[i], v])));
  };
  const need = ['F_MISSION_PHASE_MST', 'F_BATTLE_LOTTERY_MST', 'F_BATTLE_GROUP_MST', 'F_MONSTER_PARTS_MST'];
  const missing = need.filter(t => !existsSync(file(t)));
  if (missing.length) log(`warning: no ${missing.join(', ')} in ${CACHE}: enemies and drops are left out`);
  const [phases, lottery, groups, parts] = missing.length ? [new Map(), new Map(), new Map(), new Map()]
    : [groupBy(table(need[0]), 'qo3PECw6'), groupBy(table(need[1]), 'c2gnh6Jd'), groupBy(table(need[2]), '2fY1IomW'), groupBy(table(need[3]), 'xqartN26')];
  const bindFile = path.join(CACHE, 'source__server__event_battles.json');
  const bindings = existsSync(bindFile) ? JSON.parse(readFileSync(bindFile, 'utf8')).missions || {} : {};
  // exploration maps start their fights from the map itself: groups numbered after the mission, and the ones its map names
  const fieldFile = path.join(CACHE, 'source__server__content__field_group_bindings.json');
  const fieldOf = existsSync(fieldFile) ? JSON.parse(readFileSync(fieldFile, 'utf8')).missions || {} : {};
  const numbered = new Map();
  for (const g of groups.keys()) if (g.length > 2) { const m = g.slice(0, -2); if (!numbered.has(m)) numbered.set(m, []); numbered.get(m).push(g); }
  // the same Japanese name in English under another number (トンベリ is Tonberry wherever it is named)
  const english = new Map();
  for (const [id, rows] of parts) { const e = nameOf(id, ''), jp = rows[0].G4L0YIB2; if (e && !/[\u3040-\u9fff]/.test(e) && jp && !english.has(jp)) english.set(jp, e); }
  const unread = {};
  // enemy -> its species: the number of its picture and of its entry in the game's own bestiary (F_MONSTER_MST)
  const species = new Map(existsSync(file('F_MONSTER_MST')) ? table('F_MONSTER_MST').map(r => [r.xqartN26, r.V9j8wJcC]) : []);

  // the waves of a mission: [[{ id, boss, parts: [rows] }]], or null when it has no fight on record
  // the Chronicle Battles' drops for each level, which the offline app took from the wiki: right for the original too
  const wikiDrops = b => (/chronicle.*stage_drops$/.test(b.basis || '') ? Object.fromEntries(Object.entries(b.part_overrides || {}).map(([k, o]) => [k, Object.fromEntries(Object.entries(o).filter(([f]) => f === '9BetM2Ds' || f === 'MZn8LC6H'))])) : undefined);
  // `original`: as the game had it, without the offline app's corrections to HP and drops
  const fromTables = (mid, original = false) => {
    const b0 = bindings[mid], b = original && b0 ? { source: b0.source, waves: b0.waves, part_overrides: wikiDrops(b0) } : b0;
    let waves = (phases.get(b ? b.source : mid) || []).filter(p => p.gou39JeI === '2').sort((x, y) => x['6v7y3QcJ'] - y['6v7y3QcJ']);
    if (b?.waves > 0 && b.waves < waves.length) waves = waves.slice(0, b.waves);
    const slot = s => ({ id: s.xqartN26, boss: s['3t7pZM5V'] === '1', parts: partsOf(s.xqartN26) });
    const swap = new Map((b?.field_bundle?.bV34YIJQ || []).map(r => [`${r.xqartN26}:${r['6Yc4RkdM']}`, r]));
    const partsOf = id => { const own = [...swap.values()].filter(r => r.xqartN26 === id);
      return (own.length ? own : parts.get(id) || []).map(r => ({ ...r, ...(b?.part_overrides?.[`${id}:${r['6Yc4RkdM']}`] || b?.part_overrides?.[id] || {}) })); };
    if (!waves.length) { const g = [...new Set([...(numbered.get(mid) || []), ...(fieldOf[mid] || []).map(String)])]; return g.length ? [g.flatMap(x => (groups.get(x) || []).map(slot))] : null; }
    return waves.map(p => (lottery.get(p['6uIYE15X']) || []).filter(l => +l.ixDq7yJ8 > 0)
      .flatMap(l => (groups.get(l['2fY1IomW']) || []).map(slot)));
  };
  // a rebuilt fight carries its own enemies; its drops are rows of their own, by enemy or by wave
  const fromBundle = b => {
    const stats = groupBy(b.bV34YIJQ || [], 'xqartN26'), slots = b.Bi6hVv34 || [];
    const seen = new Set(), foes = [];
    for (const s of slots) { const k = `${s.xqartN26}:${s['3t7pZM5V']}`; if (!seen.has(k)) { seen.add(k); foes.push({ id: s.xqartN26, boss: s['3t7pZM5V'] === '1', parts: stats.get(s.xqartN26) || [] }); } }
    for (const id of stats.keys()) if (!foes.some(f => f.id === id)) foes.push({ id, boss: false, parts: stats.get(id) });
    const waveGroup = new Map((b.an6TB4WS || []).map(p => [p['6v7y3QcJ'], p['2fY1IomW']]));
    const loose = [];
    for (const r of [...(b.y35YvQjZ || []), ...(b['6v0LPiRe'] || []), ...(b.JR7jZci2 || [])]) {
      const g = waveGroup.get(r['6v7y3QcJ']);
      const inWave = [...new Set(slots.filter(s => s['2fY1IomW'] === g).map(s => s.xqartN26))];
      // the row names its enemy when it carries a real group; else it sums up the wave, and one kind of enemy settles it
      const who = r['6v7y3QcJ'] == null || r['2fY1IomW'] === g ? r.xqartN26 : inWave.length === 1 ? inWave[0] : null;
      loose.push({ who, row: r });
    }
    const kind = new Map((b.wbet57nF || []).map(r => [r.xqartN26, r.V9j8wJcC]));
    for (const f of foes) f.sp = kind.get(f.id);
    return { foes, loose };
  };
  // everyone in a mission, one by one; `rebuilt`: the offline app made the fight again itself
  // a fight the offline app rebuilt, wrote itself or adapted: not the original game's (its own notes say which)
  const changed = mid => { const b = bindings[mid]; return !!encounters[mid]?.bundle || (!!b && (/^authored|^retained_mission_increase/.test(b.basis || '') || b.source_kind === 'approved_offline_adaptation' || !!b.field_bundle)); };
  const foesOf = (mid, original = false) => {
    if (original) { const foes = []; for (const f of changed(mid) ? [] : (fromTables(mid, true) || []).flat()) if (!foes.some(x => x.id === f.id)) foes.push({ ...f, sp: species.get(f.id) || null }); return { foes, loose: [], rebuilt: false }; }
    const own = encounters[mid]?.bundle, rebuilt = !!own?.bV34YIJQ?.length;
    const { foes, loose } = rebuilt ? fromBundle(own) : { foes: [], loose: [] };
    // a rebuilt map only adds to the fights its map already had
    if (!own?.an6TB4WS?.length) for (const f of (fromTables(mid) || []).flat()) if (!foes.some(x => x.id === f.id)) foes.push(f);
    for (const f of foes) f.sp ||= species.get(f.id) || null;
    return { foes, loose, rebuilt };
  };
  // the level some names end in ("Dire Rat Lv99") is a figure of its own
  const called = f => (f.parts[0] ? String(nameOf(f.id, f.parts[0].G4L0YIB2, english.get(f.parts[0].G4L0YIB2))).replace(/\s*Lv\.?\s*\d+$/i, '').trim() : '');

  // M and R are the file's own tables of enemies and rewards, so a name is written once per event
  return {
    unread, foesOf, changed, called, DROPS,
    // who a rebuilt fight brings, when the offline app took its enemies from the wiki's list: the names are the original's,
    // its levels, HP and drops are not. [[name, species, boss]] or []
    rosterOf(mid) {
      const e = encounters[mid]; if (!e?.bundle?.bV34YIJQ?.length || !/fandom\.com/.test(e.source_url || '') || Object.keys(e).some(k => /^authored/.test(k))) return [];
      return fromBundle(e.bundle).foes.map(f => [called(f), f.sp || null, f.boss]).filter(x => x[0]);
    },
    missions: () => [...new Set([...phases.keys(), ...numbered.keys(), ...Object.keys(fieldOf), ...Object.keys(encounters)])],
    tables: () => ({ M: [], R: [], mAt: new Map(), rAt: new Map() }),
    read(mid, t, original = false) {
      const { foes, loose } = foesOf(mid, original);
      if (!foes.length) return null;
      const here = new Map(), loot = new Map();
      const add = (raw, how, foe) => {
        for (const e of new Set(String(raw || '').split(',').filter(Boolean))) {
          const [kind, id, n, pct] = e.split(':');
          const rw = reward(kind, id, 1);
          if (!rw) { unread[kind] = (unread[kind] || 0) + 1; continue; }
          const rk = `${rw.k}:${rw.id || rw.name}`;
          if (!t.rAt.has(rk)) { t.rAt.set(rk, t.R.length); const { n: _, ...rest } = rw; t.R.push(rest); }
          const k = `${rk}|${how}`, l = loot.get(k) || { r: t.rAt.get(rk), how, n: [+n || 1, +n || 1], pct: [+pct || 0, +pct || 0], from: new Set() };
          l.n = [Math.min(l.n[0], +n || 1), Math.max(l.n[1], +n || 1)]; l.pct = [Math.min(l.pct[0], +pct || 0), Math.max(l.pct[1], +pct || 0)];
          if (foe != null) l.from.add(foe);
          loot.set(k, l);
        }
      };
      const at = new Map(); // enemy id -> its place in this battle's list
      for (const f of foes) {
        const body = f.parts[0]; if (!body) continue;
        const name = called(f); if (!name) continue;
        const lv = +body['7wV3QZ80'] || 0, hp = hpOf(body, f.boss), res = resOf(body.hn42BL3Q);
        const k = `${name}|${f.boss}|${f.sp}`;
        let o = here.get(k);
        if (!o) here.set(k, o = { i: here.size, name, sp: f.sp, boss: f.boss, lv: [lv, lv], hp: [hp, hp], res, races: racesOf(body.a9qg8vnP) });
        o.lv = [Math.min(o.lv[0], lv), Math.max(o.lv[1], lv)]; if (hp) o.hp = [Math.min(o.hp[0] || hp, hp), Math.max(o.hp[1], hp)];
        for (const el of Object.keys(o.res)) if (o.res[el] !== res[el]) delete o.res[el]; // only what every one of them shares
        at.set(f.id, o.i);
        for (const p of f.parts) for (const [field, how] of DROPS) add(p[field], how, o.i);
      }
      for (const { who, row } of loose) for (const [field, how] of DROPS) add(row[field], how, who != null ? at.get(who) : null);
      const two = ([a, b]) => (a === b ? a : [a, b]);
      const order = { u: 0, d: 1, r: 2, S: 3, s: 4 };
      return {
        foes: [...here.values()].map(o => {
          const row = [o.name, two(o.lv), two(o.hp), o.boss ? 1 : 0, o.races, o.res, o.sp, hasPic(o.sp) ? 1 : 0], k = JSON.stringify(row);
          if (!t.mAt.has(k)) { t.mAt.set(k, t.M.length); t.M.push(row); }
          return t.mAt.get(k);
        }),
        loot: [...loot.values()].sort((a, b) => order[a.how] - order[b.how] || b.pct[1] - a.pct[1]).map(l => [l.r, l.how, two(l.n), two(l.pct), [...l.from]]),
      };
    },
  };
}
