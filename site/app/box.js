// box.js: "My Box", the units the reader owns, kept in this browser (units only: vision cards are not kept here).
// One record per copy, so a box can hold a 7★ and a 5★ of the same unit, or NV copies at different EX levels.
// Storage: localStorage "<game>:box" = { v: 1, units: { uid: [{ f: '7★' }, { f: 'NV', ex: 2 }] }, vcs: { id: n }, added: { key: time } }
// This is the reader's own box ("My box"). A game save's units are not put in it: they are read from the save and
// shown as their own section (copies.js), and can be copied in from there.
// Each copy has a stable id and its own details (shown and edited on #/box/<uid>, boxunit.js): lv (absent = the form's
// max level), pots and doors ([HP, MP, ATK, DEF, MAG, SPR]), lb, builds (named sets of gear, see copies.js) and b (the
// build in use); a copy made from a save copy keeps that copy's id in from.
import { G, load, rows, h, img, fmt, store, toast, search, ask, cmp, localDay } from './core.js';
import { eoUnits } from './units.js';
import { why, quick, filterSheet, section, combo } from './views.js';
import { isOffline, scoped } from './offline.js';
import { nm } from './i18n.js';

// one box per side: "box" (Official) and "offline.box" (Exvius Offline, where a save import fills it)
const KEY = () => scoped('box');
const empty = () => ({ v: 1, units: {}, vcs: {}, added: {} });
export function readBox() {
  const b = store.get(KEY(), null);
  return b && b.v === 1 ? { ...empty(), ...b } : empty();
}
// false when the browser could not keep it (its storage is full: store.set says so)
export function writeBox(b) { const ok = store.set(KEY(), b); dispatchEvent(new CustomEvent('box-change')); return ok; }

/* ---------- forms a unit can be held at ---------- */
// base..max stars; NV-capable units add NV and NV+ (NV copies also carry an EX level 0-3)
export function formsFor(base, max) {
  const n = s => parseInt(s, 10);
  const nv = base === 'NV' || max === 'NV' || max === 'NV+';
  if (base === 'NV') return ['NV', 'NV+'];
  if (!n(base)) return ['3★', '4★', '5★', '6★', '7★', 'NV', 'NV+'];
  const top = nv ? 7 : n(max) || n(base);
  const out = [];
  for (let r = n(base); r <= top; r++) out.push(`${r}★`);
  return nv ? [...out, 'NV', 'NV+'] : out;
}
export const isNV = f => f === 'NV' || f === 'NV+';
const RANK = { 'NV+': 9, NV: 8, '7★': 7, '6★': 6, '5★': 5, '4★': 4, '3★': 3 };
export const formLabel = c => (isNV(c.f) ? `${c.f}${c.ex ? ` EX${c.ex}` : ''}` : c.f);
export const bestForm = list => [...(list || [])].sort((a, b) => (RANK[b.f] || 0) - (RANK[a.f] || 0) || (b.ex || 0) - (a.ex || 0))[0] || null;
// "7★ ×2 · NV EX3" — copies grouped by label
export function summary(list) {
  const m = new Map();
  for (const c of [...(list || [])].sort((a, b) => (RANK[b.f] || 0) - (RANK[a.f] || 0) || (b.ex || 0) - (a.ex || 0))) m.set(formLabel(c), (m.get(formLabel(c)) || 0) + 1);
  return [...m].map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join(' · ');
}

