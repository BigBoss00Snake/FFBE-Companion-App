// boxunit.js: one unit copy and its builds (#/box/<unit id>?c=<copy key>). A copy is one of the save's (Exvius Offline,
// "From your save") or one of the reader's own (My box): see copies.js. Both can be changed here; a save copy's changes
// are kept beside the save (never written to it) and "Reset to save" takes them back.
// The page is: the copy's star, level and pots; its builds (named sets of equipment, materia, esper and vision card);
// and its stats from every source (stats.js), each source apart. copyEditor() is the same editor the Team Builder
// opens for a party member, on that member's own build.
// Game rules (level caps, equipment slots) come from game.json -> box.
import { G, load, rows, h, img, fmt, toast, ask, cmp, STATS, onInput, put, unitFile, swapStage, lightUp } from './core.js';
import { lookPicker } from './look.js';
import { section, why, pill } from './views.js';
import { formsFor, formLabel, isNV } from './box.js';
import { animatedSprite, unitStand } from './units.js';
import { saveCopies, boxCopies, getCopy, updateCopy, resetSaveCopy, addBoxCopy, removeBoxCopy, copySaveToBox, buildsOf, emptyBuild, ownedItems } from './copies.js';
import { compute, loadBuild, weaponEnh, PASSIVE_CAP, PASSIVE_CAP_PLUS, BOOST_CAP, MORE_CAP } from './stats.js';
import { AILMENTS, MORE_AIL } from './fx.js';
import { nodesOn } from './esperboard.js';
import { waysLine } from './items.js';
import { rulesData, reqOk } from './partyrules.js';
import { nm, both } from './i18n.js';
import { isOffline } from './offline.js';

const cfg = () => G.cfg.box || {};
export const levelCap = f => cfg().levelCap?.[f] || 120;
const sign = v => (v > 0 ? `+${fmt.num(v)}` : v < 0 ? `−${fmt.num(-v)}` : '0');
const clone = x => JSON.parse(JSON.stringify(x));
// the unit's form a copy is at: by its exact form id, else by its star label, else the top form
export const formOf = (u, c) => (u?.forms || []).find(x => c.fid && x.id === c.fid) || (u?.forms || []).find(x => x.label === c.f) || (u?.forms || []).at(-1) || null;
const KIND = { base: 'Unit', pot: 'Pots', door: 'Doors', ex: 'EX', passive: 'Passive %', gear: 'Equipment', boost: 'Equipment boost', flat: 'Flat passive', esper: 'Esper', vc: 'Vision card' };

/* =========================================================
   The page
   ========================================================= */
// The one template for a unit's page in My Box, for every unit, new ones included (reference: Aileen, #/box/100005905; owner,
// 2026-12-12): the unit on the middle of its stand, the copies in the header, settings and equipment beside the stats.
export async function boxUnitView(uid, params) {
  const u = await load(unitFile(uid));
  if (!u) return h('div.page', h('p.dim', 'This unit is not in the companion\'s data.'), h('p', h('a.btn.sm', { href: '#/box' }, '‹ My Box')));
  const forms = formsFor(u.rarity, u.maxRarity);
  const page = h('div.page.bxu');
  const all = () => [...saveCopies().filter(c => c.uid === uid), ...boxCopies(uid)];
  let key = params?.get?.('c') || null;
  // older links: ?copy=<n> was the n-th box copy
  if (!key && params?.get?.('copy') != null) key = boxCopies(uid)[+params.get('copy') || 0]?.key || null;
  const hero = h('header.hero.u-hero.bxu-hero', { style: { '--el': 'var(--el-dark)' } }), look = lookPicker('unit'); // one picker, kept while the panel redraws
  const stageEl = h('div.hero-stage', h('div.hero-glow', { 'aria-hidden': 'true' })), setArt = swapStage(stageEl), info = h('div.hero-info');
  put(hero, look, stageEl, info);
  const switcher = h('div.bxu-copyset');
  lightUp(switcher);
  const footBtns = h('span.bxu-foot'); // Duplicate and Remove, for a copy in My box

  const artOf = c => {
    const f = formOf(u, c);
    const still = f?.still ? img(f.still, `${u.name} at ${formLabel(c)}`, { cls: 'sprite fstill', eager: true }) : u.sprite ? img(u.sprite, u.name, { cls: 'sprite', eager: true }) : null;
    if (still) still.addEventListener('load', () => { still.style.width = `${Math.min(still.naturalWidth * 2.4, 320)}px`; });
    return h('span.form-art', animatedSprite(f?.anim, still, `${u.name} at ${formLabel(c)}`,
        { under: unitStand(c.f), x: f?.x, idle: f?.idle, footIdle: f?.idleFoot, footAnim: f?.animFoot, footStill: f?.stillFoot, battle: f?.battle, footBattle: f?.battleFoot }));
  };
  // the words, the copy chips and the copy's buttons: redrawn after every change, in one frame with the editor (target.show)
  const drawTop = () => {
    const list = all(), c = list.find(x => x.key === key);
    if (!c) return;
    const f = formOf(u, c), cap = levelCap(c.f), lv = Math.min(cap, Math.max(1, c.lv || cap));
    const isSave = c.src === 'save';
    hero.dataset.tier = isNV(c.f) ? 'nv' : 'star';
    put(info,
        h('p.eyebrow.bxu-from', isSave ? 'From your save' : 'My box'),
        h('h1.name', { 'data-t': nm(u.name) }, nm(u.name)),
        h('p.mu-tags', pill(formLabel(c), 'gold'), pill(`Lv ${lv}`, 'steel'), c.lb ? pill(`LB Lv ${c.lb}`, 'nv') : null,
          isSave ? pill(c.edited ? 'Changed in this app' : 'As in your save', c.edited ? 'violet' : 'green') : c.from ? pill('Made from a save copy', 'steel') : null,
          c.fav ? pill('★ Favourite', 'gold') : null),
        c.tr?.some(Boolean) ? h('p.ab-t', `Trust ${(c.tr[0] / 10).toFixed(c.tr[0] % 10 ? 1 : 0)}%${c.tr[1] ? ` · Super trust ${(c.tr[1] / 10).toFixed(c.tr[1] % 10 ? 1 : 0)}%` : ''}`) : null,
        h('p.bxu-links', h('a.btn.sm', { href: `#/unit/${u.id}?form=${encodeURIComponent(c.f)}${c.ex ? `&ex=${c.ex}` : ''}` }, 'Open unit page'),
          isSave ? h('button.btn.sm', { type: 'button', onclick() { const r = copySaveToBox('linked', [c.key]); if (r.ok) toast(r.added ? 'Copied to My box' : 'Your box copy was updated from the save'); drawTop(); } }, 'Copy to my box') : null,
          isSave && c.edited ? h('button.btn.sm', { type: 'button', async onclick() {
            if (await ask({ title: 'Reset to your save?', text: `${u.name} goes back to exactly what your save has: star, level, pots and equipment. The changes and builds you made here are removed.`, yes: 'Reset to save', no: 'Cancel' })) { resetSaveCopy(c.iid); toast('Back to your save'); draw(); }
          } }, 'Reset to save') : null, footBtns),
        switcher);
    // every copy of this unit: the save's, then the box's
    const chip = x => h('button.chip', { type: 'button', 'aria-pressed': String(x.key === key), onclick() { key = x.key; draw(); } },
      `${formLabel(x)} · Lv ${Math.min(levelCap(x.f), x.lv || levelCap(x.f))}${x.edited ? ' ✎' : ''}`);
    const saveL = list.filter(x => x.src === 'save'), boxL = list.filter(x => x.src === 'box');
    put(switcher,
      saveL.length ? h('div.fgroup', { role: 'group', 'aria-label': 'Copies from your save' }, h('span.fg-l', 'From your save'), h('div.fg-chips', saveL.map(chip))) : null,
      h('div.fgroup', { role: 'group', 'aria-label': 'Copies in my box' }, h('span.fg-l', 'My box'),
        h('div.fg-chips', boxL.map(chip), h('button.chip.morechip', { type: 'button', onclick() { key = addBoxCopy(uid, { f: forms.at(-1) }); draw(); } }, '+ New copy'))));
    const dup = c.src === 'box' ? h('button.btn.sm', { type: 'button', onclick() { key = addBoxCopy(uid, { ...clone(c), from: c.from }); toast('Copy duplicated'); draw(); } }, 'Duplicate') : null;
    const del = c.src === 'box' ? h('button.btn.sm.bq-danger', { type: 'button', async onclick() {
        if (!await ask({ title: 'Remove this copy?', text: `${u.name} (${formLabel(c)}, Lv ${lv}) is taken out of My box, with all its builds.`, yes: 'Remove copy', no: 'Cancel' })) return;
        removeBoxCopy(key); key = null; toast('Copy removed');
        if (!all().length) { location.hash = '#/box'; return; }
        draw();
      } }, 'Remove') : null;
    put(footBtns, dup, del);
  };

  let editor = null; // one for the page: another copy redraws it
  const draw = async () => {
    const list = all();
    if (!list.length) {
      put(page, h('p', h('a.btn.sm', { href: '#/box' }, '‹ My Box')),
        h('div.empty', h('p', `${u.name} is not in your box.`),
          h('p', h('button.btn.sm.gold', { type: 'button', onclick() { key = addBoxCopy(uid, { f: forms.at(-1) }); draw(); } }, `Add ${u.name} to my box`))));
      return;
    }
    if (!list.some(c => c.key === key)) key = list[0].key;
    history.replaceState(null, '', `#/box/${uid}?c=${encodeURIComponent(key)}`);
    if (editor) await editor.redraw();
    else editor = await copyEditor(u, { copy: () => getCopy(key), update: fn => updateCopy(key, fn),
      show: swap => { const c = getCopy(key); return c ? setArt(c.f, () => artOf(c), () => { drawTop(); swap(); }) : null; } }, { owned: ownedItems() });
    if (hero.parentNode !== page) put(page, hero, editor);
  };
  await draw();
  return page;
}

