// save.js: import a game save into this browser, and the Campaign page (#/campaign).
// The game's own reader lives in games/<id>/<save.adapter> (game.json "save"): it names the files it wants and
// turns them into the account shape below. This file reads the zip or folder, applies the result to My Box and
// the Team Builder, and draws the story and event progress from data/campaign.json (tools/<game>-save.mjs).
//
// Privacy: the save never leaves the browser. Only the files the adapter names are unpacked; the rest of the
// archive (login and device files) is skipped unread. What is kept (localStorage "<game>:account") is a summary:
// profile name and rank, unit and card ids, party slots, cleared mission ids and lifetime counters.
//
// account = { v: 1, source, exportedAt, importedAt, profile: { name, rank, gil, lapis }, units: [{ uid, f, ex }],
//   unknownUnits: [{ id, n }], vcs: { id: n }, espers: [{ id, rank, level }], parties: [{ name, active, members }],
//   cleared: { m: [mission ids], c: { mission id: [challenge numbers] } }, counters: { KEY: n }, trophies }
import { G, load, rows, h, img, fmt, store, toast, asset } from './core.js';
import { section, why, quick, jumpBar, pill } from './views.js';
import { fillFromSave, clearSaveCopies, formLabel } from './box.js';
import { unitIndex } from './units.js';
import { eventIndex, eventArt, artFor } from './events.js';
import { isOffline, setMode, scoped } from './offline.js';

const cfg = () => G.cfg.save || {};
const MAX_BYTES = 64 * 1024 * 1024;
// the save belongs to the Exvius Offline side only (the official servers are closed, so there is nothing to import there)
export const readAccount = () => { if (!isOffline()) return null; const a = store.get(scoped('account'), null); return a && a.v === 1 ? a : null; };

// One-time move (2026-12-07): saves imported before the two sides were split lived in the shared box and keys.
// They go to the Offline side; copies added by hand stay on the Official side.
export function migrateSplit() {
  try {
    const k = n => `${G.id}:${n}`;
    if (localStorage.getItem(k('split.v1'))) return;
    const acc = localStorage.getItem(k('account'));
    const box = JSON.parse(localStorage.getItem(k('box')) || 'null');
    if (acc && !localStorage.getItem(k('offline.account'))) localStorage.setItem(k('offline.account'), acc);
    if (box?.v === 1 && Object.values(box.units || {}).some(l => l.some(c => c.s))) {
      const off = { v: 1, units: {}, vcs: { ...(box.saveVcs || {}) }, added: {}, saveVcs: { ...(box.saveVcs || {}) } };
      for (const [id, list] of Object.entries(box.units)) {
        const mine = list.filter(c => c.s), keep = list.filter(c => !c.s);
        if (mine.length) { off.units[id] = mine; off.added[`u:${id}`] = box.added?.[`u:${id}`] || Date.now(); }
        if (keep.length) box.units[id] = keep; else { delete box.units[id]; delete box.added?.[`u:${id}`]; }
      }
      for (const [id, n] of Object.entries(box.saveVcs || {})) { const left = (box.vcs[id] || 0) - n; if (left > 0) box.vcs[id] = left; else delete box.vcs[id]; }
      delete box.saveVcs;
      if (!localStorage.getItem(k('offline.box'))) localStorage.setItem(k('offline.box'), JSON.stringify(off));
      localStorage.setItem(k('box'), JSON.stringify(box));
    }
    for (const n of ['account', 'team.fromSave']) localStorage.removeItem(k(n));
    localStorage.setItem(k('split.v1'), '1');
  } catch { /* private mode */ }
}

/* =========================================================
   Reading the files: a zip, a folder's files, or the JSON alone
   ========================================================= */
// Only entries whose name is in `wants` are unpacked (central directory sizes, so data descriptors are fine).
async function unzip(buf, wants) {
  const dv = new DataView(buf);
  let e = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('This file is not a zip archive.');
  const count = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const out = new Map();
  for (let k = 0; k < count; k++) {
    if (p + 46 > buf.byteLength || dv.getUint32(p, true) !== 0x02014b50) throw new Error('The zip archive is damaged.');
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nlen));
    p += 46 + nlen + xlen + clen;
    const base = name.replace(/^.*\//, '');
    // top level only (or one wrapping folder): client/… files are never matched
    if (!wants.includes(base) || name.split('/').length > 2 || /(^|\/)client\//.test(name)) continue;
    if (off + 30 > buf.byteLength || dv.getUint32(off, true) !== 0x04034b50) throw new Error('The zip archive is damaged.');
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    const data = new Uint8Array(buf, start, size);
    let bytes;
    if (method === 0) bytes = data;
    else if (method === 8) {
      if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unpack zip files. Unzip it and choose campaign.json instead.');
      bytes = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    } else throw new Error(`The zip uses a packing method this page can't read (${method}). Unzip it and choose campaign.json.`);
    if (!out.has(base)) out.set(base, new TextDecoder().decode(bytes));
  }
  return out;
}