/* ---------- a box file from someone's Export: untrusted, so only known ids, forms and sane numbers are kept ---------- */
const BOX_FORMS = new Set(['1★', '2★', '3★', '4★', '5★', '6★', '7★', 'NV', 'NV+']);
// a copy's own details from a file: whole numbers in range and digit-only ids, nothing else
const DIGITS = /^\d{1,12}$/, COPY = /^\d{1,20}$/, BOX_ID = /^[a-z0-9]{6,40}$/, UNIT = /^(?:eo-)?\d{1,12}$/; // (a save's copy numbers have 13 digits)
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const slotMap = o => { const r = {}; if (o && typeof o === 'object' && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) if (/^[1-6]$/.test(k) && typeof v === 'string' && DIGITS.test(v)) r[k] = v; return Object.keys(r).length ? r : null; };
const idList = a => { if (!Array.isArray(a)) return null; const m = a.slice(0, 6).map(v => (typeof v === 'string' && DIGITS.test(v) ? v : '')); while (m.length && !m.at(-1)) m.pop(); return m.length ? m : null; };
// weapon enhancements: up to three ids for a hand that holds something
const enhMap = (o, eq) => { const r = {}; if (o && typeof o === 'object' && !Array.isArray(o)) for (const k of ['1', '2']) if (eq?.[k] && Array.isArray(o[k])) { const l = [...new Set(o[k].filter(v => typeof v === 'string' && DIGITS.test(v)))].slice(0, 3); if (l.length) r[k] = l; } return Object.keys(r).length ? r : null; };
// one build from a file: a short plain name, gear and materia ids, an esper and a vision card
function cleanBuild(x, i) {
  if (!x || typeof x !== 'object') return null;
  const out = { n: typeof x.n === 'string' ? x.n.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40) || `Build ${i + 1}` : `Build ${i + 1}` };
  for (const k of ['eq', 'seq']) { const v = slotMap(x[k]); if (v) out[k] = v; }
  for (const k of ['mat', 'smat']) { const v = idList(x[k]); if (v) out[k] = v; }
  for (const [k, e] of [['en', 'eq'], ['sen', 'seq']]) { const v = enhMap(x[k], out[e]); if (v) out[k] = v; }
  if (x.es && typeof x.es === 'object' && typeof x.es.id === 'string' && DIGITS.test(x.es.id)) out.es = { id: x.es.id, ...(int(x.es.r, 1, 9) ? { r: x.es.r } : {}), ...(int(x.es.lv, 1, 999) ? { lv: x.es.lv } : {}), ...([true, 'plan', 'save'].includes(x.es.board) ? { board: x.es.board } : {}) };
  if (typeof x.vc === 'string' && DIGITS.test(x.vc)) { out.vc = x.vc; if (int(x.vclv, 1, 999)) out.vclv = x.vclv; }
  if (/^[PMTWHS]$/.test(x.job)) out.job = x.job; // the job auto-pick chose this gear for
  return out;
}
// a copy's own details from a file: whole numbers in range, digit-only ids and plain short names, nothing else
function cleanDetails(c) {
  const out = {};
  if (int(c.lv, 1, 999) != null) out.lv = c.lv;
  if (int(c.lb, 1, 99) != null) out.lb = c.lb;
  for (const k of ['pots', 'doors']) if (Array.isArray(c[k]) && c[k].length === 6 && c[k].every(v => int(v, 0, 99999) != null) && c[k].some(Boolean)) out[k] = [...c[k]];
  // builds; a file from before builds has eq and mat on the copy: they become its first build
  const list = Array.isArray(c.builds) ? c.builds.slice(0, 30).map(cleanBuild).filter(Boolean) : [cleanBuild({ n: 'Build 1', eq: c.eq, mat: c.mat }, 0)];
  if (list.length && (list.length > 1 || Object.keys(list[0]).length > 1 || list[0].n !== 'Build 1')) { out.builds = list; if (int(c.b, 0, list.length - 1)) out.b = c.b; }
  if (typeof c.fid === 'string' && DIGITS.test(c.fid)) out.fid = c.fid;
  // the save copy it was made from (dropped until 2026-12-22, so "Update My box" added every unit a second time), and its enhancements
  if (typeof c.from === 'string' && COPY.test(c.from)) out.from = c.from;
  if (Array.isArray(c.up)) { const up = c.up.filter(x => Array.isArray(x) && DIGITS.test(x[0]) && DIGITS.test(x[1])).slice(0, 40).map(x => [String(x[0]), String(x[1])]); if (up.length) out.up = up; }
  return out;
}
function cleanBoxFile(d, units, vcs) {
  if (!d || typeof d !== 'object' || d.v !== 1 || !d.units || typeof d.units !== 'object' || Array.isArray(d.units)) throw new Error('this is not a My Box export');
  const out = { units: {}, vcs: {}, added: {} }, ids = new Set();
  // a copy keeps its own id, so teams that use it still find it
  const idOf = c => (typeof c.id === 'string' && BOX_ID.test(c.id) && !ids.has(c.id) ? (ids.add(c.id), { id: c.id }) : {});
  for (const [id, list] of Object.entries(d.units).slice(0, 20000)) {
    if (!UNIT.test(id) || !units.has(id) || !Array.isArray(list)) continue;
    const copies = list.slice(0, 200).filter(c => c && BOX_FORMS.has(c.f)).map(c => ({ ...idOf(c), f: c.f, ...(Number.isInteger(c.ex) && c.ex >= 1 && c.ex <= 3 && (c.f === 'NV' || c.f === 'NV+') ? { ex: c.ex } : {}), ...cleanDetails(c) }));
    if (copies.length) { out.units[id] = copies; out.added[`u:${id}`] = Number.isFinite(d.added?.[`u:${id}`]) ? d.added[`u:${id}`] : Date.now(); }
  }
  for (const [id, n] of Object.entries(d.vcs && typeof d.vcs === 'object' ? d.vcs : {}).slice(0, 20000)) {
    if (/^\d{1,12}$/.test(id) && vcs.has(id) && Number.isInteger(n) && n > 0) { out.vcs[id] = Math.min(n, 9999); out.added[`v:${id}`] = Date.now(); }
  }
  if (!Object.keys(out.units).length) throw new Error('no units this companion knows are in it');
  return out;
}

