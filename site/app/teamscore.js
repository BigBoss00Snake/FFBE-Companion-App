// teamscore.js: how well a party meets what an event or a goal asks for, auto-pick, and the friend that suits a party.
// Plain functions on party members (team.js makes them): no page, no data loading, so they can be tested on their own.

// ctx: { weak: Set, resist: Set, races: [], bonus: Map(id -> pct) }
export function ctxOf(needs, ev) {
  const weak = new Set(needs.filter(n => n.k === 'el').map(n => n.el));
  const half = new Set(needs.filter(n => n.k === 'el' && n.half).map(n => n.el)); // one boss is weak to it, another resists it
  const resist = new Set(needs.filter(n => n.k === 'avoid').map(n => n.el));
  const races = needs.filter(n => n.k === 'race').flatMap(n => n.races);
  const bonus = new Map();
  for (const b of ev?.bonus || []) for (const id of b.ids) bonus.set(id, Math.max(bonus.get(id) || 0, b.pct));
  return { weak, half, resist, races, bonus, reflect: needs.some(n => n.k === 'reflect') };
}
export function dmgOf(m, c) {
  const f = els => (!els.length ? 1 : els.some(e => c.weak.has(e) && !c.half?.has(e)) ? 1.2 : c.half?.size && els.every(e => c.half.has(e) || c.resist.has(e)) ? (els.some(e => c.half.has(e)) ? 0.75 : 0.6) : c.resist.size && els.every(e => c.resist.has(e)) ? 0.6 : 1);
  const k = m.p.own.some(r => c.races.includes(r)) ? 1.1 : 1;
  // a boss that reflects: spells count half while the barrier comes and goes, magic abilities in full
  const pM = c.reflect ? Math.max(Math.min(m.p.powM, m.p.powMx ?? m.p.powM), m.p.powM * 0.5) : m.p.powM;
  return Math.max(m.p.powP * f(m.p.elsP), pM * f(m.p.elsM)) * k;
}
// a member's level at a job. n.party: the hits are party-wide, so only a cover for every ally at once counts
export const lvOf = (m, n) => (n.party ? Math.min(m.p.lv[n.fam] || 0, m.p.party?.[n.fam] || 0) : m.p.lv[n.fam] || 0);
// one need against the party: s in 0..1, and who answers it
export function meet(n, ms, c) {
  if (n.k === 'fam') {
    const prov = ms.filter(m => lvOf(m, n) > 0).sort((a, b) => lvOf(b, n) - lvOf(a, n));
    const top = prov.length ? lvOf(prov[0], n) : 0, min = n.min || 2;
    let s = top >= min ? 0.85 + 0.15 * (min >= 3 ? 1 : (top - min) / (3 - min)) : 0.85 * (top / min);
    if (n.ails && top) {
      const have = new Set(ms.flatMap(m => m.p.ails));
      if (!n.ails.every(a => have.has(a))) s *= 0.6;
    }
    return { s, by: prov, level: top, extra: top >= min && prov.length > 1 && lvOf(prov[1], n) >= min - 1 ? 0.05 : 0 };
  }
  if (n.k === 'el') {
    const deal = ms.filter(m => (m.p.powP && m.p.elsP.includes(n.el)) || (m.p.powM && m.p.elsM.includes(n.el)));
    let s = deal.length ? Math.min(1, Math.max(...deal.map(m => m.pow)) / 70) : 0;
    const imb = ms.filter(m => m.p.imb.includes(n.el));
    if (imb.length && ms.some(m => m.p.powP >= 40)) s = Math.max(s, 0.75);
    const imp = ms.filter(m => m.p.imp[n.el]);
    if (imp.length) s = Math.min(1, s + 0.15);
    return { s, by: [...new Set([...deal, ...imb, ...imp])] };
  }
  if (n.k === 'race') {
    const party = ms.filter(m => n.races.some(r => m.p.kil[r]));
    const own = ms.filter(m => m.pow >= 40 && m.p.own.some(r => n.races.includes(r)));
    let s = party.length ? (Math.max(...party.flatMap(m => n.races.map(r => m.p.kil[r] || 0))) >= 50 ? 1 : 0.7) : 0;
    if (own.length) s = Math.max(s, 0.8);
    return { s, by: [...new Set([...party, ...own])] };
  }
  if (n.k === 'reflect') {
    const d = ms.map(m => [m, Math.max(m.p.powP, m.p.powMx ?? m.p.powM)]).filter(([, v]) => v >= 40).sort((a, b) => b[1] - a[1]);
    return { s: d.length ? Math.min(1, d[0][1] / 70) : 0, by: d.slice(0, 3).map(([m]) => m) };
  }
  if (n.k === 'bonus') {
    const by = ms.filter(m => c.bonus.has(m.id));
    return { s: Math.min(1, by.reduce((a, m) => a + Math.min(200, c.bonus.get(m.id)), 0) / 400), by };
  }
  if (n.k === 'dmg') {
    const d = ms.map(m => [m, dmgOf(m, c)]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    // the top three hitters (the friend is usually one): 100 power each would be full marks
    const v = ((d[0]?.[1] || 0) + 0.75 * (d[1]?.[1] || 0) + 0.5 * (d[2]?.[1] || 0)) / (2.25 * 100);
    return { s: Math.min(1, v), by: d.slice(0, 3).map(([m]) => m) };
  }
  if (n.k === 'chain') { // two hitters of one damage type that share a chain family: a second copy of the same unit always does
    const h = ms.map(m => ({ m, ...sideOf(m, c) })).filter(x => x.v >= HITS).sort((a, b) => b.v - a.v).slice(0, 4);
    let best = null;
    for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) {
      if (h[i].s !== h[j].s) continue;
      const a = c.chains?.(h[i].m), b = c.chains?.(h[j].m);
      if (a?.size && b?.size && [...a].some(f => b.has(f)) && (!best || h[i].v + h[j].v > best.v)) best = { v: h[i].v + h[j].v, by: [h[i].m, h[j].m] };
    }
    return best ? { s: Math.min(1, best.v / 160), by: best.by } : { s: 0, by: [] };
  }
  if (n.k === 'avoid') {
    const by = ms.filter(m => m.pow >= 40 && m.p.els.length && m.p.els.every(e => e === n.el || c.resist.has(e)));
    return { s: by.length ? -Math.min(1, by.length * 0.5) : 0, by };
  }
  return { s: 0, by: [] };
}
// tie = the small bonus for a second provider: it steers auto-pick but is not shown in the fit %
export function score(ms, needs, c, tie = true) {
  let got = 0;
  const seen = new Set();
  for (const n of needs) {
    const r = meet(n, ms, c);
    got += n.w * (r.s + (tie ? r.extra || 0 : 0));
  }
  // two of the same unit are allowed, except where the quest's rule says not (party-rules.json nodup: 13 fragment quests;
  // until 2026-12-17 the builder took that rule for every quest). A second copy has to earn its place: at equal worth, another unit
  for (const m of ms) { if (!m.friend && seen.has(m.key)) got -= c.rule?.nodup ? 50 : tie ? 0.04 : 0; if (!m.friend) seen.add(m.key); }
  if (c.rule?.nv && ms.length && !ms.some(m => !m.friend && /^NV/.test(m.tier))) got -= 5;
  return got;
}
export const maxOf = needs => needs.filter(n => n.k !== 'avoid').reduce((a, n) => a + n.w, 0);
export const fitPct = (ms, needs, c) => Math.max(0, Math.min(100, Math.round((score(ms, needs, c, false) / Math.max(1, maxOf(needs))) * 100)));