async function readFiles(fileList, wants) {
  const files = [...fileList];
  if (!files.length) throw new Error('No file chosen.');
  const out = new Map();
  for (const f of files) {
    if (f.size > MAX_BYTES) throw new Error(`${f.name} is too large to be a save (${fmt.num(Math.round(f.size / 1048576))} MB).`);
    const rel = f.webkitRelativePath || f.name;
    if (/\.zip$/i.test(f.name) || f.type === 'application/zip' || f.type === 'application/x-zip-compressed') {
      for (const [k, v] of await unzip(await f.arrayBuffer(), wants)) if (!out.has(k)) out.set(k, v);
    } else if (wants.includes(f.name) && rel.split('/').length <= 2 && !/(^|\/)client\//.test(rel)) {
      out.set(f.name, await f.text());
    }
  }
  return out;
}

/* =========================================================
   Import: adapter -> account -> My Box + Team Builder
   ========================================================= */
let adapterP;
const adapter = () => (adapterP ??= import(new URL(asset(cfg().adapter), document.baseURI).href));

export async function importSave(fileList) {
  if (!cfg().adapter) throw new Error('This game has no save reader.');
  if (!isOffline()) throw new Error('Switch to Exvius Offline at the top first: saves belong to that side.');
  const [A, map] = await Promise.all([adapter(), load('data/save-map.json')]);
  if (!map) throw new Error('The save data map has not been built yet (tools/<game>-save.mjs build).');
  const files = await readFiles(fileList, A.wants);
  const acc = A.parse(files, map);
  const box = fillFromSave(acc.units, acc.vcs);
  const account = { v: 1, ...acc, importedAt: new Date().toISOString() };
  store.set(scoped('account'), account);
  // the Team Builder opens on the party that was active in the game
  const act = account.parties.findIndex(p => p.active);
  if (account.parties.length) store.set(scoped('team.fromSave'), act >= 0 ? act : 0);
  dispatchEvent(new CustomEvent('account-change'));
  return { account, box };
}

export function forgetSave(alsoBox) {
  if (alsoBox) clearSaveCopies();
  try { localStorage.removeItem(`${G.id}:${scoped('account')}`); localStorage.removeItem(`${G.id}:${scoped('team.fromSave')}`); } catch { /* private mode */ }
  dispatchEvent(new CustomEvent('account-change'));
}

// the picker: a drop zone with "Choose a file" (zip or json) and "Choose a folder" (an unzipped export)
export function importPanel(onDone) {
  const c = cfg();
  const status = h('p.cp-imp-st', { role: 'status' });
  // list is copied first: clearing the input (so the same file can be chosen again) empties its live FileList
  const run = async fileList => {
    const list = [...fileList];
    status.textContent = 'Reading the save…';
    zone.classList.add('busy');
    try {
      const { account, box } = await importSave(list);
      status.textContent = '';
      toast(`Imported ${account.profile.name || 'the save'}: ${fmt.num(box.copies)} units, ${fmt.num(box.vcs)} vision cards`);
      onDone?.(account);
    } catch (e) {
      console.error(e);
      status.textContent = e.message || String(e);
    } finally { zone.classList.remove('busy'); }
  };
  const file = h('input', { type: 'file', accept: (c.accept || ['.zip', '.json']).join(','), hidden: true, onchange() { if (file.files.length) run(file.files); file.value = ''; } });
  const folder = h('input', { type: 'file', webkitdirectory: '', hidden: true, onchange() { if (folder.files.length) run(folder.files); folder.value = ''; } });
  const zone = h('div.cp-drop', {
    ondragover(e) { e.preventDefault(); zone.classList.add('over'); },
    ondragleave() { zone.classList.remove('over'); },
    ondrop(e) { e.preventDefault(); zone.classList.remove('over'); if (e.dataTransfer?.files?.length) run(e.dataTransfer.files); },
  },
  h('p.cp-drop-t', `Drop your ${c.label || 'game'} save here`),
  h('p.dim.small', c.fileHint || 'A save export (.zip), the folder it unzips to, or its campaign.json.'),
  h('div.cp-drop-b',
    h('button.btn', { type: 'button', onclick() { file.click(); } }, 'Choose a file'),
    'webkitdirectory' in HTMLInputElement.prototype && !matchMedia('(pointer: coarse)').matches ? h('button.btn.sm.ghost', { type: 'button', onclick() { folder.click(); } }, 'Choose a folder') : null),
  status, file, folder);
  const steps = (c.steps || []).length ? h('ol.cp-steps', c.steps.map(s => h('li', s))) : null;
  return h('div.cp-imp', zone, steps,
    h('p.fine', 'The save is read on this device and never uploaded. Only ', h('b', (c.reads || ['campaign.json']).join(' and ')), ' are opened; ', c.skips || 'the other files in the export are skipped unread', '. What stays in this browser is a summary: your profile name and rank, which units and cards you own, your parties, cleared missions and lifetime records.'));
}