/* ---------- the editor: a dialog listing each copy ---------- */
export function openUnitEditor(u, onDone) {
  const forms = formsFor(u.rarity, u.maxRarity);
  const b = readBox();
  let copies = (b.units[u.id] || []).map(c => ({ ...c }));
  const listEl = h('ul.copies');
  const save = () => {
    const nb = readBox();
    if (copies.length) { nb.units[u.id] = copies; nb.added[`u:${u.id}`] ??= Date.now(); }
    else { delete nb.units[u.id]; delete nb.added[`u:${u.id}`]; }
    writeBox(nb);
  };
  const draw = () => {
    listEl.replaceChildren(...(copies.length ? copies.map((c, i) => h('li.copy',
      h('span.copy-n', `#${i + 1}`),
      h('div.copy-forms', { role: 'group', 'aria-label': `Copy ${i + 1} rarity` }, forms.map(f => h('button.chip.sm', { type: 'button', 'aria-pressed': String(c.f === f), onclick() { c.f = f; delete c.fid; if (!isNV(f)) delete c.ex; if (c.lv >= (G.cfg.box?.levelCap?.[f] || 120)) delete c.lv; save(); draw(); } }, f))),
      isNV(c.f) ? h('div.copy-ex', { role: 'group', 'aria-label': `Copy ${i + 1} EX level` }, h('span.dim.small', 'EX'),
        [0, 1, 2, 3].map(x => h('button.chip.sm', { type: 'button', 'aria-pressed': String((c.ex || 0) === x), onclick() { c.ex = x || undefined; if (!x) delete c.ex; save(); draw(); } }, String(x)))) : null,
      h('button.copy-x', { type: 'button', 'aria-label': `Remove copy ${i + 1}`, onclick() { copies.splice(i, 1); save(); draw(); } }, '×'),
      h('a.btn.sm.copy-more', { href: `#/box/${u.id}${c.id ? `?c=b:${c.id}` : i ? `?copy=${i}` : ''}`, onclick() { dlg.close(); } }, `Builds and stats${c.lv && c.lv < 999 ? ` (Lv ${c.lv})` : ''}`)))
      : [h('li.dim', 'Not in your box yet. Add a copy below.')]));
  };
  const add = h('div.copy-add', h('span.fg-l', 'Add a copy'),
    h('div.fg-chips', forms.map(f => h('button.chip', { type: 'button', onclick() { copies.push({ f }); save(); draw(); } }, `+ ${f}`))));
  const dlg = h('dialog.boxdlg', { 'aria-label': `${u.name} in your box` },
    h('div.bd-head', u.icon ? img(u.icon, '', { w: 56, h: 38, cls: 'uic' }) : null, h('div', h('p.bd-t', nm(u.name)), h('p.dim.small', `${u.rarity}${u.maxRarity && u.maxRarity !== u.rarity ? ` → ${u.maxRarity}` : ''} · each copy can sit at its own rarity`))),
    listEl, add,
    h('div.bd-foot', h('a.btn.sm', { href: `#/unit/${u.id}`, onclick() { dlg.close(); } }, 'Open unit page'), h('button.btn.sm', { type: 'button', onclick() { dlg.close(); } }, 'Done')));
  // only its buttons (and Escape / Back) close it: a stray tap outside must not (as with every pop-up in the app)
  dlg.addEventListener('close', () => { dlg.remove(); onDone?.(); });
  document.body.append(dlg);
  draw();
  dlg.showModal();
}

