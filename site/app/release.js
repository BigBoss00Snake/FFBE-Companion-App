// release.js: what was out on a given day, for the Team Builder's "Cap to event date" (owner, 2026-12-12).
// Data: data/release/units.json, gear.json, events.json (tools/release-dates.mjs): per server, because Japan and Global got
// things at different times. "~" marks an estimated date.
import { load } from './core.js';

const RANK = { NV: 8, 'NV+': 9 };
export const rankOf = x => { const s = String(x || ''); return s === 'all' ? 0 : s.startsWith('NV+') ? 9 : s.startsWith('NV') ? 8 : parseInt(s, 10) || 0; }; // a form ("7★", "NV+") or a tier ("7", "NV3")
const clean = d => d.replace('~', '');

// an event's first day: the one the wiki's schedule has where its page gives none (or an impossible one), else its own
export const eventDay = async (id, start) => (await load('data/release/events.json'))?.rows?.[id] ?? start ?? '';

// capAt('JP', '2018-08-01') -> { date, server, unit(id), form(id, label), item('e' | 'm', id), esper(id), vc(id) }
export async function capAt(server, date) {
  const [U, G] = await Promise.all([load('data/release/units.json'), load('data/release/gear.json')]);
  if (!U || !G || !date) return null;
  const k = server === 'JP' ? 1 : 0, seen = new Map();
  const by = d => !!d && clean(d) <= date;
  // the highest rank a unit had that day (6, 7, 8 = NV, 9 = NV+); 0: not out yet, or never on this server; Infinity: all it has
  const unit = id => {
    if (seen.has(id)) return seen.get(id);
    const [base, ...steps] = (U.rows[id]?.[k] || '').split(' ');
    let r = by(base) ? Infinity : 0;
    if (r) for (const s of steps) { const [n, d] = s.split(':'); if (!by(d)) r = Math.min(r, (RANK[n] || +n) - 1); }
    seen.set(id, r);
    return r;
  };
  return {
    date, server, unit,
    form: (id, label) => { const r = unit(id); return !!r && rankOf(label) <= r; },
    item: (t, id) => by(G[t]?.[id]?.[k]),
    vc: id => by(G.vc?.[id]?.[k]),
    // the highest star an esper had (0: not there yet)
    esper: id => Math.max(0, ...(G.es?.[id]?.[k] || '').split(' ').filter(Boolean).map(s => s.split(':')).filter(([, d]) => by(d)).map(([n]) => +n)),
  };
}