/* =========================================================
   Campaign page
   ========================================================= */
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
function bar(a, b, tone = 'gold') {
  return h('span.cp-bar', { 'data-tone': tone, role: 'img', 'aria-label': `${fmt.num(a)} of ${fmt.num(b)}` }, h('span.cp-bar-f', { style: { width: `${Math.min(100, pct(a, b))}%` } }));
}
function pips(done, total) {
  if (!total) return null;
  const set = new Set(done || []);
  return h('span.cp-pips', { title: `${set.size} of ${total} challenges`, 'aria-label': `${set.size} of ${total} challenges` },
    Array.from({ length: total }, (_, i) => h('i', { class: set.has(i) ? 'on' : null })));
}

export async function campaignView() {
  if (!isOffline()) return h('div.page', h('div.empty',
    h('h1.page-title', 'Campaign'),
    h('p', 'Your campaign comes from an Exvius Offline save, so it lives on the Exvius Offline side, with its own My Box and Team Builder. The Official side stays the archive of the original game.'),
    h('p', h('button.btn', { type: 'button', onclick() { setMode('offline'); } }, 'Switch to Exvius Offline'))));
  const [C, UI] = await Promise.all([load('data/campaign.json'), unitIndex(), eventArt()]);
  const page = h('div.page.cppage');
  const draw = async () => {
    const acc = readAccount();
    page.replaceChildren(...(await (acc && C ? filled(acc, C, UI, draw) : empty(C, draw))).flat().filter(Boolean));
  };
  await draw();
  return page;
}

function empty(C, redraw) {
  return [
    h('h1.page-title', 'Campaign'),
    why('Import a save from the game to see how far your story has come: every world, area and dungeon, the missions you have cleared and the challenges you have won, the events you played, and your lifetime records. The same import fills My Box with your units and vision cards and the Team Builder with your parties.'),
    C ? null : h('p.dim', 'The campaign data has not been built yet (tools/<game>-save.mjs build).'),
    section('c-import', 'Import a save', 'cyan', importPanel(() => redraw())),
  ];
}

