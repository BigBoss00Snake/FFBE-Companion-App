// copies.js: every unit copy the reader has, from two places, kept apart.
//  - Save copies (Exvius Offline only): read from the imported save (the account's "owned" list). The save file itself
//    is never changed and never exported: what the reader changes on a save copy is kept beside it, in
//    "<side>:save.edits" { iid: { f, fid, ex, lv, lb, pots, doors, builds, b } } (null: taken away), and "Reset to save" deletes that.
//  - App copies: My Box (box.js), the reader's own, for planning and theorycrafting. Each has a stable id.
// Every copy has named builds: { n: name, eq: { slot 1-6: equipment id }, mat: [materia ids], en: { slot 1-2:
// [up to 3 weapon enhancement ids] }, seq / smat / sen (the Brave Shift set), es: { id, r: rank, lv, board: true (every node) | 'save' (as learned in the save) | 'plan' (the plan on the esper's page) }, vc: vision card id, vclv }. b is the build in use.
// Keys: "s:<iid>" for a save copy, "b:<id>" for an app copy.
import { store } from './core.js';
import { readBox, writeBox } from './box.js';
import { readAccount } from './save.js';
import { scoped } from './offline.js';

const EDITS = () => scoped('save.edits');
const readEdits = () => store.get(EDITS(), {}) || {};
const writeEdits = e => { store.set(EDITS(), e); dispatchEvent(new CustomEvent('box-change')); };
const clone = x => (x == null ? x : JSON.parse(JSON.stringify(x)));
const DETAIL = ['f', 'fid', 'ex', 'lv', 'lb', 'pots', 'doors', 'builds', 'b'];

/* ---------- builds ---------- */
export const emptyBuild = (n = 'Build 1') => ({ n });
// a copy's builds, from the older shape (eq and mat on the copy) when it has none
export function buildsOf(c) {
  if (Array.isArray(c.builds) && c.builds.length) return c.builds;
  return [{ n: 'Build 1', ...(c.eq ? { eq: { ...c.eq } } : {}), ...(c.mat ? { mat: [...c.mat] } : {}) }];
}

/* ---------- save copies ---------- */
// the esper each save copy has on its party slot, with the save's rank and level for it
function partyEspers(acc) {
  const out = new Map(), lvl = new Map((acc.espers || []).map(e => [e.id, e]));
  for (const p of acc.parties || []) for (const m of p.members || []) if (m?.iid && m.esper && !out.has(m.iid)) { const e = lvl.get(m.esper); out.set(m.iid, { id: m.esper, ...(e ? { r: e.rank, lv: e.level, ...(e.board ? { board: 'save' } : {}) } : {}) }); }
  return out;
}
// the save's own copy, as a copy (before any change the reader made)
function fromSave(o, es) {
  const build = { n: 'In game' };
  for (const k of ['eq', 'seq']) if (o[k] && Object.keys(o[k]).length) build[k] = { ...o[k] };
  for (const k of ['mat', 'smat']) if (o[k]?.length) build[k] = [...o[k]];
  if (es) build.es = { ...es };
  if (o.vc) { build.vc = o.vc; if (o.vclv) build.vclv = o.vclv; }
  const c = { src: 'save', key: `s:${o.iid}`, iid: o.iid, uid: o.uid, f: o.f, fid: o.fid, lv: o.lv, lb: o.lb, builds: [build], b: 0 };
  for (const k of ['ex', 'pots', 'doors', 'tr', 'up', 'fav']) if (o[k] != null) c[k] = clone(o[k]);
  return c;
}
let memo = null;
// every save copy, with the reader's changes on top (edited: true). [] on the Official side or with no save.
export function saveCopies() {
  if (!store.get(scoped('split.v2'), false)) migrateSaveCopies();
  const acc = readAccount();
  if (!acc?.owned?.length) return [];
  const edits = readEdits();
  // cached until the save or any edit changes (the whole edits text: two edits can be the same length)
  const sig = `${acc.importedAt}|${acc.refreshedAt || ''}|${JSON.stringify(edits)}`;
  if (memo?.sig === sig) return memo.list;
  const es = partyEspers(acc);
  const list = acc.owned.filter(o => o.iid).map(o => {
    const c = fromSave(o, es.get(o.iid));
    const e = edits[o.iid];
    if (!e) return c;
    const out = { ...c, ...clone(e), edited: true };
    // null: taken away by the reader (no level = the highest, no pots, EX 0), so the save's own value must not show through:
    // Max on a level 1 unit went back to 1 (owner, 2026-12-13). Changes kept before that have no fid: another star is another form
    if (!('fid' in e) && e.f && e.f !== c.f) out.fid = null;
    for (const k of DETAIL) if (out[k] === null) delete out[k];
    return out;
  });
  memo = { sig, list };
  return list;
}