/* =========================================================
   The editor: star, level and pots; builds; equipment; stats
   target: { copy(): the copy now, update(fn): change it, show(swap): optional, draws what stands around the editor and calls
   swap() in the same frame }. The editor has redraw(), for when copy() is another copy.
   ========================================================= */
export async function copyEditor(u, target, { owned = null, compact = false, outBy = null } = {}) { // outBy: only what was out on that day (release.js capAt)
  const wrap = h('div.bld' + (compact ? '' : '.bld-page'));
  const forms = formsFor(u.rarity, u.maxRarity);
  const shiftU = u.shift ? await load(unitFile(u.shift)).catch(() => null) : null;
  let side = 'n'; // the normal set or the Brave Shift set ('s')
  const pre = compact ? `m${Math.random().toString(36).slice(2, 7)}-` : ''; // section ids stay unique when a pop-up shows the editor
  const ch = fn => { target.update(fn); draw(); };
  lightUp(wrap);
  let drawN = 0;

  const draw = async () => {
    const me = ++drawN;
    const c = target.copy();
    if (!c) return;
    const builds = buildsOf(c), bi = Math.min(builds.length - 1, Math.max(0, c.b || 0)), b = builds[bi];
    const cap = levelCap(c.f), lv = Math.min(cap, Math.max(1, c.lv || cap));
    const f = formOf(u, c);
    const setB = fn => ch(x => { x.builds = buildsOf(x); fn(x.builds[Math.min(x.builds.length - 1, Math.max(0, x.b || 0))], x); });

    /* star, EX, level, pots */
    const lvIn = h('input.bxu-lv-in', { type: 'number', inputmode: 'numeric', min: 1, max: cap, value: lv, 'aria-label': `Level, 1 to ${cap}` });
    const setLv = n => ch(x => { const v = Math.min(cap, Math.max(1, Math.round(+n) || 1)); if (v >= cap) delete x.lv; else x.lv = v; });
    lvIn.addEventListener('change', () => setLv(lvIn.value));
    const maxPots = f?.pots ? STATS.map(k => +f.pots[k] || 0) : null;
    const potsFull = maxPots && STATS.every((k, i) => (c.pots?.[i] || 0) >= maxPots[i]);
    const starSec = section(pre + 'bld-star', 'Star, level and pots', 'gold',
      h('div.fs-row', { role: 'group', 'aria-label': 'Star' }, h('span.fs-l', 'Star'),
        forms.filter(x => !outBy || outBy.form(u.id, x) || c.f === x).map(x => h('button.chip', { type: 'button', 'aria-pressed': String(c.f === x), onclick() {
          ch(y => { const wasMax = !y.lv; y.f = x; delete y.fid; if (!isNV(x)) delete y.ex; if (wasMax || y.lv > levelCap(x)) delete y.lv; });
        } }, x))),
      isNV(c.f) ? h('div.fs-row', { role: 'group', 'aria-label': 'EX level' }, h('span.fs-l', 'EX'),
        [0, 1, 2, 3].map(x => h('button.chip', { type: 'button', 'aria-pressed': String((c.ex || 0) === x), onclick() { ch(y => { if (x) y.ex = x; else delete y.ex; }); } }, String(x)))) : null,
      h('div.fs-row.bxu-lv', h('span.fs-l', 'Level'),
        h('button.btn.sm.bxu-step', { type: 'button', 'aria-label': 'One level down', disabled: lv <= 1 || null, onclick() { setLv(lv - 1); } }, '−'),
        lvIn,
        h('button.btn.sm.bxu-step', { type: 'button', 'aria-label': 'One level up', disabled: lv >= cap || null, onclick() { setLv(lv + 1); } }, '+'),
        h('button.btn.sm', { type: 'button', disabled: lv >= cap || null, onclick() { setLv(cap); } }, `Max (${cap})`)),
      maxPots ? h('div.fs-row', { role: 'group', 'aria-label': 'Stat pots' }, h('span.fs-l', 'Pots'),
        h('button.chip', { type: 'button', 'aria-pressed': String(!!potsFull), onclick() { ch(x => { x.pots = [...maxPots]; }); } }, 'Max pots'),
        h('button.chip', { type: 'button', 'aria-pressed': String(!(c.pots || []).some(Boolean)), onclick() { ch(x => { delete x.pots; }); } }, 'No pots'),
        c.pots && !potsFull && c.pots.some(Boolean) ? h('span.dim.small', 'Partly potted') : null) : null);

    /* builds */
    const buildSec = section(pre + 'bld-builds', 'Builds', 'violet',
      compact ? null : why('One set of equipment, materia, esper and vision card for each fight. Star, level and pots are shared.'),
      h('div.fg-chips.bld-chips', { role: 'group', 'aria-label': 'Builds' },
        builds.map((x, i) => h('button.chip', { type: 'button', 'aria-pressed': String(i === bi), onclick() { ch(y => { y.b = i; }); } }, x.n || `Build ${i + 1}`)),
        h('button.chip.morechip', { type: 'button', onclick() { ch(y => { y.builds = buildsOf(y); y.builds.push(emptyBuild(`Build ${y.builds.length + 1}`)); y.b = y.builds.length - 1; }); } }, '+ New build')),
      h('div.bld-acts',
        h('button.btn.sm', { type: 'button', async onclick() { const n = await askText('Name this build', b.n || '', 'e.g. Ifrit trial, Arena, Story'); if (n) setB(x => { x.n = n.slice(0, 40); }); } }, 'Rename'),
        h('button.btn.sm', { type: 'button', onclick() { ch(y => { y.builds = buildsOf(y); y.builds.push({ ...clone(b), n: `${b.n || 'Build'} (copy)`.slice(0, 40) }); y.b = y.builds.length - 1; }); } }, 'Duplicate'),
        builds.length > 1 ? h('button.btn.sm', { type: 'button', async onclick() {
          if (await ask({ title: `Delete "${b.n || 'this build'}"?`, text: 'Its equipment, materia, esper and vision card choices are removed. The copy itself stays.', yes: 'Delete build', no: 'Cancel' }))
            ch(y => { y.builds = buildsOf(y); y.builds.splice(bi, 1); y.b = Math.max(0, bi - 1); });
        } }, 'Delete') : null));

    /* equipment, materia, esper, vision card */
    const eqK = side === 's' ? 'seq' : 'eq', matK = side === 's' ? 'smat' : 'mat', enK = side === 's' ? 'sen' : 'en';
    const ENH = await weaponEnh();
    const gear = await load('data/gear.json');
    await gearRules();
    const items = await load('data/items.json');
    const row = k => { const r = items?.rows?.[k]; return r ? { key: k, name: r[0], kind: r[1], cat: r[2], type: r[3], icon: r[4], server: r[5], rarity: r[6] } : null; };
    // a slot's weapon is gone or another one: its enhancements go with it
    const dropEnh = (x, n) => { if (x[enK]) { delete x[enK][n]; if (!Object.keys(x[enK]).length) delete x[enK]; } };
    const slotBtn = (label, it, onPick, onClear, extra, under) => h('li', { class: under ? 'has-enh' : null },
      h('span.mu-slot', label),
      h('button.bxu-pick', { type: 'button', onclick: onPick, 'aria-label': `${label}: ${it ? it.name : 'empty'}. Choose` },
        it?.icon ? img(it.icon, '', { w: 28, h: 28 }) : h('span.bxu-empty', { 'aria-hidden': 'true' }, '+'),
        h('span', it ? it.name : 'Empty: choose', extra ? h('span.dim.small.bld-extra', extra) : null)),
      it ? h('button.copy-x', { type: 'button', 'aria-label': `Take off ${it.name}`, onclick: onClear }, '×') : null, under || null);
    // Steel Castle Melfikya: up to three abilities on a weapon (a reader's suggestion, 2026-12-18)
    const enhRow = (n, id, it) => {
      if (!ENH || it?.cat !== 'Weapon') return null;
      const on = (b[enK]?.[n] || []).map(e => ENH.byId.get(e)).filter(Boolean);
      const open = () => pickEnh({ weapon: it, id, on: on.map(e => e.id), ENH }).then(l => { if (!l) return; setB(x => { x[enK] = { ...(x[enK] || {}) }; if (l.length) x[enK][n] = l; else delete x[enK][n]; if (!Object.keys(x[enK]).length) delete x[enK]; }); });
      return h('div.bld-enh', h('span.bld-enh-l', 'Enhancements'),
        on.map(e => h('button.chip.sm.bld-enh-c', { type: 'button', 'data-tier': e.tier, title: e.fx.join('. '), onclick: open }, nm(e.name))),
        h('button.chip.sm.morechip', { type: 'button', 'aria-label': `Enhancements for ${it.name}: ${on.length} of ${ENH.slots}. Choose`, onclick: open }, on.length ? `${on.length}/${ENH.slots}` : '+ Add'));
    };
    const slots = cfg().slots || [];
    const eqList = h('ul.mu-gear.bxu-gear', slots.map(s => {
      const id = b[eqK]?.[s.n], it = id ? row('e' + id) || { name: `Item ${id}` } : null;
      const types = s.types.filter(t => (u.equip || []).includes(t));
      return slotBtn(s.label, it,
        () => pickItem({ kind: 'equip', title: `${s.label} for ${u.name}`, hint: s.hint, types, u, current: id, owned, gear, items, outBy }).then(k => { if (k === undefined) return; setB(x => { if (x[eqK]?.[s.n] !== k) dropEnh(x, s.n); x[eqK] = { ...(x[eqK] || {}) }; if (k) x[eqK][s.n] = k; else delete x[eqK][s.n]; if (!Object.keys(x[eqK]).length) delete x[eqK]; }); }),
        () => setB(x => { dropEnh(x, s.n); if (x[eqK]) { delete x[eqK][s.n]; if (!Object.keys(x[eqK]).length) delete x[eqK]; } }),
        id && gear?.e?.[id] ? statLine(gear.e[id]) : null, id ? enhRow(s.n, id, it) : null);
    }));
    const nMat = Math.max(f?.slots || 0, (b[matK] || []).length);
    const matList = nMat ? h('ul.mu-gear.bxu-gear', Array.from({ length: nMat }, (_, i) => {
      const id = b[matK]?.[i], it = id ? row('m' + id) || { name: `Materia ${id}` } : null;
      return slotBtn(`Materia ${i + 1}`, it,
        () => pickItem({ kind: 'materia', title: `Materia ${i + 1} for ${u.name}`, u, current: id, owned, gear, items, outBy }).then(k => { if (k === undefined) return; setB(x => { const m = [...(x[matK] || [])]; while (m.length < i) m.push(''); m[i] = k || ''; while (m.length && !m.at(-1)) m.pop(); if (m.length) x[matK] = m; else delete x[matK]; }); }),
        () => setB(x => { const m = [...(x[matK] || [])]; m[i] = ''; while (m.length && !m.at(-1)) m.pop(); if (m.length) x[matK] = m; else delete x[matK]; }),
        id && gear?.m?.[id]?.[2] ? gear.m[id][2] : null);
    })) : h('p.dim.small', 'This form has no materia slots.');
    // esper and vision card (one per build, shared by both Brave Shift sides)
    const [esIdx, vcIdx] = await Promise.all([load('data/espers.json'), load('data/visioncards.json')]);
    const esR = b.es?.id ? esIdx?.rows?.[b.es.id] : null, vcR = b.vc ? vcIdx?.rows?.[b.vc] : null;
    const esFile = b.es?.id ? await load('data/espers/' + b.es.id + '.json').catch(() => null) : null;
    const esMaxR = Math.min(esFile?.ranks?.length || 1, outBy && b.es?.id ? outBy.esper(b.es.id) || 1 : 9), esR0 = Math.min(esMaxR, b.es?.r || esMaxR), esMaxL = esFile?.ranks?.[esR0 - 1]?.levels || 1;
    // each one's settings sit right under it and say whose they are (2026-12-18: two bare "Level" rows read as the unit's or the esper's)
    const esCtl = b.es?.id ? h('div.bld-sub',
      h('p.bld-subt', `${esR ? esR[0] : 'Esper'}: esper settings`),
      h('div.fs-row', { role: 'group', 'aria-label': 'Esper rank' }, h('span.fs-l', 'Rank'),
        Array.from({ length: esMaxR }, (_, i) => h('button.chip.sm', { type: 'button', 'aria-pressed': String(esR0 === i + 1), onclick() { setB(x => { x.es = { ...x.es, r: i + 1 }; delete x.es.lv; }); } }, `★${i + 1}`))),
      h('div.fs-row', h('span.fs-l', 'Esper level'), numIn(Math.min(esMaxL, b.es.lv || esMaxL), 1, esMaxL, v => setB(x => { x.es = { ...x.es, lv: v }; }), 'Esper level'), h('span.dim.small', `of ${esMaxL}`)),
      h('div.fs-row', { role: 'group', 'aria-label': 'Esper board' }, h('span.fs-l', 'Board'),
        [[undefined, 'Not counted'], ...(owned?.espers?.get(b.es.id)?.board ? [['save', 'As in your save']] : []), ['plan', 'My plan'], [true, 'Every node']].map(([v, t]) => h('button.chip.sm', { type: 'button', 'aria-pressed': String(b.es.board === v), onclick() { setB(x => { x.es = { ...x.es, board: v }; if (!v) delete x.es.board; }); } }, t))),
      h('p.dim.small', b.es.board ? `${nodesOn(esFile, b.es.board, esR0).length} nodes count at ★${esR0}. ` : null, h('a', { href: `#/esper/${b.es.id}` }, esR ? `${esR[0]}'s skill board` : 'Its skill board'), b.es.board === 'plan' ? ': change your plan there.' : ': see or plan its nodes.')) : null;
    const vcFile = b.vc ? await load('data/visioncards/' + b.vc + '.json').catch(() => null) : null;
    const vcMax = vcFile?.maxLevel || 1;
    const vcCtl = b.vc && vcMax > 1 ? h('div.bld-sub', h('p.bld-subt', `${vcR ? vcR[0] : 'Vision card'}: vision card settings`), h('div.fs-row', h('span.fs-l', 'Card level'), numIn(Math.min(vcMax, b.vclv || vcMax), 1, vcMax, v => setB(x => { x.vclv = v; }), 'Vision card level'), h('span.dim.small', `of ${vcMax}`))) : null;
    const extraList = [h('ul.mu-gear.bxu-gear',
      slotBtn('Esper', esR ? { name: esR[0], icon: esR[2] } : null,
        () => pickOther({ kind: 'esper', title: `Esper for ${u.name}`, idx: esIdx, owned, current: b.es?.id, outBy }).then(id => { if (id === undefined) return; setB(x => { if (!id) { delete x.es; return; } const o = owned?.espers?.get(id); x.es = { id, ...(outBy && !(o && o.rank <= outBy.esper(id)) ? { r: outBy.esper(id) } : o ? { r: o.rank, lv: o.level, ...(o.board ? { board: 'save' } : {}) } : {}) }; }); }),
        () => setB(x => { delete x.es; }))), esCtl,
      h('ul.mu-gear.bxu-gear', slotBtn('Vision card', vcR ? { name: vcR[0], icon: vcR[2] } : null,
        () => pickOther({ kind: 'vc', title: `Vision card for ${u.name}`, idx: vcIdx, owned, current: b.vc, outBy }).then(id => { if (id === undefined) return; setB(x => { if (id) { x.vc = id; delete x.vclv; } else { delete x.vc; delete x.vclv; } }); }),
        () => setB(x => { delete x.vc; delete x.vclv; }))), vcCtl];
    const sideChips = shiftU ? h('div.fgroup.bld-set', { role: 'group', 'aria-label': 'Equipment set' }, h('span.fg-l', 'Set'),
      h('div.fg-chips', [['n', 'Normal'], ['s', shiftU.name === u.name ? 'Brave Shift' : `Brave Shift (${shiftU.name})`]].map(([v, t]) => h('button.chip', { type: 'button', 'aria-pressed': String(side === v), onclick() { side = v; draw(); } }, t)))) : null;
    const reqNote = (u.equip || []).length ? h('p.dim.small.bld-req', `${u.name} can wear: ${(u.equip || []).join(', ')}. Gear made for one unit goes in the usual slots; the pickers list it first for this unit.`) : null;
    const gearSec = section(pre + 'bld-gear', 'Equipment, materia, esper and vision card', 'cyan',
      sideChips, eqList, h('h3.sub', 'Materia'), matList, h('h3.sub', 'Esper and vision card'), ...extraList, compact ? null : reqNote);

    /* stats */
    const su = side === 's' && shiftU ? shiftU : u;
    const sf = side === 's' && shiftU ? formOf(shiftU, { f: c.f }) : f;
    const view = { ...b, eq: b[eqK], mat: b[matK], en: b[enK] };
    const [L, upMap] = await Promise.all([loadBuild(view), load('data/save-map.json').then(m => m?.up || null).catch(() => null)]);
    const r = compute({ u: su, f: sf, copy: c, build: view, cap, items: L.items, esper: L.esper, vc: L.vc, cats: L.catsOf?.(su.id), rules: L.rules, enh: L.enh, upMap });
    const statSec = section(pre + 'bld-stats', side === 's' ? (shiftU.name === u.name ? 'Stats (Brave Shift)' : `Stats (Brave Shift: ${shiftU.name})`) : 'Stats', 'gold', statsPanel(r, { compact }));

    // the page: what you set on the left, what it adds up to on the right (one column on phones and in the Team Builder's pop-up)
    if (me !== drawN) return; // pressed again meanwhile
    const swap = () => (compact ? put(wrap, starSec, buildSec, gearSec, statSec) : put(wrap, h('div.bld-l', h('div.bld-top', starSec, buildSec), gearSec), h('div.bld-r', statSec)));
    if (target.show) await target.show(swap); else swap();
  };
  await draw();
  wrap.redraw = () => { side = 'n'; return draw(); };
  return wrap;
}