async function filled(acc, C, UI, redraw) {
  const done = new Set(acc.cleared.m);
  const chal = acc.cleared.c || {};

  /* ---------- the story, counted ---------- */
  const worlds = C.worlds.map(w => {
    const order = []; // [mission, dungeon, sub, region]
    for (const r of w.regions) for (const s of r.subs) for (const d of s.d) for (const m of d[2]) order.push([m, d, s, r]);
    const total = order.length, cleared = order.filter(([m]) => done.has(m[0])).length;
    const chTotal = order.reduce((n, [m]) => n + m[2], 0), chDone = order.reduce((n, [m]) => n + (chal[m[0]]?.length || 0), 0);
    // next: the first mission not cleared after the furthest one cleared (or the first not cleared at all)
    let last = -1;
    order.forEach(([m], i) => { if (done.has(m[0])) last = i; });
    const next = order.slice(last + 1).find(([m]) => !done.has(m[0])) || order.find(([m]) => !done.has(m[0])) || null;
    return { w, order, total, cleared, chTotal, chDone, next };
  });
  // the headline counts the worlds a save can reach; Japan-only worlds still get their own chip
  const reach = worlds.filter(x => !x.w.jpOnly || x.cleared);
  const storyTotal = reach.reduce((n, x) => n + x.total, 0), storyDone = reach.reduce((n, x) => n + x.cleared, 0);
  const storyCh = reach.reduce((n, x) => n + x.chDone, 0), storyChT = reach.reduce((n, x) => n + x.chTotal, 0);
  const current = worlds.filter(x => !x.w.jpOnly).find(x => x.cleared && x.cleared < x.total) || worlds.find(x => x.cleared < x.total && !x.w.jpOnly) || worlds[0];

  /* ---------- events: cleared missions outside the story, by area ---------- */
  const storyIds = new Set(worlds.flatMap(x => x.order.map(([m]) => m[0])));
  const areaHits = new Map();
  for (const id of done) {
    if (storyIds.has(id)) continue;
    const area = C.dun?.[id.slice(0, -2)];
    if (!area) continue;
    const a = areaHits.get(area) || { id: area, n: 0, ch: 0 };
    a.n++; a.ch += chal[id]?.length || 0;
    areaHits.set(area, a);
  }
  const evRows = new Map((await eventIndex()).map(e => [e.id, e]));
  const areas = [...areaHits.values()].map(a => ({ ...a, name: C.areas[a.id]?.[0] || `Area ${a.id}`, key: C.areas[a.id]?.[1] || null, total: C.areas[a.id]?.[2] || a.n }))
    .sort((a, b) => b.n / b.total - a.n / a.total || b.n - a.n || a.name.localeCompare(b.name));

  const units = new Set(acc.units.map(c => c.uid));
  const nv = new Set(acc.units.filter(c => c.f === 'NV' || c.f === 'NV+').map(c => c.uid));
  const P = acc.profile || {};

  /* ---------- header + numbers ---------- */
  const head = h('div.cp-head',
    h('div.cp-who',
      h('p.eyebrow', `${acc.source || 'Save'}${acc.exportedAt ? ` · exported ${fmt.date(String(acc.exportedAt).slice(0, 10))}` : ''}`),
      h('h1.page-title', P.name ? `${P.name}'s campaign` : 'Campaign'),
      h('p.cp-rank', P.rank ? h('span.cp-rank-n', h('span.dim', 'Rank '), h('b', fmt.num(P.rank))) : null,
        P.gil ? h('span', img('assets/img/gil.webp', '', { w: 18, h: 18, cls: 'cp-ic' }), fmt.num(P.gil), h('span.dim', ' gil')) : null,
        P.lapis ? h('span', h('b.num', fmt.num(P.lapis)), h('span.dim', ' lapis')) : null)));

  const stats = h('div.answers.cp-answers', { role: 'list' },
    quick('Story', h('b.big', `${pct(storyDone, storyTotal)}%`), `${fmt.num(storyDone)} of ${fmt.num(storyTotal)} missions`),
    quick('Challenges', h('b.big', fmt.num(storyCh)), `of ${fmt.num(storyChT)} in the story`),
    quick('Events played', h('b.big', fmt.num(areas.length)), `${fmt.num([...areaHits.values()].reduce((n, a) => n + a.n, 0))} missions cleared`),
    quick('Units', h('b.big', fmt.num(units.size)), `${fmt.num(acc.units.length)} copies · ${fmt.num(nv.size)} NV`),
    quick('Vision Cards', h('b.big', fmt.num(Object.keys(acc.vcs || {}).length)), `${fmt.num(Object.values(acc.vcs || {}).reduce((a, b) => a + b, 0))} copies`),
    acc.counters?.TOTAL_MISSION_CLEAR ? quick('Missions run', h('b.big', fmt.num(acc.counters.TOTAL_MISSION_CLEAR)), 'clears, repeats included') : null);

  /* ---------- up next ---------- */
  const nx = current?.next;
  const upNext = nx ? h('div.cp-next',
    h('span.cp-next-l', 'Up next'),
    h('p.cp-next-m', nx[0][1]),
    h('p.cp-next-w', [current.w.name, nx[3].name, nx[2].name !== nx[3].name ? nx[2].name : null, nx[1][1]].filter(Boolean).join(' › ')),
    nx[0][2] ? h('p.dim.small', `${nx[0][2]} challenges`) : null)
    : h('div.cp-next.done', h('span.cp-next-l', 'Story'), h('p.cp-next-m', 'Every story mission is cleared.'));

  /* ---------- story: a chip per world, regions fold open ---------- */
  let shown = current?.w.id;
  const storyBody = h('div');
  const worldChips = h('div.fg-chips.cp-worlds', { role: 'group', 'aria-label': 'World' });
  const drawWorlds = () => {
    worldChips.replaceChildren(...worlds.map(x => h('button.chip', { type: 'button', 'aria-pressed': String(x.w.id === shown), onclick() { shown = x.w.id; drawWorlds(); } },
      x.w.name, h('span.cp-chip-n', ` ${fmt.num(x.cleared)}/${fmt.num(x.total)}`))));
    const x = worlds.find(y => y.w.id === shown) || worlds[0];
    storyBody.replaceChildren(worldPanel(x, done, chal, x === current ? nx : null));
  };
  drawWorlds();

  /* ---------- events ---------- */
  const evList = areas.length ? h('ul.cp-areas', areas.map(a => {
    const ev = a.key ? evRows.get(a.key) : null;
    const art = ev ? artFor(a.key, ev.banner) : null;
    const body = [art ? img(art, '', { w: 160, h: 60, cls: 'cp-area-art' }) : h('span.cp-area-art.ph', { 'aria-hidden': 'true' }),
      h('span.cp-area-t', h('b', a.name), h('span.dim.small', ev ? ` ${ev.type || ''}${ev.start ? ` · ${fmt.date(ev.start, true)}` : ''}` : '')),
      h('span.cp-area-n', `${fmt.num(a.n)} of ${fmt.num(a.total)}`, a.ch ? h('span.dim', ` · ${fmt.num(a.ch)} challenges`) : null),
      bar(a.n, a.total, a.n >= a.total ? 'green' : 'cyan')];
    return h('li', a.key ? h('a.cp-area', { href: `#/event/${a.key}` }, body) : h('div.cp-area', body));
  })) : h('p.dim', 'No event missions are cleared in this save yet.');

  /* ---------- parties + espers ---------- */
  const partyList = acc.parties?.length ? h('ul.cp-parties', acc.parties.map((p, i) => h('li.cp-party',
    h('div.cp-party-h', h('b', p.name), p.active ? pill('In use', 'gold') : null,
      h('button.btn.sm', { type: 'button', onclick() { store.set(scoped('team.fromSave'), i); location.hash = '#/team'; } }, 'Open in Team Builder')),
    h('div.cp-party-u', p.members.map(m => {
      if (!m) return h('span.cp-pu.empty', { 'aria-label': 'Empty slot' });
      const u = m.uid && UI.byId.get(m.uid);
      if (!u) return h('span.cp-pu.empty', { title: 'A unit this companion has no record of' }, '?');
      return h('a.cp-pu', { href: `#/unit/${u.id}`, title: `${u.name} · ${formLabel(m)}` }, u.icon ? img(u.icon, u.name, { w: 56, h: 38 }) : h('span', u.name), h('span.cp-pu-f', formLabel(m)));
    }))))) : h('p.dim', 'This save has no parties.');
  const esIdx = await load('data/espers.json');
  const esMap = new Map(rows(esIdx).map(e => [e.id, e]));
  const esperList = acc.espers?.length ? h('ul.cp-espers', acc.espers.map(e => {
    const r = esMap.get(e.id);
    return h('li', h('a.cp-esper', { href: `#/esper/${e.id}` }, r?.thumb ? img(r.thumb, '', { w: 48, h: 48 }) : null, h('span', h('b', r?.name || `Esper ${e.id}`), h('span.dim.small', ` ★${e.rank} · Lv ${e.level}`))));
  })) : null;

  /* ---------- records ---------- */
  const recs = (cfg().records || []).filter(([k]) => acc.counters?.[k] != null);
  const records = recs.length ? h('div.cp-recs', recs.map(([k, label]) => h('div.cp-rec', h('span.cp-rec-l', label), h('b.cp-rec-v', fmt.num(acc.counters[k]))))) : null;

  /* ---------- the save itself ---------- */
  const unk = acc.unknownUnits || [];
  const saveInfo = h('div',
    h('p.ab-t', `Imported ${fmt.date(acc.importedAt.slice(0, 10))}${acc.build ? ` from game build ${acc.build}` : ''}. `,
      `${fmt.num(acc.units.length)} unit copies and ${fmt.num(Object.values(acc.vcs || {}).reduce((a, b) => a + b, 0))} vision cards went into `, h('a', { href: '#/box' }, 'My Box'),
      '; copies you added by hand are kept, and importing a newer save replaces only what the last one added.'),
    unk.length ? h('p.dim.small', `${fmt.num(unk.reduce((n, x) => n + x.n, 0))} copies are of forms this companion's data does not have (they were added by ${acc.source || 'the game'} itself), so they are not in the box: ${unk.map(x => x.id).join(', ')}.`) : null,
    h('details.cp-reimp', h('summary.btn.sm', 'Import a newer save'), importPanel(() => redraw())),
    h('p.cp-forget',
      h('button.linkbtn', { type: 'button', onclick() { if (confirm('Forget this save? Your campaign progress is removed from this browser. My Box keeps its units.')) { forgetSave(false); redraw(); } } }, 'Forget this save'),
      h('span.dim', ' · '),
      h('button.linkbtn', { type: 'button', onclick() { if (confirm('Forget this save and take its units and vision cards out of My Box? Units you added by hand stay.')) { forgetSave(true); redraw(); } } }, 'Forget it and empty its units from My Box')));

  return [
    head,
    jumpBar([['c-story', 'Story'], ['c-events', 'Events'], ['c-team', 'Parties'], records ? ['c-recs', 'Records'] : null, ['c-save', 'Save file']].filter(Boolean)),
    stats, upNext,
    section('c-story', 'Story', 'gold', why('Each world in game order. Open an area to see its dungeons, the missions you have cleared and the challenges won on each.'), worldChips, storyBody),
    section('c-events', 'Events played', 'cyan', why('Events and Vortex areas where this save has cleared missions, most complete first. Tap one for its rewards and shop.'), evList),
    section('c-team', 'Parties and espers', 'nv', why('Your parties as the game has them. Open one in the Team Builder to see what it covers.'), partyList, esperList ? [h('h3.sub', 'Espers'), esperList] : null),
    records ? section('c-recs', 'Lifetime records', 'violet', records) : null,
    section('c-save', 'Save file', 'steel', saveInfo),
  ];
}