/* ---------- the friend: the unit that suits this party and this fight (owner, 2026-12-12) ----------
   1. the party's fit with it: the jobs, weak elements, races and bonus units the event or goal asks for and the party lacks;
   2. among those within 2% of the best fit, how hard it hits here *together with the party*: its power against this boss,
      more when it chains with one of the party's hitters (the same chain family and damage type; the same unit twice is
      allowed for a friend), when the party breaks the resistance to its element or it breaks theirs, and when the
      leader's skill raises its stats.
   ways: { chains(m): Set of chain families, boosted(m): true / false / null (can't tell) } */
const NEAR = 0.02, HITS = 45; // within 2% of the fit; power from which a unit counts as a hitter
const sideOf = (m, c) => { // the damage type it hits hardest with here, and that side's elements
  const p = dmgOf({ ...m, p: { ...m.p, powM: 0 } }, c), g = dmgOf({ ...m, p: { ...m.p, powP: 0 } }, c);
  return p >= g ? { s: 'P', v: p, els: m.p.elsP } : { s: 'M', v: g, els: m.p.elsM };
};
export function together(cand, party, c, ways = {}) {
  const me = sideOf(cand, c), els = me.els.filter(e => !c.resist.has(e)), out = { hit: me.v, chain: null, gives: null, gets: null, led: null };
  const mates = party.filter(Boolean).map(m => ({ m, ...sideOf(m, c) }));
  const mine = ways.chains?.(cand);
  if (me.v >= HITS && mine?.size) for (const x of mates) {
    if (x.v < HITS || x.s !== me.s || (out.chain && out.chain.v >= x.v)) continue;
    const fams = [...mine].filter(f => ways.chains(x.m)?.has(f));
    if (fams.length) out.chain = { m: x.m, v: x.v, fams };
  }
  for (const { m } of mates) for (const e of els) { const pct = m.p.imp[e] || 0; if (pct && pct > (out.gets?.pct || 0)) out.gets = { m, e, pct }; }
  for (const x of mates) if (x.v >= HITS) for (const e of x.els) { const pct = c.resist.has(e) ? 0 : cand.p.imp[e] || 0; if (pct && pct > (out.gives?.pct || 0)) out.gives = { m: x.m, e, pct }; }
  out.led = ways.boosted ? ways.boosted(cand) : null;
  const pct = x => (x ? Math.min(1, x.pct / 120) : 0);
  out.v = me.v * (1 + (out.chain ? 0.35 * Math.min(1, out.chain.v / 80) : 0) + 0.25 * pct(out.gets) + (out.led ? 0.2 : 0)) + 12 * pct(out.gives);
  return out;
}
// every candidate, best first: [{ m, fit, near, ...together }]
export function rankFriends(team, all, needs, c, ways = {}) {
  const party = team.filter(Boolean), mx = Math.max(1, maxOf(needs));
  const list = all.map(m => ({ m, fit: score([...party, { ...m, friend: true }], needs, c, false), t: together(m, party, c, ways) }));
  const top = list.reduce((a, x) => Math.max(a, x.fit), -Infinity);
  for (const x of list) x.near = x.fit >= top - NEAR * mx - 1e-9;
  return list.sort((a, b) => b.near - a.near || (a.near ? b.t.v - a.t.v || b.fit - a.fit : b.fit - a.fit || b.t.v - a.t.v));
}
export function bestFriend(team, all, needs, c, ways) {
  if (!team.some(Boolean)) return null;
  const x = rankFriends(team, all, needs, c, ways)[0];
  return x ? { ...x.m, friend: true, auto: true } : null;
}