/* ---------- how close each stat is to its limit (a reader's suggestion, 2026-12-18) ----------
   Passives and equipment boosts add up in percent, each with its own limit: past it, more of the same is wasted. */
const sign2 = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '%';
// a bar from 0 to the limit, the number, and what it means
function capBar(v, cap, { unit = '%', label } = {}) {
  const st = v > cap ? 'over' : v >= cap ? 'full' : v >= cap * 0.85 ? 'near' : null;
  return h('div.cap-b', { 'data-st': st, title: label || null },
    h('span.cap-t', { role: 'img', 'aria-label': `${label ? `${label}: ` : ''}${v}${unit} / ${cap}${unit}` }, h('span', { style: { width: `${Math.max(0, Math.min(100, v / cap * 100))}%` } })),
    h('span.cap-n', h('b', `${v}${unit}`), h('span.dim', ` / ${cap}${unit}`)),
    h('span.cap-s', st === 'over' ? `${v - cap}${unit} wasted` : st === 'full' ? 'Full' : v ? `${cap - v}${unit} left` : ''));
}
function capsPanel(r) {
  const s0 = r.stats.HP, over = STATS.filter(k => r.stats[k].pctSum > r.stats[k].pctCap), overB = STATS.filter(k => r.stats[k].boostSum > r.stats[k].boostCap);
  return [h('h3.sub', 'Boosts and their limits'),
    h('p.dim.small.cap-why', `Everything that raises a stat in percent adds up to a limit: +${s0.pctCap}% for passives${s0.pctCap === PASSIVE_CAP_PLUS ? ' on an NV+ unit' : ''}, +${s0.boostCap}% for equipment boosts (Doublehand and dual wield bonuses). Past it, more of the same does nothing.`),
    h('div.tbl-wrap', h('table.tbl.cap-tbl', h('caption.sr', 'Boosts and their limits'), h('thead', h('tr', h('th', { scope: 'col' }, 'Stat'), h('th', { scope: 'col' }, 'Passives'), h('th', { scope: 'col' }, 'Equipment boost'))),
      h('tbody', STATS.map(k => { const s = r.stats[k]; return h('tr', h('th', { scope: 'row' }, k), h('td', capBar(s.pctSum, s.pctCap, { label: `${k} passives` })), h('td', s.boostSum ? capBar(s.boostSum, s.boostCap, { label: `${k} equipment boost` }) : h('span.dim', '–'))); })))),
    over.length ? h('p.cap-tip', `${over.join(', ')}: over the limit. Swap a piece that only raises ${over.length > 1 ? 'them' : 'it'} for something else.`) : null,
    overB.length ? h('p.cap-tip', `${overB.join(', ')}: the equipment boost is over its limit.`) : null];
}
/* ---------- what helps in battle beside the six stats: LB, evasion, killers, ailments ---------- */
const BONUS = [['lbTurn', 'LB gauge per turn', ''], ['lbStart', 'LB gauge at the start', ''], ['lbFill', 'LB fill rate', '%'], ['lbDmg', 'LB damage', '%'], ['evadeP', 'Physical evasion', '%'], ['evadeM', 'Magic evasion', '%'], ['mpTurn', 'MP per turn', '%'], ['mpCost', 'MP cost reduction', '%'], ['jump', 'Jump damage', '%'], ['evoke', 'Esper damage', '%']];
const ALWAYS = new Set(['lbTurn', 'lbFill', 'lbDmg', 'evadeP', 'evadeM']);
const fromList = (l, val) => h('ul.bld-parts', l.map(x => h('li', h('span.bld-src', x.src), h('b', val(x)))));
function morePanel(r) {
  const M = r.more, tile = (head, v, st, parts, cls) => h('details.bld-el.more-t', { class: cls || null, 'data-st': st }, h('summary', head, h('b', { class: st === 'none' ? 'zero' : 'pos' }, v)), parts);
  const rows = BONUS.filter(([k]) => ALWAYS.has(k) || M[k].total).map(([k, label, unit]) => {
    const x = M[k], rng = x.top !== x.total ? `${x.total}–${x.top}` : String(x.total), plus = unit && k !== 'evadeP' && k !== 'evadeM' ? '+' : '', full = x.cap && x.total >= x.cap;
    const past = x.cap && x.total > x.cap; // "750% / 300%": more than counts
    return tile(h('span', label), !x.total ? '–' : past ? `${rng}${unit} / ${x.cap}${unit}` : `${plus}${rng}${unit}`, !x.total ? 'none' : past ? 'over' : full ? 'full' : null, x.parts.length
      ? [h('p.more-cap', x.cap ? [`Limit: ${x.cap}${unit}. `, x.total > x.cap ? `${x.total - x.cap}${unit} wasted.` : full ? 'Full.' : `${x.cap - x.total}${unit} left.`] : null, x.best && x.parts.length > 1 ? h('span', ' Only the highest counts: magic evasion does not add up.') : null), fromList(x.parts, y => `${plus}${y.v}${y.v2 ? `–${y.v2}` : ''}${unit}`)]
      : h('p.dim.small', 'Nothing on this build gives it.'));
  });
  const kills = M.kill.map(x => tile(h('span', x.race), x.p.use === x.m.use ? `+${x.p.use}%` : [x.p.use, x.m.use].map((v, i) => (v ? `${i ? 'Magic' : 'Physical'} +${v}%` : null)).filter(Boolean).join(' · '), x.p.full || x.m.full ? 'full' : null,
    [h('p.more-cap', `Limit: ${MORE_CAP.kill}%. `, x.p.sum > x.p.use || x.m.sum > x.m.use ? `${Math.max(x.p.sum - x.p.use, x.m.sum - x.m.use)}% wasted.` : null), fromList(x.parts, y => (y.p && y.m && y.p === y.m ? `+${y.p}%` : y.p ? `Physical +${y.p}%` : `Magic +${y.m}%`))], 'more-k'));
  const ail = [...AILMENTS, ...MORE_AIL.filter(a => r.ail[a])].map(a => { const x = r.ail[a], v = x?.total || 0, ic = G.cfg.ailments?.find(y => y.label === a || (a === 'Paralyze' && /^Paraly/.test(y.label)) || (a === 'Confuse' && /^Confus/.test(y.label)) || (a === 'Petrify' && /^Petrif/.test(y.label)))?.icon;
    return tile([ic ? img(ic, '', { w: 20, h: 20 }) : null, h('span', a)], v >= 100 ? 'Immune' : `${v > 0 ? '+' : ''}${v}%`, v >= 100 ? 'full' : v ? null : 'none', x ? [h('p.more-cap', `${v}% in all${v > 100 ? ', and 100% is enough' : ''}.`), fromList(x.parts, y => sign2(y.v))] : h('p.dim.small', 'Nothing on this build gives it.')); });
  return [h('h3.sub', 'In battle'), h('div.bld-res', rows),
    h('h3.sub', 'Killers'), kills.length ? h('div.bld-res', kills) : h('p.dim.small', 'No killer on this build.'),
    h('h3.sub', 'Status ailment resistance'), h('div.bld-res', ail),
    h('p.dim.small.more-why', 'Counts what lasts: the unit, its equipment, enhancements, materia, esper and vision card. Buffs used in battle come on top.')];
}