/* ---------- app copies (My Box) ---------- */
let seq = 0;
const newId = () => `${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
// gives every box copy a stable id (older boxes had none); writes only when something changed
function ensureIds(b) {
  let changed = false;
  for (const list of Object.values(b.units)) for (const c of list) if (!c.id) { c.id = newId(); changed = true; }
  if (changed) writeBox(b);
  return b;
}
const asBox = (uid, c) => ({ ...c, src: 'box', key: `b:${c.id}`, uid, builds: buildsOf(c) });
export function boxCopies(uid) {
  const b = ensureIds(readBox());
  if (uid) return (b.units[uid] || []).map(c => asBox(uid, c));
  return Object.entries(b.units).flatMap(([id, list]) => list.map(c => asBox(id, c)));
}

/* ---------- one copy by key, and changing it ---------- */
export function getCopy(key) {
  if (key?.startsWith('s:')) return saveCopies().find(c => c.key === key) || null;
  if (key?.startsWith('b:')) return boxCopies().find(c => c.key === key) || null;
  return null;
}
// fn(copy) changes the copy in place; only its details are kept
export function updateCopy(key, fn) {
  if (key.startsWith('s:')) {
    const iid = key.slice(2), c = clone(getCopy(key));
    if (!c) return;
    fn(c);
    const e = readEdits();
    e[iid] = Object.fromEntries(DETAIL.map(k => [k, c[k] ?? null]));
    writeEdits(e);
    return;
  }
  const b = ensureIds(readBox()), id = key.slice(2);
  for (const list of Object.values(b.units)) {
    const i = list.findIndex(c => c.id === id);
    if (i < 0) continue;
    const c = list[i];
    c.builds = buildsOf(c); delete c.eq; delete c.mat;
    fn(c);
    for (const k of ['src', 'key', 'uid', 'edited']) delete c[k];
    writeBox(b);
    return;
  }
}
export function resetSaveCopy(iid) { const e = readEdits(); delete e[iid]; writeEdits(e); }
export function resetAllSave() { writeEdits({}); }
export const editedCount = () => Object.keys(readEdits()).length;

/* ---------- app box: add, remove, and copies from the save ---------- */
export function addBoxCopy(uid, c) {
  const b = ensureIds(readBox());
  const copy = { id: newId(), f: c.f, ...Object.fromEntries(['fid', 'ex', 'lv', 'lb', 'pots', 'doors', 'up', 'from'].filter(k => c[k] != null).map(k => [k, clone(c[k])])), builds: clone(c.builds || [emptyBuild()]), b: c.b || 0 };
  (b.units[uid] ??= []).push(copy);
  b.added[`u:${uid}`] ??= Date.now();
  writeBox(b);
  return `b:${copy.id}`;
}
export function removeBoxCopy(key) {
  const b = readBox(), id = key.slice(2);
  for (const [uid, list] of Object.entries(b.units)) {
    const i = list.findIndex(c => c.id === id);
    if (i < 0) continue;
    list.splice(i, 1);
    if (!list.length) { delete b.units[uid]; delete b.added[`u:${uid}`]; }
    writeBox(b);
    return true;
  }
  return false;
}
// what a save copy becomes in the box: its star, level, pots and every build, linked back to it (from)
const boxFromSave = s => ({ f: s.f, fid: s.fid, ex: s.ex, lv: s.lv, lb: s.lb, pots: s.pots, doors: s.doors, up: s.up, builds: s.builds, b: s.b, from: s.iid });
/**
 * mode 'mirror': the box becomes the save (every app copy is replaced);
 *      'missing': adds the save copies of units the box doesn't have at all;
 *      'linked': updates the app copies made from a save copy (from) with that copy's current state, and adds save
 *                copies not in the box yet.
 * Returns { added, updated, ok }; ok is false when the browser had no room to keep it.
 */
export function copySaveToBox(mode, only) {
  const save = saveCopies().filter(s => !only || only.includes(s.key));
  const b = ensureIds(mode === 'mirror' ? { ...readBox(), units: {}, added: { ...readBox().added } } : readBox());
  let added = 0, updated = 0;
  const linked = new Map(), had = new Set(Object.keys(b.units).filter(id => b.units[id].length)); // had: before anything is added, so every copy of a new unit comes in
  // the copy made first is the one that follows the save; a duplicate of it is a plan of the reader's
  for (const [uid, list] of Object.entries(b.units)) for (const c of list) if (c.from && !linked.has(c.from)) linked.set(c.from, { uid, c });
  for (const s of save) {
    if (mode === 'missing' && had.has(s.uid)) continue;
    const was = linked.get(s.iid);
    if (was && mode !== 'missing') { for (const [k, v] of Object.entries(boxFromSave(s))) if (v === undefined) delete was.c[k]; else was.c[k] = clone(v); delete was.c.eq; delete was.c.mat; updated++; continue; }
    if (was) continue;
    (b.units[s.uid] ??= []).push({ id: newId(), ...clone(boxFromSave(s)) });
    b.added[`u:${s.uid}`] ??= Date.now();
    added++;
  }
  for (const list of Object.values(b.units)) for (const c of list) for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];
  return { added, updated, ok: writeBox(b) };
}

/* ---------- what the reader owns ---------- */
// unit ids with a copy in the save or the box
export function ownedUnitIds() {
  const s = new Set(Object.keys(readBox().units));
  for (const c of saveCopies()) s.add(c.uid);
  return s;
}
// equipment / materia ids the save holds: in the inventory or worn by a copy in the game
export function ownedItems() {
  const acc = readAccount();
  if (!acc) return null;
  const e = new Set(Object.keys(acc.inv?.e || {})), m = new Set(Object.keys(acc.inv?.m || {}));
  for (const o of acc.owned || []) { for (const id of Object.values(o.eq || {})) e.add(id); for (const id of Object.values(o.seq || {})) e.add(id); for (const id of o.mat || []) m.add(id); for (const id of o.smat || []) m.add(id); }
  return { e, m, espers: new Map((acc.espers || []).map(x => [x.id, x])), vcs: new Set(Object.keys(acc.vcs || {})) };
}

// how many of each the save holds, for the gear picker: { e, m, v: Map id -> n, es: Map id -> { rank, level }, on: Map "e<id>" -> [copies wearing it] }.
// The inventory's count and what the units wear are two views of the same pieces, so the larger one counts, never their sum:
// the picker must not promise a piece twice
export function ownedCounts() {
  const acc = readAccount();
  if (!acc) return null;
  const out = { e: new Map(), m: new Map(), v: new Map(), es: new Map((acc.espers || []).map(x => [String(x.id), x])), on: new Map() }, worn = new Map();
  for (const o of acc.owned || []) {
    // the Brave Shift set can share its pieces with the normal one: the larger count of the two sets
    const n = new Map(), sets = [[['e', Object.values(o.eq || {})], ['m', o.mat || []]], [['e', Object.values(o.seq || {})], ['m', o.smat || []]]];
    for (const set of sets) { const c = new Map(); for (const [k, l] of set) for (const id of l) if (id) c.set(k + id, (c.get(k + id) || 0) + 1); for (const [k, v] of c) n.set(k, Math.max(n.get(k) || 0, v)); }
    for (const [k, v] of n) { worn.set(k, (worn.get(k) || 0) + v); (out.on.get(k) || out.on.set(k, []).get(k)).push(o); }
    if (o.vc) { worn.set('v' + o.vc, (worn.get('v' + o.vc) || 0) + 1); (out.on.get('v' + o.vc) || out.on.set('v' + o.vc, []).get('v' + o.vc)).push(o); }
  }
  for (const [k, src] of [['e', acc.inv?.e], ['m', acc.inv?.m], ['v', acc.vcs]]) for (const [id, n] of Object.entries(src || {})) out[k].set(id, +n || 1);
  for (const [k, n] of worn) { const m = out[k[0]], id = k.slice(1); m.set(id, Math.max(m.get(id) || 0, n)); }
  return out;
}

/* ---------- one-time move (v1.1.0): save copies leave My Box ----------
   Before 1.1.0 an import put the save's copies into My Box (s: 1), and changes made there were kept on refresh.
   Now the save has its own section: those copies leave the box, and any change the reader had made to one becomes a
   save edit, so nothing they did is lost. The save's vision cards (saveVcs) leave the box the same way. */
export function migrateSaveCopies() {
  const flag = scoped('split.v2');
  if (store.get(flag, false)) return;
  const b = readBox();
  const acc = readAccount();
  const orig = new Map((acc?.owned || []).map(o => [o.iid, o]));
  const edits = readEdits();
  let moved = 0;
  for (const [uid, list] of Object.entries(b.units)) {
    const keep = [];
    for (const c of list) {
      if (!c.s) { keep.push(c); continue; }
      moved++;
      const o = c.iid && orig.get(c.iid);
      if (!o) continue;
      const diff = {};
      for (const k of ['f', 'ex', 'lv', 'lb', 'pots', 'doors']) if (JSON.stringify(c[k] ?? null) !== JSON.stringify(o[k] ?? null)) diff[k] = clone(c[k]);
      const eqChanged = JSON.stringify(c.eq ?? null) !== JSON.stringify(o.eq ?? null) || JSON.stringify(c.mat ?? null) !== JSON.stringify(o.mat ?? null);
      if (eqChanged) diff.builds = [{ ...fromSave(o).builds[0], eq: clone(c.eq), mat: clone(c.mat) }];
      if (Object.keys(diff).length) edits[c.iid] = diff;
    }
    if (keep.length) b.units[uid] = keep; else { delete b.units[uid]; delete b.added[`u:${uid}`]; }
  }
  for (const [id, n] of Object.entries(b.saveVcs || {})) { const left = (b.vcs[id] || 0) - n; if (left > 0) b.vcs[id] = left; else { delete b.vcs[id]; delete b.added[`v:${id}`]; } }
  delete b.saveVcs;
  if (moved || Object.keys(edits).length) { writeBox(b); store.set(EDITS(), edits); }
  store.set(flag, true);
}