function worldPanel(x, done, chal, nx) {
  const { w } = x;
  const regs = w.regions.map(r => {
    let n = 0, t = 0, c = 0, ct = 0;
    for (const s of r.subs) for (const d of s.d) for (const m of d[2]) { t++; ct += m[2]; if (done.has(m[0])) n++; c += chal[m[0]]?.length || 0; }
    const holdsNext = nx && nx[3] === r;
    const body = h('div.cp-reg-b');
    const det = h('details.cp-reg', { open: holdsNext || null, ontoggle() { if (det.open && !body.childElementCount) body.append(...regionBody(r, done, chal, nx)); } },
      h('summary.cp-reg-s', h('span.cp-reg-t', r.name), h('span.cp-reg-n', `${fmt.num(n)}/${fmt.num(t)}`, ct ? h('span.dim', ` · ${fmt.num(c)}/${fmt.num(ct)} ch.`) : null), bar(n, t, n === t ? 'green' : 'gold')),
      body);
    if (holdsNext) body.append(...regionBody(r, done, chal, nx));
    return det;
  });
  return h('div.cp-world',
    h('div.cp-world-h',
      h('p.cp-world-t', w.name, w.jpName && w.jpName !== w.name ? h('span.dim.small', ` ${w.jpName}`) : null, w.jpOnly ? pill('Japan only', 'red') : null),
      h('p.cp-world-n', h('b', `${pct(x.cleared, x.total)}%`), h('span.dim', ` · ${fmt.num(x.cleared)} of ${fmt.num(x.total)} missions · ${fmt.num(x.chDone)} of ${fmt.num(x.chTotal)} challenges`)),
      bar(x.cleared, x.total, x.cleared === x.total ? 'green' : 'gold')),
    regs);
}

function regionBody(r, done, chal, nx) {
  return r.subs.map(s => h('div.cp-sub',
    r.subs.length > 1 || s.name !== r.name ? h('h3.sub', s.name) : null,
    h('ul.cp-duns', s.d.map(d => {
      const n = d[2].filter(m => done.has(m[0])).length;
      return h('li.cp-dun', { 'data-state': n === d[2].length ? 'done' : n ? 'part' : 'none' },
        h('p.cp-dun-h', h('b', d[1]), h('span.dim.small', ` ${n}/${d[2].length}`)),
        h('ul.cp-ms', d[2].map(m => h('li.cp-m', { 'data-state': done.has(m[0]) ? 'done' : 'none', class: nx && nx[0] === m ? 'next' : null },
          h('span.cp-m-k', { 'aria-hidden': 'true' }),
          h('span.cp-m-t', m[1], m[3] === 'x' ? h('span.dim.small', ' · exploration') : null, nx && nx[0] === m ? h('span.cp-m-nx', ' up next') : null),
          h('span.sr', done.has(m[0]) ? ' (cleared)' : ' (not cleared)'),
          pips(chal[m[0]], m[2])))));
    }))));
}