/* ---------- the stats panel: totals by source, then where every point comes from ---------- */
function statsPanel(r, { compact }) {
  const cols = [['unit', 'Unit'], ['passive', 'Passives'], ['equip', 'Gear'], ['extra', 'Esper, VC'], ['total', 'Total']];
  const val = (s, k) => k === 'unit' ? s.base + s.pot + s.door + s.ex : k === 'passive' ? s.passive + s.flat : k === 'equip' ? s.gear + s.boost : k === 'extra' ? s.esper + s.vc : s.total;
  const cell = (v, k) => h(k === 'total' ? 'td.best' : 'td', { class: v < 0 ? 'neg' : null }, k === 'total' || k === 'unit' ? fmt.num(v) : v ? sign(v) : '–');
  const table = h('div.tbl-wrap', h('table.tbl.mu-stats.bld-tbl', h('caption.sr', 'Stats by source'),
    h('thead', h('tr', h('th', { scope: 'col' }, 'Stat'), cols.map(([, t]) => h('th', { scope: 'col' }, t)))),
    h('tbody', STATS.map(k => h('tr', h('th', { scope: 'row' }, k), cols.map(([c]) => cell(val(r.stats[k], c), c)))))));
  // a bar per stat, one colour per source, so where a total comes from shows at a glance
  const bars = h('div.bld-bars', STATS.map(k => {
    const s = r.stats[k], parts = [['unit', val(s, 'unit')], ['passive', s.passive + s.flat], ['gear', s.gear], ['boost', s.boost], ['esper', s.esper], ['vc', s.vc]].filter(([, v]) => v > 0);
    const tot = parts.reduce((n, [, v]) => n + v, 0) || 1;
    return h('div.bld-bar', h('span.bld-bar-k', k), h('span.bld-bar-t', { role: 'img', 'aria-label': `${k}: ${parts.map(([p, v]) => `${KIND[p === 'unit' ? 'base' : p]} ${fmt.num(v)}`).join(', ')}` },
      parts.map(([p, v]) => h('span', { 'data-k': p, style: { width: `${(v / tot) * 100}%` } }))));
  }));
  const legend = h('p.bld-legend', [['unit', 'Unit (base, pots, doors, EX)'], ['passive', 'Passives'], ['gear', 'Equipment'], ['boost', 'Equipment boost'], ['esper', 'Esper'], ['vc', 'Vision card']].map(([k, t]) => h('span', h('i', { 'data-k': k }), t)));
  // every source of every stat
  const detail = h('div.bld-detail', STATS.map(k => {
    const s = r.stats[k];
    return h('details.bld-d', h('summary', h('b', k), h('span', fmt.num(s.total))),
      h('ul.bld-parts', s.parts.map(p => h('li', { 'data-k': p.kind === 'pot' || p.kind === 'door' || p.kind === 'ex' ? 'base' : p.kind },
        h('i', { 'aria-hidden': 'true' }),
        h('span.bld-src', p.src, h('span.dim', ` · ${p.kind === 'passive' || p.kind === 'boost' || p.kind === 'flat' ? `${KIND[p.kind]}${p.from ? ` (${{ unit: 'the unit', gear: 'equipment', materia: 'materia', esper: 'the esper\'s board', vc: 'the vision card', enh: 'weapon enhancement' }[p.from]})` : ''}` : KIND[p.kind]}${p.pct != null ? ` ${p.pct > 0 ? '+' : ''}${p.pct}%` : ''}`)),
        h('b', { class: p.v < 0 ? 'neg' : null }, sign(p.v))))),
      k === 'ATK' || k === 'MAG' ? null : null);
  }));

  const els = G.cfg.elements.map(e => e.label);
  const res = h('div.bld-res', els.map(el => {
    const x = r.res[el];
    const v = x?.total || 0;
    return h('details.bld-el', { 'data-el': el.toLowerCase() }, h('summary', G.cfg.elements.find(e => e.label === el)?.icon ? img(G.cfg.elements.find(e => e.label === el).icon, '', { w: 20, h: 20 }) : null,
      h('span', el), h('b', { class: v < 0 ? 'neg' : v > 0 ? 'pos' : null }, `${v > 0 ? '+' : ''}${v}%`)),
    x ? h('ul.bld-parts', x.parts.map(p => h('li', h('span.bld-src', p.src), h('b', { class: p.v < 0 ? 'neg' : null }, `${p.v > 0 ? '+' : ''}${p.v}%`)))) : h('p.dim.small', 'Nothing changes it.'));
  }));
  return [
    compact ? null : h('p.dim.small.bld-lv', `At level ${r.lv}`),
    table, bars, legend,
    capsPanel(r), morePanel(r),
    h('h3.sub', 'Where every point comes from'), detail,
    h('h3.sub', 'Elemental resistance'), res,
    r.notCounted.length ? h('details.bld-nc', h('summary', `${r.notCounted.length} passive${r.notCounted.length > 1 ? 's' : ''} not counted (they depend on the battle)`),
      h('ul', r.notCounted.map(x => h('li', h('b', x.src), ': ', x.text)))) : null,
    compact ? null : h('details.bld-nc', h('summary', 'How this is worked out'), h('div.bld-why', h('p', `At level ${r.lv}. Totals add the unit's own stats (base, pots, doors, EX), its passives (the unit's skills, its equipment and its materia; percentages count on the unit's own stats, up to +${PASSIVE_CAP}%, or +${PASSIVE_CAP_PLUS}% for an NV+ unit), its equipment, the equipment boosts of Doublehand-type passives, its esper (1% of the esper's stats, plus its board) and its vision card. A minus shows in red.`), h('p', 'Stats between level 1 and the top level are estimated on a straight line (the game\'s curve isn\'t in the data). Passives that depend on the battle (HP below a level, a number of turns) are listed, not counted. The limits are the ones the FFBE Wiki lists (Effect Stacking): passives 400% and equipment boosts 400% a stat, LB fill rate 1000%, LB damage 300%, killers 300%, LB gauge 12 a turn.'))),
  ];
}
const statLine = g => { const s = STATS.map((k, i) => (g[i] ? `${k} ${g[i] > 0 ? '+' : ''}${g[i]}` : null)).filter(Boolean).join(' · '); return s || null; };
function numIn(v, min, max, onSet, label) {
  const i = h('input.bxu-lv-in', { type: 'number', inputmode: 'numeric', min, max, value: v, 'aria-label': label });
  i.addEventListener('change', () => onSet(Math.min(max, Math.max(min, Math.round(+i.value) || min))));
  return i;
}
// a one-line text pop-up (renaming a build); resolves to the text, or null
// max: the longest name; a given name that is longer raises it (an input over its limit takes no typing and can't be sent:
// event titles go up to 57 letters, 2026-12-13). Save waits for at least one letter
export function askText(title, value, placeholder, max = 40) {
  return new Promise(done => {
    const input = h('input.search-in.local', { type: 'text', value, placeholder, maxlength: Math.max(max, String(value || '').length), 'aria-label': title });
    const yes = h('button.btn.sm.gold', { value: 'yes' }, 'Save'), check = () => { yes.disabled = !input.value.trim(); };
    input.addEventListener('input', check); check();
    let out = null;
    const dlg = h('dialog.dlg', { 'aria-label': title }, h('form.dlg-in', { method: 'dialog', onsubmit() { out = input.value.trim() || null; } },
      h('h2.dlg-t', title), input,
      h('div.dlg-b', h('button.btn.sm', { value: 'no', type: 'button', onclick() { dlg.close(); } }, 'Cancel'), yes)));
    dlg.addEventListener('close', () => { done(out); dlg.remove(); });
    document.body.append(dlg);
    dlg.showModal();
    input.focus(); input.select();
  });
}

