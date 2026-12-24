// eo-bestiary.mjs: every enemy of every quest, gathered by species (owner, 2026-12-24: a Bestiary, and "Dropped by" on item
// pages). Called by eo-detail.mjs, which has the tables open; tools/ffbe-bestiary.mjs turns the result into pages.
// A quest's place: its event, else its dungeon and area, from the offline app's tables with the Global names first.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { hpOf } from './eo-battles.mjs';

const AIL = ['Poison', 'Blind', 'Sleep', 'Silence', 'Paralyze', 'Confuse', 'Disease', 'Petrify']; // the order of D9Nb7jgd, as on units and gear
const grow = (r, a) => { if (!(a > 0)) return r; return r ? [Math.min(r[0], a), Math.max(r[1], a)] : [a, a]; };
const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
const most = m => [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));

export function collectBestiary({ ROOT, fights, eventOf, missionMst, tMission, T, reward, resOf, racesOf, en, CJK }) {
  const gl = f => { try { return JSON.parse(readFileSync(path.join(ROOT, 'tools', 'cache', 'datamine', 'gl', `${f}.json`), 'utf8')); } catch { return {}; } };
  const glDungeon = gl('dungeons'), glMission = gl('missions'), tDungeon = T('F_TEXT_DUNGEON_NAME'), tArea = T('F_TEXT_AREA_NAME');
  const say = s => String(s || '').replace(/\u001a/g, '').replace(/<br\s*\/?>|\n/gi, ' ').replace(/\s+/g, ' ').trim();
  const good = (...l) => l.map(say).find(s => s && !CJK.test(s)) || '';
  const placeOf = mid => {
    const e = eventOf.get(mid); if (e) return { id: e.key, name: e.name, area: '', event: true };
    const m = missionMst.get(mid), d = String(m?.U9iHsau3 || glMission[mid]?.dungeon_id || ''), name = good(glDungeon[d]?.names?.[0], tDungeon.get(d));
    return d && name ? { id: `d${d}`, name, area: good(tArea.get(String(m?.uv60hgDW || glDungeon[d]?.subregion_id || ''))), event: false } : null;
  };
  const S = new Map(), D = new Map(), P = new Map(); // species, drops by reward, places
  let quests = 0, lost = 0, nameless = 0;
  for (const mid of fights.missions()) {
    const p = placeOf(mid); if (!p) { lost++; continue; }
    const { foes, loose, rebuilt } = fights.foesOf(mid); if (!foes.length) continue;
    quests++;
    if (!P.has(p.id)) P.set(p.id, [p.name, p.area === p.name ? '' : p.area, p.event ? 1 : 0]);
    const quest = good(glMission[mid]?.name, tMission.get(mid)) || p.name, spOf = new Map(foes.map(f => [f.id, f.sp]));
    const drop = (row, sp) => { for (const [field, how] of fights.DROPS) for (const x of new Set(String(row[field] || '').split(',').filter(Boolean))) {
      const [kind, id, n, pct] = x.split(':'), rw = reward(kind, id, 1); if (!rw || rw.k === 'g') continue;
      const key = `${rw.k}:${rw.id || rw.name}`; if (!D.has(key)) { const { n: _, ...r } = rw; D.set(key, { r, by: new Map(), at: new Map() }); }
      const o = D.get(key), put = (m, k, more) => { const l = m.get(k) || { n: null, pct: null, o: 1, ...more?.() }; l.n = grow(l.n, +n || 1); l.pct = grow(l.pct, +pct || 0); if (!rebuilt) l.o = 0; m.set(k, l); return l; };
      if (sp) put(o.by, `${sp}|${how}`, () => ({ at: new Set() })).at.add(p.id);
      const at = put(o.at, p.id, () => ({ q: new Set(), sp: new Set() })); at.q.add(mid); if (sp) at.sp.add(sp);
    } };
    for (const f of foes) {
      const body = f.parts[0]; if (!body) continue;
      if (!f.sp) { nameless++; } else {
        if (!S.has(f.sp)) S.set(f.sp, { names: new Map(), races: new Map(), res: new Map(), imm: new Map(), lv: null, hp: null, boss: 0, at: new Map() });
        const s = S.get(f.sp), lv = +body['7wV3QZ80'] || 0, hp = hpOf(body, f.boss), nm = fights.called(f);
        if (nm) bump(s.names, nm); bump(s.races, JSON.stringify(racesOf(body.a9qg8vnP))); bump(s.res, JSON.stringify(resOf(body.hn42BL3Q)));
        bump(s.imm, JSON.stringify(String(body.D9Nb7jgd || '').split(',').map((v, i) => (+v >= 100 ? AIL[i] : null)).filter(Boolean)));
        s.lv = grow(s.lv, lv); s.hp = grow(s.hp, hp); if (f.boss) s.boss = 1;
        const a = s.at.get(p.id) || { q: new Set(), lv: null, hp: null, boss: 0, o: 1 };
        a.q.add(quest); a.lv = grow(a.lv, lv); a.hp = grow(a.hp, hp); if (f.boss) a.boss = 1; if (!rebuilt) a.o = 0; s.at.set(p.id, a);
      }
      for (const part of f.parts) drop(part, f.sp);
    }
    for (const { who, row } of loose) drop(row, who != null ? spOf.get(who) : null);
  }
  const out = {
    places: Object.fromEntries(P),
    species: Object.fromEntries([...S].map(([id, s]) => [id, { names: most(s.names).map(x => x[0]), races: JSON.parse(most(s.races)[0][0]), res: JSON.parse(most(s.res)[0][0]), resN: s.res.size, imm: JSON.parse(most(s.imm)[0][0]), lv: s.lv, hp: s.hp, boss: s.boss,
      at: [...s.at].map(([p, a]) => [p, a.q.size, a.lv, a.hp, a.boss, a.o, [...a.q].slice(0, 12)]) }])),
    drops: [...D.values()].map(d => ({ r: d.r, by: [...d.by].map(([k, l]) => [...k.split('|'), l.n, l.pct, l.o, [...l.at]]), at: [...d.at].map(([p, l]) => [p, l.q.size, l.pct, l.o, [...l.sp]]) })),
  };
  return { out, line: `bestiary: ${S.size} species in ${quests} quests at ${P.size} places, ${D.size} different drops; ${lost} missions without a place, ${nameless} enemies without a species` };
}
