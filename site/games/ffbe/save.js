// games/ffbe/save.js: reads an Exvius Offline save export for the engine's save import (app/save.js).
// Exvius Offline (github.com/Elvlin/exvius-offline) exports a save as a zip: manifest.json ("exvius-save-1"),
// campaign.json (the whole account) and a client/ folder (login, device and settings files).
// Only manifest.json and campaign.json are read. The client/ files are never opened, and nothing is sent anywhere.
//
// Verification: the export's manifest records the exact length and SHA-256 of campaign.json. A file is accepted
// only when both match, so a damaged, edited or substituted campaign.json is refused, as is a campaign.json on
// its own (there is nothing to check it against). Then every field taken is checked for type, shape and range;
// anything unexpected is dropped, never interpreted.

// the files the engine should hand over (matched by name, top level of the zip or folder)
export const wants = ['campaign.json', 'manifest.json'];

const ID = /^\d{1,12}$/;
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const num = (v, max = 1e15) => (Number.isFinite(+v) ? Math.max(0, Math.min(max, Math.floor(+v))) : 0);
const idOf = v => { const s = typeof v === 'number' ? String(v) : v; return typeof s === 'string' && ID.test(s) ? s : null; };
// copy (instance) ids are longer: 13 digits in real saves, e.g. 1796188352325
const instOf = v => { const s = typeof v === 'number' ? String(v) : v; return typeof s === 'string' && /^\d{1,20}$/.test(s) ? s : null; };
const json = (bytes, what) => {
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { throw new Error(`${what} is not text: this is not a save file.`); }
  if (!/^\s*\{/.test(text)) throw new Error(`${what} is not a save file.`);
  try { return JSON.parse(text); } catch { throw new Error(`${what} is not readable JSON: the file is damaged.`); }
};

// files: Map(name -> Uint8Array). map: data/save-map.json. tools: { sha256 }. Returns the engine's account shape.
export async function parse(files, map, tools) {
  const camp = files.get('campaign.json'), man = files.get('manifest.json');
  if (!camp) throw new Error('There is no campaign.json in it. Choose the .zip that Exvius Offline exported, or the folder you unzipped it into.');
  if (!man) throw new Error('This campaign.json has no manifest.json with it, so it can\'t be verified. Choose the .zip that Exvius Offline exported, or the whole folder you unzipped it into.');

  /* ---------- verify the export ---------- */
  const m = json(man, 'manifest.json');
  if (m.game !== 'exvius.offline' || m.format !== 'exvius-save-1') throw new Error('This is not an Exvius Offline save export (its manifest names a different game or format).');
  const entry = isObj(m.entries) ? m.entries['campaign.json'] : null;
  if (!isObj(entry) || !Number.isInteger(entry.length) || typeof entry.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(entry.sha256)) throw new Error('The save\'s manifest has no checksum for campaign.json, so it can\'t be verified.');
  if (camp.length !== entry.length) throw new Error('campaign.json is not the file this export was made with (its size differs). It may be damaged or edited.');
  if ((await tools.sha256(camp)).toLowerCase() !== entry.sha256.toLowerCase()) throw new Error('campaign.json does not match its export checksum: it was changed after it was exported, or it is damaged.');

  const s = json(camp, 'campaign.json');
  if (!Array.isArray(s.roster) || !isObj(s.progress)) throw new Error('campaign.json does not look like an Exvius Offline save (no unit roster or story progress).');
  if (s.roster.length > 20000 || (Array.isArray(s.vision_cards) && s.vision_cards.length > 20000)) throw new Error('This save holds far more than any real account could.');

  const U = map?.units || {};
  const isNV = f => f === 'NV' || f === 'NV+';
  const known = id => (Object.prototype.hasOwnProperty.call(U, id) ? U[id] : null);

  /* ---------- units: one copy per roster entry, at the form it is at ---------- */
  const units = [], unknown = new Map(), byInstance = new Map(), unknownInst = new Map();
  for (const r of s.roster) {
    if (!isObj(r) || r.guest) continue;
    const mid = idOf(r.master_id);
    if (!mid) continue;
    const hit = known(mid);
    if (!hit) { unknown.set(mid, (unknown.get(mid) || 0) + 1); const i = instOf(r.instance_id); if (i) unknownInst.set(i, mid); continue; }
    // fid: the exact form id in the save (which star form, NV or NV+), so the party view can show that version
    const c = { uid: hit[0], f: hit[1], fid: mid };
    const ex = num(r.nv_ex_level, 3);
    if (isNV(c.f) && ex) c.ex = ex;
    units.push(c);
    const inst = instOf(r.instance_id);
    if (inst) byInstance.set(inst, c);
  }

  /* ---------- vision cards (one entry per copy) and espers ---------- */
  const vcs = new Map();
  for (const v of arr(s.vision_cards, 20000)) { const id = isObj(v) ? idOf(v.vc_id) : null; if (id) vcs.set(id, (vcs.get(id) || 0) + 1); }
  const espers = arr(s.beasts, 100).filter(isObj).map(b => ({ id: idOf(b.esper_id), rank: num(b.rarity, 9), level: num(b.level, 999) })).filter(b => b.id);

  /* ---------- parties: the main decks, in slot order ---------- */
  const party = isObj(s.party) ? s.party : {};
  const parties = arr(party.decks, 20).filter(isObj).map(d => {
    const members = arr(d.members, 6).filter(isObj).sort((a, b) => num(a.disp_order, 99) - num(b.disp_order, 99))
      .map(x => { const inst = instOf(x.instance_id); return inst && byInstance.get(inst) || (inst && inst !== '0' ? { missing: true, fid: unknownInst.get(inst) || null } : null); });
    return { name: typeof d.name === 'string' ? d.name : `Party ${num(d.id, 99) + 1}`, active: d.id === party.active_deck, members };
  }).filter(p => p.members.some(Boolean));

  /* ---------- story and event progress ---------- */
  const cleared = new Set(arr(s.progress.cleared_missions, 200000).map(idOf).filter(Boolean));
  const ch = {};
  const chal = isObj(s.progress.cleared_challenges) ? s.progress.cleared_challenges : {};
  for (const [mid, list] of Object.entries(chal).slice(0, 200000)) {
    if (!ID.test(mid)) continue;
    cleared.add(mid); // a challenge is only won by clearing the mission
    // a challenge id is the mission id plus its number: 11101010 = mission 1110101, challenge 0
    const idx = arr(list, 16).map(idOf).filter(c => c && c.startsWith(mid) && c.length - mid.length <= 2).map(c => +c.slice(mid.length));
    if (idx.length) ch[mid] = [...new Set(idx)].sort((a, b) => a - b);
  }

  /* ---------- lifetime records: only the TOTAL_ and MAX_ counters, as numbers ---------- */
  const counters = {};
  const qc = isObj(s.quest_progress) && isObj(s.quest_progress.counters) ? s.quest_progress.counters : {};
  for (const [k, v] of Object.entries(qc).slice(0, 5000)) if (/^(TOTAL|MAX)_[A-Z0-9_]{1,60}$/.test(k) && Number.isFinite(+v)) counters[k] = num(v);

  const cur = isObj(s.currencies) ? s.currencies : {};
  return {
    source: 'Exvius Offline',
    verified: true,
    format: m.format,
    build: isObj(s.meta) && typeof s.meta.client_build === 'string' ? s.meta.client_build : null,
    exportedAt: typeof m.exported_at === 'string' ? m.exported_at : null,
    profile: {
      name: isObj(s.identity) && typeof s.identity.handle_name === 'string' ? s.identity.handle_name : typeof m.profile_name === 'string' ? m.profile_name : null,
      rank: isObj(s.rank) ? num(s.rank.level, 9999) || null : null,
      gil: num(cur.gil),
      lapis: num(cur.lapis_free) + num(cur.lapis_paid),
    },
    units, unknownUnits: [...unknown].slice(0, 500).map(([id, n]) => ({ id, n })),
    vcs: Object.fromEntries(vcs), espers, parties,
    cleared: { m: [...cleared].sort(), c: ch },
    counters,
    trophies: isObj(s.exvius_trophy) ? arr(s.exvius_trophy.claimed, 100000).length : 0,
  };
}