/* =========================================================
   Pickers. Every item in the game is listed: what the save holds is marked Owned (and "Only what I own" narrows to
   it); anything else shows how it is got, with a link to its page. Resolve to an id, '' to empty, undefined to cancel.
   ========================================================= */
// RULES: data/party-rules.json, loaded by the page before any picker opens. Not known (null) counts as allowed, and is said so
let RULES = null;
export const gearRules = () => rulesData().then(d => (RULES = d));
export const canWear = (g, u) => reqOk(RULES, g?.[7] ?? g?.[1] ?? '', u) !== false;
const madeFor = (g, u) => { const req = g?.[7] ?? g?.[1] ?? ''; return req.startsWith('u:') && canWear(g, u); };
const unsure = (g, u) => reqOk(RULES, g?.[7] ?? g?.[1] ?? '', u) === null;
const capLine = outBy => (outBy ? h('p.dlg-x.dim.small', `Only what was out by ${fmt.date(outBy.date)} (${outBy.server === 'JP' ? 'Japan' : 'Global'}).`) : null);
function pickItem({ kind, title, hint, types, u, current, owned, gear, items, outBy }) {
  return new Promise(done => {
    const G2 = kind === 'equip' ? gear?.e || {} : gear?.m || {};
    const have = kind === 'equip' ? owned?.e : owned?.m;
    const all = Object.entries(items?.rows || {}).filter(([k, r]) => r[1] === kind && (!types || types.includes(r[3])))
      .map(([k, r]) => ({ id: k.slice(1), key: k, name: r[0], type: r[3], icon: r[4], server: r[5], rarity: r[6], g: G2[k.slice(1)] }))
      .filter(x => canWear(x.g, u) && (!outBy || outBy.item(kind === 'equip' ? 'e' : 'm', x.id)));
    let only = false, sort = kind === 'equip' ? 'best' : 'rarity';
    const listEl = h('ul.bxu-plist', { role: 'listbox', 'aria-label': title });
    const q = h('input.search-in.local', { type: 'search', placeholder: `Search ${fmt.num(all.length)} ${kind === 'materia' ? 'materia' : 'items'}`, 'aria-label': 'Search', autocomplete: 'off' });
    const sortSel = kind === 'equip' ? h('select.sel', { 'aria-label': 'Sort', onchange(e) { sort = e.target.value; draw(); } },
      [['best', 'Made for this unit, then rarity'], ['ATK', 'ATK'], ['MAG', 'MAG'], ['DEF', 'DEF'], ['SPR', 'SPR'], ['HP', 'HP'], ['MP', 'MP'], ['name', 'Name A–Z']].map(([v, t]) => h('option', { value: v }, t))) : null;
    const onlyBtn = have ? h('button.chip', { type: 'button', 'aria-pressed': 'false', onclick() { only = !only; this.setAttribute('aria-pressed', String(only)); draw(); } }, 'Only what I own') : null;
    let result;
    const dlg = h('dialog.dlg.bxu-picker', { 'aria-label': title },
      h('div.dlg-in', h('h2.dlg-t', title), hint ? h('p.dlg-x.dim.small', hint) : null, capLine(outBy),
        types && !types.length ? h('p.dlg-x', `${u.name} can't equip anything in this slot.`) : [q, h('div.bld-ptools', sortSel, onlyBtn)],
        listEl,
        h('div.dlg-b', current ? h('button.btn.sm', { type: 'button', onclick() { result = ''; dlg.close(); } }, 'Empty slot') : null,
          h('button.btn.sm', { type: 'button', onclick() { dlg.close(); } }, 'Cancel'))));
    const IDX = { HP: 0, MP: 1, ATK: 2, DEF: 3, MAG: 4, SPR: 5 };
    let drawN = 0;
    const draw = async () => {
      const me = ++drawN, s = q.value.trim().toLowerCase();
      let hits = all.filter(r => (!only || have?.has(r.id)) && (!s || both(r.name).includes(s) || r.type.toLowerCase().includes(s) || (r.g?.[kind === 'equip' ? 8 : 2] || '').toLowerCase().includes(s)));
      hits.sort(sort === 'name' ? (a, b) => cmp(a.name, b.name)
        : IDX[sort] != null ? (a, b) => (b.g?.[IDX[sort]] || 0) - (a.g?.[IDX[sort]] || 0) || cmp(a.name, b.name)
          : (a, b) => (madeFor(b.g, u) - madeFor(a.g, u)) || ((have?.has(b.id) ? 1 : 0) - (have?.has(a.id) ? 1 : 0)) || (b.rarity || 0) - (a.rarity || 0) || cmp(a.name, b.name));
      hits = hits.slice(0, 80);
      const its = await Promise.all(hits.filter(r => !have?.has(r.id)).slice(0, 30).map(r => load('data/items/' + r.key + '.json').then(d => [r.key, d]).catch(() => [r.key, null])));
      if (me !== drawN) return; // typed on meanwhile: the later search is the one to show
      const files = new Map(its);
      listEl.replaceChildren(...(hits.length ? hits.map(r => {
        const mine = have?.has(r.id), gl = r.g;
        const stats = kind === 'equip' && gl ? statLine(gl) : null, eff = gl?.[kind === 'equip' ? 8 : 2];
        const getLine = !mine && files.get(r.key)?.get ? waysLine(files.get(r.key).get) : null;
        return h('li.bld-opt',
          h('button.bxu-opt', { type: 'button', role: 'option', 'aria-selected': String(r.id === current), onclick() { result = r.id; dlg.close(); } },
            r.icon ? img(r.icon, '', { w: 28, h: 28 }) : h('span.bxu-empty', { 'aria-hidden': 'true' }),
            h('span.bxu-on', nm(r.name), madeFor(gl, u) ? h('span.pill', { 'data-tone': 'gold' }, `Made for ${u.name}`) : null, gl && unsure(gl, u) ? h('span.pill', { 'data-tone': 'steel' }, 'Some units only') : null),
            h('span.dim.small', [kind === 'equip' ? r.type : gl?.[0] ? 'Unique' : null, stats, eff, r.server === 'JP' ? 'Japan only' : null].filter(Boolean).join(' · '))),
          h('span.bld-own', mine ? h('span.pill', { 'data-tone': 'green' }, `Owned${(kind === 'equip' ? owned.e : owned.m) && have ? '' : ''}`)
            : h('a.bld-how', { href: `#/item/${r.key}`, onclick() { result = undefined; dlg.close(); }, title: getLine ? `How to get: ${getLine}` : 'How to get' }, h('span', 'How to get'), getLine ? h('span.dim.small', getLine) : null)));
      }) : [h('li.dim', only ? 'You own nothing that matches. Switch off "Only what I own" to see everything.' : 'Nothing matches.')]));
    };
    onInput(q, draw, 140);
    dlg.addEventListener('close', () => { done(result); dlg.remove(); });
    document.body.append(dlg);
    draw();
    dlg.showModal();
    if (matchMedia('(min-width: 700px)').matches) q.focus();
  });
}
// weapon enhancements: up to three for one weapon, by group. Resolves to the list of ids, or undefined to cancel
function pickEnh({ weapon, id, on, ENH }) {
  return new Promise(done => {
    const all = ENH.forWeapon(id, weapon.type), pick = [...on]; let result;
    const GROUPS = [['unique', `Only on ${weapon.name}`], ['rare', 'Rare abilities for this weapon'], ['common', 'Common abilities']];
    const q = h('input.search-in.local', { type: 'search', placeholder: 'Search: ATK, LB gauge, evasion…', 'aria-label': 'Search enhancements', autocomplete: 'off' });
    const chosen = h('div.enh-on', { role: 'status' }), listEl = h('div.enh-list');
    const toggle = e => { const i = pick.indexOf(e.id); if (i >= 0) pick.splice(i, 1); else if (pick.length < ENH.slots) pick.push(e.id); draw(); };
    const draw = () => {
      put(chosen, h('span.enh-n', `${pick.length} of ${ENH.slots} chosen`), pick.map(x => ENH.byId.get(x)).filter(Boolean).map(e => h('button.chip.sm', { type: 'button', 'data-tier': e.tier, 'aria-label': `Remove ${e.name}`, onclick() { toggle(e); } }, nm(e.name), ' ×')));
      const s = q.value.trim().toLowerCase(), hit = all.filter(e => !s || both(e.name).includes(s) || e.fx.some(t => both(t).includes(s))), full = pick.length >= ENH.slots;
      put(listEl, GROUPS.map(([t, label]) => { const l = hit.filter(e => e.tier === t); return l.length ? h('section', h('h3.sub', label), h('ul.enh-l', l.map(e => h('li', h('button.enh-i', { type: 'button', 'aria-pressed': String(pick.includes(e.id)), 'data-tier': e.tier, disabled: (full && !pick.includes(e.id)) || null, onclick() { toggle(e); } },
        h('b', nm(e.name)), h('span.dim.small', e.fx.map((x, i) => [i ? h('br') : null, x]))))))) : null; }),
        hit.length ? null : h('p.dim', 'Nothing matches.'));
    };
    const dlg = h('dialog.dlg.bxu-picker.enh-dlg', { 'aria-label': `Enhancements for ${weapon.name}` }, h('div.dlg-in', h('h2.dlg-t', 'Enhancements for ', h('span', nm(weapon.name))),
      h('p.dlg-x.dim.small', 'From Steel Castle Melfikya and the other equipment enhancement events. A weapon holds three different abilities; they belong to this weapon in this build.'),
      chosen, q, listEl,
      h('div.dlg-b', on.length ? h('button.btn.sm', { type: 'button', onclick() { result = []; dlg.close(); } }, 'Remove all') : null, h('button.btn.sm', { type: 'button', onclick() { dlg.close(); } }, 'Cancel'), h('button.btn.sm.gold', { type: 'button', onclick() { result = pick; dlg.close(); } }, 'Done'))));
    onInput(q, draw, 120);
    dlg.addEventListener('close', () => { done(result); dlg.remove(); });
    document.body.append(dlg); draw(); dlg.showModal();
  });
}
// espers and vision cards: the index's rows, owned first
function pickOther({ kind, title, idx, owned, current, outBy }) {
  return new Promise(done => {
    const mineSet = kind === 'esper' ? new Set(owned?.espers?.keys() || []) : owned?.vcs || null;
    const all = rows(idx).filter(r => r.server !== 'EO' || isOffline()).filter(r => !outBy || (kind === 'esper' ? outBy.esper(r.id) : outBy.vc(r.id))).map(r => ({ id: r.id, name: r.name, icon: kind === 'esper' ? r.thumb : r.icon, server: r.server, extra: kind === 'esper' ? `★${r.ranks} · ${r.role || ''}` : r.top || '' }))
      .sort((a, b) => ((mineSet?.has(b.id) ? 1 : 0) - (mineSet?.has(a.id) ? 1 : 0)) || cmp(a.name, b.name));
    const listEl = h('ul.bxu-plist', { role: 'listbox', 'aria-label': title });
    const q = h('input.search-in.local', { type: 'search', placeholder: `Search ${fmt.num(all.length)} ${kind === 'esper' ? 'espers' : 'vision cards'}`, 'aria-label': 'Search', autocomplete: 'off' });
    let result;
    const dlg = h('dialog.dlg.bxu-picker', { 'aria-label': title },
      h('div.dlg-in', h('h2.dlg-t', title), capLine(outBy), q, listEl,
        h('div.dlg-b', current ? h('button.btn.sm', { type: 'button', onclick() { result = ''; dlg.close(); } }, 'Empty slot') : null,
          h('button.btn.sm', { type: 'button', onclick() { dlg.close(); } }, 'Cancel'))));
    const draw = () => {
      const s = q.value.trim().toLowerCase();
      const hits = all.filter(r => !s || both(r.name).includes(s) || r.extra.toLowerCase().includes(s)).slice(0, 80);
      listEl.replaceChildren(...(hits.length ? hits.map(r => {
        const mine = mineSet?.has(r.id), o = kind === 'esper' ? owned?.espers?.get(r.id) : null;
        return h('li.bld-opt',
          h('button.bxu-opt', { type: 'button', role: 'option', 'aria-selected': String(r.id === current), onclick() { result = r.id; dlg.close(); } },
            r.icon ? img(r.icon, '', { w: 28, h: 28 }) : h('span.bxu-empty', { 'aria-hidden': 'true' }),
            h('span.bxu-on', nm(r.name)), h('span.dim.small', [r.extra, r.server === 'JP' ? 'Japan only' : null].filter(Boolean).join(' · '))),
          h('span.bld-own', mine ? h('span.pill', { 'data-tone': 'green' }, o ? `Owned ★${o.rank} Lv ${o.level}` : 'Owned')
            : h('a.bld-how', { href: kind === 'esper' ? `#/esper/${r.id}` : `#/vc/${r.id}`, onclick() { result = undefined; dlg.close(); } }, h('span', 'How to get'))));
      }) : [h('li.dim', 'Nothing matches.')]));
    };
    onInput(q, draw);
    dlg.addEventListener('close', () => { done(result); dlg.remove(); });
    document.body.append(dlg);
    draw();
    dlg.showModal();
    if (matchMedia('(min-width: 700px)').matches) q.focus();
  });
}