/* ---------- the box button on unit pages ---------- */
export function boxButton(kind, rec) {
  const btn = h('button.boxbtn', { type: 'button' });
  const draw = () => {
    const have = readBox().units[rec.id];
    const ic = G.cfg.nav.find(n => n.route === 'box')?.icon;
    btn.replaceChildren(ic ? img(ic, '', { w: 22, h: 22 }) : null, h('span', have?.length ? `In your box: ${summary(have)}` : 'Add to my box'));
    btn.setAttribute('aria-pressed', String(!!have?.length));
  };
  btn.addEventListener('click', () => openUnitEditor(rec, draw));
  draw();
  return h('div.boxctl', btn);
}

/* =========================================================
   My Box page
   ========================================================= */
export async function boxView(id, params) {
  // #/box/<unit id>: that unit's copies, each with its own level, stats and equipment
  if (id) return (await import('./boxunit.js')).boxUnitView(id, params);
  // the page's three tabs: the units (below), and the collection tracker's Missing and Sets (collection.js)
  const view = ['missing', 'sets'].includes(params?.get?.('view')) ? params.get('view') : 'units';
  const pageTabs = h('nav.box-views', { 'aria-label': 'My Box' }, [['units', 'Units'], ['missing', 'Missing'], ['sets', 'Sets']].map(([v, t]) =>
    h('a.box-view', { href: v === 'units' ? '#/box' : `#/box?view=${v}`, 'aria-current': view === v ? 'page' : null }, t)));
  const title = isOffline() ? 'My Box · Exvius Offline' : 'My Box';
  if (view !== 'units') return h('div.page.boxpage', h('h1.page-title', title), pageTabs, ...(await (await import('./collection.js')).collectionView(view)));
  // the save's copies (Offline side) are their own section; the box is the reader's own (copies.js)
  const C = await import('./copies.js');
  const acc = isOffline() ? (await import('./save.js')).readAccount() : null;
  const [ui, vi] = await Promise.all([load('data/units.json'), load('data/visioncards.json')]);
  const units = new Map([...rows(ui), ...await eoUnits()].map(u => [u.id, u])); // with the units only Exvius Offline has
  const vcs = new Map(rows(vi).map(v => [v.id, v]));
  const st = Object.assign({ kind: null, form: null, server: null, sort: 'added' }, store.get('box.filter', {}));
  // which section: the save's ('save') or the reader's own ('box'); the save first when there is one
  let src = acc?.owned?.length ? store.get('box.src', 'save') : 'box';
  if (!acc?.owned?.length) src = 'box';
  const grid = h('div.boxgrid'), count = h('p.status-line', { role: 'status' }), stats = h('div.answers', { role: 'list' });

  const entries = () => {
    if (src === 'save') {
      const by = new Map();
      for (const c of C.saveCopies()) (by.get(c.uid) || by.set(c.uid, []).get(c.uid)).push(c);
      return [
        ...[...by].filter(([id]) => units.has(id)).map(([id, list]) => ({ kind: 'unit', id, rec: units.get(id), list, added: 0, save: true })),
      ];
    }
    const b = readBox();
    return [
      ...Object.entries(b.units).filter(([id]) => units.has(id)).map(([id, list]) => ({ kind: 'unit', id, rec: units.get(id), list, added: b.added[`u:${id}`] || 0 })),
    ];
  };
  const draw = () => {
    const all = entries();
    const uAll = all.filter(e => e.kind === 'unit');
    const copies = uAll.reduce((n, e) => n + e.list.length, 0);
    const nv = uAll.filter(e => e.list.some(c => isNV(c.f))).length;
    stats.replaceChildren(
      quick('Units', h('b.big', fmt.num(uAll.length)), `${fmt.num(copies)} copies`),
      quick('Neo Vision', h('b.big', fmt.num(nv)), 'units with an NV copy'),
      quick('7★', h('b.big', fmt.num(uAll.filter(e => e.list.some(c => c.f === '7★')).length)), 'units'));
    let shown = nShown = all.filter(e => (!st.server || e.rec.server === st.server) && (!st.form || (e.kind === 'unit' && e.list.some(c => c.f === st.form))));
    shown.sort(st.sort === 'name' || (st.sort === 'added' && src === 'save') ? (a, b) => cmp(a.rec.name, b.rec.name)
      : st.sort === 'rarity' ? (a, b) => (RANK[bestForm(b.list)?.f] || 0) - (RANK[bestForm(a.list)?.f] || 0) || cmp(a.rec.name, b.rec.name)
        : (a, b) => b.added - a.added);
    count.textContent = all.length ? `${fmt.num(shown.length)} of ${fmt.num(all.length)} ${src === 'save' ? 'from your save' : 'in my box'}` : '';
    // drawn in batches of 120: an imported save can hold well over a thousand units
    const batch = n => {
      const more = shown.length > n ? h('button.more-btn', { type: 'button', onclick() { more.replaceWith(...batch(n + 120)); } }, `Show ${fmt.num(Math.min(120, shown.length - n))} more of ${fmt.num(shown.length - n)}`) : null;
      return [...shown.slice(n - 120 < 0 ? 0 : n - 120, n).map(unitCard), more].filter(Boolean);
    };
    grid.replaceChildren(...(shown.length ? batch(120)
      : [h('div.empty', all.length ? h('p', 'Nothing here matches these filters.') : [h('p', 'Your box is empty.'), h('p.dim', acc?.owned?.length ? 'Search above to add a unit, or copy your save\'s units in with the buttons under From your save.' : 'Search above for a unit or vision card you own, or use "Add to my box" on any unit page.')])]));
    drawSrc();
  };
  const unitCard = e => {
    const best = bestForm(e.list);
    const edited = e.save && e.list.some(c => c.edited);
    return h('a.boxtile', { href: `#/box/${e.id}${e.save ? `?c=${encodeURIComponent(best.key)}` : ''}`, 'data-f': best?.f || '', 'data-src': e.save ? 'save' : 'box' },
      e.rec.icon ? img(e.rec.icon, '', { w: 56, h: 38, cls: 'uic' }) : h('span.ph-ic', { 'data-tone': 'nv', style: { width: '40px', height: '40px' }, 'aria-hidden': 'true' }),
      h('span.bt-n', nm(e.rec.name)),
      h('span.bt-f', best ? h('b', formLabel(best)) : null, e.list.length > 1 ? h('span.dim', ` +${e.list.length - 1}`) : null),
      h('span.bt-all', summary(e.list), edited ? h('span.bt-ed', { title: 'Changed in this app' }, ' ✎') : null));
  };

  /* add: search units by name */
  const sugg = h('ul.suggest', { hidden: true, 'aria-label': 'Units' });
  // add a unit once: its Brave Shift form isn't a separate unit you own (ui.shiftOf)
  const entriesAll = [...[...units.values()].filter(u => !ui.shiftOf?.[u.id] && !ui.copies?.includes(u.id)).map(u => ({ type: 'Unit', id: u.id, name: u.name, icon: u.icon, words: [u.rarity, u.maxRarity, u.origin, ...(u.tags || [])] }))];
  const input = h('input.search-in.local', { type: 'search', placeholder: 'Add a unit you own', 'aria-label': 'Add to your box', autocomplete: 'off', enterkeyhint: 'search' });
  // the shared suggestion list (views.js combo): scrolls, arrow keys, stays open while touched (2026-12-17)
  const cb = combo(input, sugg, {
    fill: q => search(entriesAll, q).slice(0, 40).map(r => h('li', h('button.sg-b', { type: 'button', role: 'option', onclick() {
      input.value = ''; cb.close();
      openUnitEditor(units.get(r.entry.id), draw);
    } }, r.entry.icon ? img(r.entry.icon, '', { w: 28, h: 28 }) : null, h('span.sg-n', nm(r.entry.name)), h('span.kind', r.entry.type)))),
  });

  let nShown = []; // for the filter sheet's "Show N"
  const fp = filterSheet([
    { key: 'form', label: 'Held at', opts: () => ['NV+', 'NV', '7★', '6★', '5★', '4★', '3★'].map(f => [f, f]) },
    { key: 'server', label: 'Server', opts: () => [['GL', 'Global'], ['JP', 'Japan only']] },
  ], st, () => { store.set('box.filter', st); draw(); }, () => nShown.length, { noun: 'in your box' });
  const sort = h('select.sel', { 'aria-label': 'Sort', onchange(e) { st.sort = e.target.value; store.set('box.filter', st); draw(); } },
    h('option', { value: 'added' }, 'Recently added'), h('option', { value: 'rarity' }, 'Rarity'), h('option', { value: 'name' }, 'Name A–Z'));
  sort.value = st.sort;

  /* keep a copy: export / import as a JSON file */
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, async onchange() {
    const f = file.files[0]; if (!f) return;
    try {
      if (f.size > 8 * 1024 * 1024) throw new Error('that file is far too large to be a box export');
      const d = cleanBoxFile(JSON.parse(await f.text()), units, vcs);
      const cur = readBox();
      const merged = { ...cur, units: { ...cur.units, ...d.units }, vcs: { ...cur.vcs, ...d.vcs }, added: { ...cur.added, ...d.added } };
      if (!writeBox(merged)) return;
      toast(`Imported ${Object.keys(d.units).length} units`); draw();
    } catch (e) { toast(`Could not import: ${e.message}`); }
    file.value = '';
  } });
  // the box's actions, in one row at the top (reported 2026-12-08: with 1,300+ units, Export / Import / the game save
  // sat under the whole grid). The game save comes first on the Offline side, where a save fills the box.
  // each label in full, and a short one for phones in portrait (app.css swaps them)
  const lab = (full, short) => [h('span.bq-l', full), h('span.bq-s', { 'aria-hidden': 'true' }, short)];
  // The actions stay on screen while the box scrolls (sticky). Empty box is a button of its own, set apart and in red,
  // and asks first, naming what would go (the owner's request, 2026-12-08).
  const emptyBox = h('button.btn.sm.bq-danger', { type: 'button', 'aria-label': 'Empty box', async onclick() {
    const b = readBox(), nu = Object.keys(b.units).length, nc = Object.values(b.units).reduce((n, l) => n + l.length, 0);
    if (!nu) { toast('Your box is already empty.'); return; }
    if (await ask({ title: 'Empty your whole box?',
      text: `This removes all ${fmt.num(nu)} units (${fmt.num(nc)} copies) from My box on this device. It can't be undone: use Export box first if you want a copy.`,
      yes: 'Yes, empty my box', no: 'Cancel' })) { writeBox(empty()); draw(); toast('My Box is empty'); }
  } }, lab('Empty box', 'Empty it'));
  const tools = h('div.boxtools.boxquick', { role: 'group', 'aria-label': 'My Box actions' },
    isOffline() ? h('a.btn.sm.gold', { href: '#/account?tab=save', 'aria-label': 'Import a game save' }, lab('Import a game save', 'Game save')) : null,
    h('a.btn.sm', { href: '#/team', 'aria-label': 'Build a team' }, lab('Build a team', 'Team')),
    h('button.btn.sm', { type: 'button', 'aria-label': 'Export box', onclick() {
      const name = `${G.id}-${isOffline() ? 'offline-' : ''}box-${localDay(Date.now())}.json`;
      // the Android app saves to Downloads through its bridge (a WebView can't download blob links)
      if (window.AndroidBridge?.saveFile) { toast(window.AndroidBridge.saveFile(name, JSON.stringify(readBox(), null, 1))); return; }
      const blob = new Blob([JSON.stringify(readBox(), null, 1)], { type: 'application/json' });
      const a = h('a', { href: URL.createObjectURL(blob), download: name });
      document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } }, lab('Export box', 'Export')),
    h('button.btn.sm', { type: 'button', 'aria-label': 'Import box file', onclick() { file.click(); } }, lab('Import box file', 'Import')),
    emptyBox,
    file);

  const srcEl = h('div.box-src');
  const drawSrc = () => {
    if (!acc?.owned?.length) { srcEl.replaceChildren(); return; }
    const nSave = new Set(C.saveCopies().map(c => c.uid)).size, nBox = Object.keys(readBox().units).length, nEd = C.editedCount();
    // one line each: the name and how many units (owner, 2026-12-09: the tabs were far too big)
    const tab = (v, t, n, note) => h('button.box-tab', { type: 'button', role: 'tab', 'aria-selected': String(src === v), title: note, onclick() { src = v; store.set('box.src', v); draw(); } }, h('b', t), h('span', fmt.num(n)));
    const run = async (mode, title, text, yes) => {
      if (!await ask({ title, text, yes, no: 'Cancel' })) return;
      const r = C.copySaveToBox(mode);
      if (!r.ok) { draw(); return; }
      toast(`${fmt.num(r.added)} added${r.updated ? `, ${fmt.num(r.updated)} updated` : ''} in My box`);
      src = 'box'; store.set('box.src', 'box'); draw();
    };
    srcEl.replaceChildren(
      h('div.box-tabs', { role: 'tablist', 'aria-label': 'Which units' },
        tab('save', 'From your save', nSave, nEd ? `${fmt.num(nEd)} changed in this app` : 'read from your imported save'),
        tab('box', 'My box', nBox, 'your own, for planning')),
      src === 'save' ? h('div.box-saveacts',
        h('p.dim.small', 'These are your game\'s units. You can change any of them here (level, gear, builds) to try things out: the save file itself is only read, never changed, and never exported. Reset a unit, or all of them, to go back to the save.'),
        h('div.bq-row',
          h('button.btn.sm', { type: 'button', onclick() { run('missing', 'Add the units My box doesn\'t have?', 'Each unit from your save that has no copy in My box is copied in, with its level, pots and builds. Nothing already in My box changes.', 'Add them'); } }, 'Add new units to My box'),
          h('button.btn.sm', { type: 'button', onclick() { run('linked', 'Update My box from your save?', 'Copies in My box that were made from a save copy take that copy\'s current star, level, pots and builds. Save units not yet in My box are added. Your other box copies stay as they are.', 'Update'); } }, 'Update My box from save'),
          h('button.btn.sm', { type: 'button', onclick() { run('mirror', 'Make My box a copy of your save?', `My box is emptied and refilled with your save's ${fmt.num(C.saveCopies().length)} copies. Copies you made yourself are removed: use Export box first if you want to keep them.`, 'Replace My box'); } }, 'Mirror save into My box'),
          nEd ? h('button.btn.sm.bq-danger', { type: 'button', async onclick() {
            if (await ask({ title: 'Reset every save unit?', text: `The changes you made to ${fmt.num(nEd)} of your save's units are removed, and they show exactly what the save has again.`, yes: 'Reset all', no: 'Cancel' })) { C.resetAllSave(); toast('Every save unit is back to the save'); draw(); }
          } }, 'Reset all to save') : null))
        // (the space under the tabs printed "null" on My box: replaceChildren writes null as text) – My box gets its own note
        : h('div.box-saveacts', h('p.dim.small', 'Your own units, for planning teams and builds. Add a unit with the search below, or copy your save\'s units in from From your save. Export box keeps a copy of this section only.')));
  };

  draw();
  return h('div.page.boxpage',
    h('h1.page-title', title),
    pageTabs,
    why(acc?.owned?.length ? 'Two sections: From your save is your game\'s units, read from your imported save; My box is your own, for planning teams and builds. Every copy has its own star, level, pots and builds (equipment, materia, esper and vision card). Tap a unit to see its stats and change it.' : 'The units you own. Each copy is its own unit, with its own star, level, pots and builds (equipment, materia, esper and vision card), so a 7★ and a 5★ of the same unit sit side by side. Tap a unit to see its stats and change it.'),
    tools,
    srcEl,
    h('div.fbar.fs-bar', h('div.search.boxadd', input, sugg), fp.button, sort),
    stats, fp.bar, count, grid,
    section('keep', 'Keep a copy', 'steel', h('p.ab-t', 'Your box lives in this browser only: no account and nothing is uploaded. Export it to a file to move it to another device or keep a backup; importing merges a file into this box. ' + (isOffline() ? 'To fill it from the game itself, import your Exvius Offline save on the Account page (Save & updates). ' : '') + 'The Official and Exvius Offline sides each keep their own box: switch with the toggle at the top. The buttons for all of this are at the top of the page.')));
}
