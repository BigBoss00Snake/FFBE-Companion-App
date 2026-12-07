// games/ffbe/save.js: reads an Exvius Offline save export for the engine's save import (app/save.js).
// Exvius Offline (github.com/Elvlin/exvius-offline) exports a save as a zip: manifest.json ("exvius-save-1"),
// campaign.json (the whole account) and a client/ folder (login, device and settings files).
// Only manifest.json and campaign.json are read. The client/ files are never opened, and nothing is sent anywhere:
// the result is a small summary kept in this browser.

// the files the engine should hand over (matched by name, top level of the zip or folder)
export const wants = ['campaign.json', 'manifest.json'];

// files: Map(name -> text). map: data/save-map.json. Returns the engine's account shape.
export function parse(files, map) {
  const text = files.get('campaign.json');
  if (!text) throw new Error('There is no campaign.json in it. Choose the .zip that Exvius Offline exported, the folder you unzipped it into, or its campaign.json.');
  let s, m = null;
  try { s = JSON.parse(text); } catch { throw new Error('campaign.json is not readable JSON.'); }
  try { m = files.get('manifest.json') ? JSON.parse(files.get('manifest.json')) : null; } catch { m = null; }
  if (m && m.game && m.game !== 'exvius.offline') throw new Error(`This is a save from "${m.game}", not Exvius Offline.`);
  if (!s || !Array.isArray(s.roster) || !s.progress) throw new Error('campaign.json does not look like an Exvius Offline save (no unit roster or story progress).');

  const U = map?.units || {};
  const num = v => (Number.isFinite(+v) ? +v : 0);
  const isNV = f => f === 'NV' || f === 'NV+';

  /* ---------- units: one copy per roster entry, at the form it is at ---------- */
  const units = [], unknown = new Map(), byInstance = new Map();
  for (const r of s.roster) {
    if (!r || r.guest) continue;
    const hit = U[String(r.master_id)];
    if (!hit) { unknown.set(String(r.master_id), (unknown.get(String(r.master_id)) || 0) + 1); continue; }
    const c = { uid: hit[0], f: hit[1] };
    const ex = Math.max(0, Math.min(3, num(r.nv_ex_level)));
    if (isNV(c.f) && ex) c.ex = ex;
    units.push(c);
    byInstance.set(String(r.instance_id), c);
  }

  /* ---------- vision cards (one entry per copy) and espers ---------- */
  const vcs = {};
  for (const v of s.vision_cards || []) if (v?.vc_id) vcs[String(v.vc_id)] = (vcs[String(v.vc_id)] || 0) + 1;
  const espers = (s.beasts || []).filter(b => b?.esper_id).map(b => ({ id: String(b.esper_id), rank: num(b.rarity), level: num(b.level) }));

  /* ---------- parties: the ten main decks, in slot order ---------- */
  const active = s.party?.active_deck;
  const parties = (s.party?.decks || []).map(d => {
    const members = (d.members || []).slice().sort((a, b) => num(a.disp_order) - num(b.disp_order))
      .map(x => byInstance.get(String(x.instance_id)) || (x.instance_id && x.instance_id !== '0' ? { missing: true } : null));
    return { name: String(d.name || `Party ${num(d.id) + 1}`).slice(0, 40), active: d.id === active, members };
  }).filter(p => p.members.some(Boolean));

  /* ---------- story and event progress ---------- */
  const pr = s.progress;
  const cleared = new Set((pr.cleared_missions || []).map(String));
  const ch = {};
  for (const [mid, list] of Object.entries(pr.cleared_challenges || {})) {
    cleared.add(String(mid)); // a challenge is only won by clearing the mission
    // a challenge id is the mission id plus its number: 11101010 = mission 1110101, challenge 0
    const idx = (Array.isArray(list) ? list : []).map(c => String(c)).filter(c => c.startsWith(String(mid))).map(c => +c.slice(String(mid).length)).filter(Number.isFinite);
    if (idx.length) ch[mid] = [...new Set(idx)].sort();
  }

  /* ---------- lifetime records: only the TOTAL_ and MAX_ counters, as numbers ---------- */
  const counters = {};
  for (const [k, v] of Object.entries(s.quest_progress?.counters || {})) if (/^(TOTAL|MAX)_[A-Z0-9_]+$/.test(k) && Number.isFinite(+v)) counters[k] = +v;

  return {
    source: 'Exvius Offline',
    format: m?.format || null,
    build: s.meta?.client_build || null,
    exportedAt: m?.exported_at || null,
    profile: {
      name: String(s.identity?.handle_name || m?.profile_name || '').slice(0, 40) || null,
      rank: num(s.rank?.level) || null,
      gil: num(s.currencies?.gil),
      lapis: num(s.currencies?.lapis_free) + num(s.currencies?.lapis_paid),
    },
    units, unknownUnits: [...unknown].map(([id, n]) => ({ id, n })),
    vcs, espers, parties,
    cleared: { m: [...cleared].sort(), c: ch },
    counters,
    trophies: (s.exvius_trophy?.claimed || []).length || 0,
  };
}
