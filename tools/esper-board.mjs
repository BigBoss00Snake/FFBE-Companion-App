// esper-board.mjs: an esper's skill board and levels from the game's own tables (Exvius Offline's packs), for ffbe-extras.mjs.
//   F_BEAST_BOARD_PIECE_MST  every node: place, SP, the star rank it needs, its bit in a save's board, the nodes after it, what
//                            it gives, and for four corner nodes how many Galvanite open it
//   F_BEAST_STATUS_MST       each rank's level cap and stat range; F_BEAST_GROW_MST how far along that range a level is
//   F_BEAST_CP_MST           the SP each level gives
// The datamines alone were not enough (2026-12-12): 24 nodes of Phoenix, Asura, Kokuryu and Garuda were missing, Garuda's SP
// costs were an early version, and 18 espers were listed with 100 levels at 3★ (the cap is 60, where a stat has reached 60%
// of its range: Siren 5,400 HP, not 6,000; the FFBE Wiki agrees).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const nd = f => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l)) : []);
const STAT = { 10: 'HP', 11: 'MP', 12: 'ATK', 13: 'DEF', 14: 'MAG', 15: 'SPR' };
const COL = { HP: 'em5hx4FX', MP: 'L0MX7edB', ATK: 'o7Ynu1XP', DEF: '6tyb58Kc', MAG: 'Y9H6TWnv', SPR: 'sa8Ewx3H' };
const ELEMENT = ['Fire', 'Ice', 'Lightning', 'Water', 'Wind', 'Earth', 'Light', 'Dark'];

// skill(id) -> { name, effects, mp, icon, passive }
export function esperTables(ROOT, skill) {
  const P = path.join(ROOT, 'tools', 'cache', 'offline', 'packs'), T = n => nd(path.join(P, `${n}.ndjson`));
  const pieces = Map.groupBy(T('F_BEAST_BOARD_PIECE_MST'), r => r.Iwfx42Wo);
  const status = new Map(T('F_BEAST_STATUS_MST').map(r => [`${r.Iwfx42Wo}/${r['9fW0TePj']}`, r]));
  const grow = new Map(T('F_BEAST_GROW_MST').map(r => [`${r.aU3o2D4t}/${r.uk6Wh8mw}/${r['7wV3QZ80']}`, +r.UjKF93ok]));
  const sp = new Map(T('F_BEAST_CP_MST').map(r => [r['5hqFc4ey'], String(r.hbm8t3uK).split(',').map(Number)]));
  const icons = new Set();
  return {
    icons,
    // { levels, stats: { HP: [level 1, level cap] ... }, curve: [% of the range at each level], sp } of one rank, or null
    rank(id, n) {
      const r = status.get(`${id}/${n}`); if (!r) return null;
      const cap = +r.aU3o2D4t, curve = Array.from({ length: cap }, (_, i) => grow.get(`${cap}/${r.uk6Wh8mw}/${i + 1}`) ?? null), pct = curve.at(-1) ?? 100;
      return { levels: cap, ...(curve.includes(null) ? {} : { curve }), stats: Object.fromEntries(Object.entries(COL).map(([s, c]) => { const [lo, hi] = r[c].split(',').map(Number); return [s, [lo, Math.floor(lo + (hi - lo) * pct / 100)]]; })),
        sp: (sp.get(r['5hqFc4ey']) || []).slice(1, cap).reduce((a, b) => a + (b || 0), 0) };
    },
    // [{ id, bit, parent, x, y, cost, star, open?, kind, tile, label, stat? | el?, v?, skill? }] or null
    board(id) {
      const list = pieces.get(String(id)); if (!list) return null;
      const parent = new Map(); for (const r of list) for (const c of r.SVZ3fPh0.split(',').filter(Boolean)) parent.set(c, r.wY0Wj9Bt);
      return list.map(r => {
        const t = +r['5oQ2TBpX'], v = +r.Hxy8VP56, [x, y] = r['1XRtI2d9'].split(':').map(Number);
        const n = { id: r.wY0Wj9Bt, bit: +r.xFsTMd83, parent: parent.get(r.wY0Wj9Bt) || null, x, y, cost: +r['0A1BkNWb'], star: +r['9fW0TePj'], ...(+r.XHEZ47ke ? { open: +r.XHEZ47ke } : {}) };
        if (STAT[t]) return { ...n, kind: 'stat', tile: STAT[t].toLowerCase(), label: `${STAT[t]} +${v}`, stat: STAT[t], v };
        if (t >= 100) return { ...n, kind: 'resist', tile: 'ability', label: `${ELEMENT[t - 100]} resist +${v}%`, el: ELEMENT[t - 100], v };
        if (t !== 20 && t !== 21) return { ...n, kind: 'root', tile: null, label: null };
        const s = skill(String(v)) || {};
        if (s.icon) icons.add(s.icon);
        return { ...n, kind: t === 20 ? 'magic' : s.passive ? 'passive' : 'ability', tile: t === 20 ? 'magic' : 'ability', label: s.name || `Ability ${v}`,
          skill: { id: v, effects: s.effects || [], mp: s.mp || null, icon: s.icon ? `assets/img/${s.icon.replace(/ability_/, 'ability-').replace(/^global_/, 'global-').replace(/\.png$/, '.webp')}` : null } };
      });
    },
    done() { if (icons.size) writeFileSync(path.join(ROOT, 'tools', 'cache', 'esper-icons.json'), JSON.stringify([...icons].sort())); },
  };
}