/* ---------- auto-pick: greedy fill, then single swaps until none helps ---------- */
export function autoPick(slots, friend, pool, all, needs, c, fillFriend, ways = {}) {
  const team = slots.map(s => (s && s.pin ? s : null));
  let fr = friend && friend.pin ? friend : null;
  const party = () => [...team.filter(Boolean), ...(fr ? [fr] : [])];
  // a copy of yours can only be in one slot; a unit can be in two when the quest allows it (and you have two, or it is a plan)
  const nodup = c.rule?.nodup, taken = (i) => { const l = team.filter((m, j) => m && j !== i); return { ck: new Set(l.map(m => m.ck).filter(Boolean)), key: new Set(l.map(m => m.key)) }; };
  const free = team.map((m, i) => (m ? null : i)).filter(i => i !== null);
  const best = (i) => {
    const used = taken(i);
    let top = null, topV = -Infinity;
    for (const cand of pool) {
      if (cand.ck ? used.ck.has(cand.ck) : false) continue;
      if (nodup && used.key.has(cand.key)) continue;
      team[i] = cand;
      // equal for the fight: the harder hitter, then the one with more jobs (not simply the first in the list)
      const v = score(party(), needs, c) + dmgOf(cand, c) * 1e-4 + Object.values(cand.p.lv).filter(l => l >= 2).length * 5e-4;
      if (v > topV + 1e-9) { topV = v; top = cand; }
    }
    team[i] = top;
    return top;
  };
  for (const i of free) best(i);
  const improve = (passes) => {
    for (let p = 0; p < passes; p++) {
      let changed = false;
      for (const i of free) {
        const was = team[i], before = score(party(), needs, c);
        best(i);
        if (team[i] !== was && score(party(), needs, c) > before + 1e-9) changed = true; else team[i] = was;
      }
      if (!changed) break;
    }
  };
  improve(4);
  if (fillFriend && !fr) {
    // the friend for this party, then the party with that friend, until neither changes: one chosen before the last
    // swaps could be the wrong one for the party that came out
    for (let k = 0; k < 4; k++) {
      const next = bestFriend(team, all, needs, c, ways);
      if (!next || next.id === fr?.id) break;
      fr = next;
      const was = team.map(m => m?.id).join();
      improve(2);
      if (team.map(m => m?.id).join() === was) break;
    }
  }
  return { team, friend: fr };
}
