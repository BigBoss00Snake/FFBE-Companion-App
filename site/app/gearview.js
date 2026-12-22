// gearview.js: the gear auto-picker in the Team Builder (owner, 2026-12-17): the best equipment, materia, esper and vision card
// for each party member's job, from what you own or from everything in the game, and where to get what you don't own.
// The search is gearpick.js; a result is an ordinary build named "Auto-pick" beside the unit's own, which stay as they are.
import { G, load, h, img, fmt, put, STATS, unitFile } from './core.js';
import { compute, loadBuild, unitLines, unitCats, passiveCap } from './stats.js';
import { readFx } from './fx.js';
import { readPool, bestGear, toBuild, evalGear, leftHandWhy, JOBS } from './gearpick.js';
import { nodesOn, boardGives, esperStat } from './esperboard.js';
import { ownedCounts } from './copies.js';
import { isOffline } from './offline.js';
import { dmgOf } from './teamscore.js';
import { reqOk } from './partyrules.js';
import { nm } from './i18n.js';

export { JOBS };
export const BUILD = 'Auto-pick';

/* ---------- what there is to choose from ---------- */
let baseP;
const base = () => (baseP ??= Promise.all(['gear-fx', 'gear', 'items', 'visioncards', 'espers'].map(f => load(`data/${f}.json`))).then(async ([fx, gear, items, vcs, es]) => {
  const files = (await Promise.all(Object.keys(es.rows).map(id => load(`data/espers/${id}.json`).catch(() => null)))).filter(Boolean);
  const sv = vcs.fields.indexOf('server'), eoVc = new Set(Object.keys(vcs.rows).filter(id => vcs.rows[id][sv] === 'EO')); // cards only Exvius Offline has
  return { pool: readPool({ fx, gear, items, vcs, espers: [] }), files, eoVc };
}));
function esperPiece(d, r, lv, board) {
  const R = d.ranks[r - 1], nodes = nodesOn(d, board, r), gives = boardGives(nodes);
  return { k: 's', id: String(d.id), at: 'es', type: 'Esper', name: d.name, r, lv, board, how: 4, el: [], st: ['HP', 'MP', 'ATK', 'DEF', 'MAG', 'SPR'].map(k => esperStat(R, k, Math.min(R.levels || 1, lv || R.levels || 1)) + (gives.stats[k] || 0)),
    fx: nodes.filter(n => n.kind === 'passive').flatMap(n => n.skill?.effects || []).map(readFx).filter(Boolean) };
}
// mode 'own' | 'all'; cap: release.js capAt (only what was out that day); banVc: vision cards the quest bars
async function poolOf(mode, { cap = null, banVc = [] } = {}) {
  const B = await base(), own = ownedCounts(), bar = new Set(banVc), off = isOffline();
  const known = x => (off ? x.how & 11 : x.how); // with a way to get it on this side: a trust reward, or a source in the offline app
  const mine = k => x => (own?.[k].get(x.id) || 0) > 0;
  const take = (l, k) => l.filter(x => (mode === 'own' ? mine(k)(x) : known(x) || (k === 'v' && x.how) || mine(k)(x)) && (!cap || (k === 'v' ? cap.vc(x.id) : cap.item(k, x.id))) && !(k === 'v' && (bar.has(x.id) || (!off && B.eoVc.has(x.id)))));
  const es = B.files.map(d => {
    const o = own?.es.get(String(d.id)), most = Math.min(d.ranks?.length || 0, cap ? cap.esper(String(d.id)) : 9);
    if (mode === 'own') return o && most ? esperPiece(d, Math.min(most, o.rank || 1), o.rank <= most ? o.level : null, o.board ? 'save' : undefined) : null;
    return most ? esperPiece(d, most, null, true) : null;
  }).filter(Boolean);
  // how many there are: what the save holds; in "everything", a Trust Master reward or a vision card can be earned again and again, other pieces count once
  const count = x => (x.k === 's' ? 1 : mode === 'own' ? own?.[x.k].get(x.id) || 0 : Math.max(own?.[x.k].get(x.id) || 0, x.k === 'v' || x.how & 1 ? 9 : 1));
  return { e: take(B.pool.e, 'e'), m: take(B.pool.m, 'm'), v: take(B.pool.v, 'v'), s: es, count, own };
}

/* ---------- the job a member's gear is for ---------- */
export function jobOf(m, c) {
  const r = String(m.u.role || ''), v = dmgOf(m, c), side = dmgOf({ ...m, p: { ...m.p, powM: 0 } }, c) >= dmgOf({ ...m, p: { ...m.p, powP: 0 } }, c) ? 'P' : 'M';
  if (/tank/i.test(r)) return /magic/i.test(r) ? 'W' : 'T';
  if (/healer/i.test(r)) return 'H';
  if (/attacker/i.test(r) || v >= 70) return side;
  if ((m.p.lv.ptank || 0) >= 3) return 'T';
  if ((m.p.lv.mtank || 0) >= 3) return 'W';
  return 'S';
}

/* ---------- picking for the party ---------- */
/**
 * members: [member] (team.js), opt: { mode, cap, rule, ctx, ev: the fight { res, els, races }, copyOf(m, u), onStep(i, n) }
 * Damage dealers choose first, then tanks, healers and support, and a piece one member wears is gone for the next.
 * -> Map member -> { build, job } ; members without a unit file are left out
 */
export async function pickGear(members, opt) {
  const P = await poolOf(opt.mode, { cap: opt.cap, banVc: opt.rule?.banVc }), gear = await load('data/gear.json'), { canWear, levelCap, formOf, gearRules } = await import('./boxunit.js'), RU = await gearRules();
  const cats = await unitCats(), upMap = (await load('data/save-map.json').catch(() => null))?.up || null, used = new Map(), out = new Map();
  const left = x => P.count(x) - (used.get(x.k + x.id) || 0);
  const FIRST = { P: 0, M: 0, T: 1, W: 1, H: 2, S: 3 };
  const imp = {}; for (const m of [...members, ...(opt.friend ? [opt.friend] : [])]) for (const [e, p] of Object.entries(m.p.imp)) imp[e] = Math.max(imp[e] || 0, p);
  const jobs = new Map(members.map(m => [m, m.job || jobOf(m, opt.ctx)]));
  const queue = [...members].sort((a, b) => FIRST[jobs.get(a)] - FIRST[jobs.get(b)] || dmgOf(b, opt.ctx) - dmgOf(a, opt.ctx));
  for (const [i, m] of queue.entries()) {
    opt.onStep?.(i, queue.length, m);
    await new Promise(r => setTimeout(r)); // the page stays alive between units
    const u = await load(unitFile(m.id)); if (!u) continue;
    const copy = opt.copyOf(m, u), f = formOf(u, copy), capL = levelCap(copy.f), job = jobs.get(m), can = new Set(u.equip || []);
    const bare = compute({ u, f, copy, build: {}, cap: capL, items: new Map(), upMap });
    const notes = await load(`data/team/${m.id}.json`).catch(() => null), note = notes && notes[Object.keys(notes).find(k => k.split(' ').includes(m.tier))];
    const U = { u, cap: passiveCap(copy.f), may: r => reqOk(RU, r, u), cats: cats(m.id), job, shields: [...can].some(t => /shield/i.test(t)), B: STATS.map(k => { const s = bare.stats[k]; return s.base + s.pot + s.door + s.ex; }), fx: unitLines(u, copy, capL, upMap).map(l => readFx(l.t)).filter(Boolean),
      dw2: !/^LB /.test((job === 'M' ? note?.mdps : note?.pdps) || ''), els: job === 'M' ? m.p.elsM : m.p.elsP, imp, boss: opt.ev, res: Object.fromEntries(Object.entries(bare.res).map(([e, x]) => [e.toLowerCase(), x.parts.filter(p => p.kind === 'base').reduce((n, p) => n + p.v, 0)])) };
    const wear = P.e.filter(x => can.has(x.type) && canWear(gear.e[x.id], u)), by = k => wear.filter(x => x.at === k);
    const lists = { weapon: by('weapon'), shield: by('shield'), head: by('head'), body: by('body'), acc: by('acc'), mat: P.m.filter(x => canWear(gear.m[x.id], u)), vc: P.v, es: P.s };
    const r = await bestGear(U, lists, left, f?.slots || 0);
    const hand = leftHandWhy(U, r.sel, lists, left, opt.mode === 'own'), build = toBuild(r.sel, job, BUILD);
    if (hand) build.hand = hand;
    for (const x of r.sel) if (x) used.set(x.k + x.id, (used.get(x.k + x.id) || 0) + 1);
    out.set(m, { build, job, sel: r.sel, U });
  }
  return out;
}
// the fight's numbers as the search wants them, from a Team Builder event group
export function fightOf(g) {
  const res = {}, n = {}, els = new Set(), races = new Set();
  for (const b of g?.bosses || []) {
    for (const [e, v] of Object.entries(b.res || {})) { res[e] = (res[e] || 0) + (v === 'null' ? 100 : v); n[e] = (n[e] || 0) + 1; }
    for (const e of Object.keys(b.abil?.els || {})) els.add(e);
    for (const r of b.races || []) races.add(r);
  }
  for (const e of Object.keys(res)) res[e] /= Math.max(n[e], (g.bosses || []).length);
  return { res, els: [...els], races: [...races] };
}
export { evalGear };

/* ---------- where to get a piece: the first one or two ways, on the side the reader is on ---------- */
const slug = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const CJK = /[぀-ヿ㐀-鿿]/;
export async function waysTo(k, id) { // -> [{ t: words, href }]
  const out = [], add = (t, href) => { if (t && out.length < 3 && !out.some(x => x.t === t)) out.push({ t, href }); };
  if (k === 's') { const d = await load(`data/espers/${id}.json`); add(d?.location ? `Esper: ${[].concat(d.location).join(', ')}` : 'Its page says how to earn it', `#/esper/${id}`); return out; }
  if (k === 'v') {
    const d = await load(`data/visioncards/${id}.json`);
    for (const g of d?.get || []) add(g.kind === 'shop' ? `${g.shopName}${g.price ? ` (${fmt.num(g.price)})` : ''}` : g.kind === 'awaken' ? `Awaken ${g.unit}` : g.kind === 'quest' ? `Quest: ${g.quest}` : null, g.shop ? `#/shop/${g.shop}` : g.uid ? `#/unit/${g.uid}` : `#/vc/${id}`);
    if (d?.acquisition) if (!out.length) add(`Comes from: ${d.acquisition}`, `#/vc/${id}`);
    return out;
  }
  const key = k + id, [d, eo] = await Promise.all([load(`data/items/${key}.json`), isOffline() ? load('data/offline/item-sources.json') : null]), g = d?.get || {};
  for (const t of g.trust || []) add(`${t.kind} of ${t.unit}`, `#/unit/${t.uid}`);
  const s = eo?.[key];
  if (s) {
    for (const x of s.shops || []) add(`${x.shop && !CJK.test(x.shop) ? x.shop : 'Offline shop'}: ${fmt.num(x.price)} ${x.currencyName || 'Lapis'}`, x.shop ? `#/shop/eo-${slug(x.shop)}` : `#/item/${key}`);
    for (const x of s.bundles || []) add(`Bundle "${x.bundle}": ${fmt.num(x.price)} ${x.currency}`, '#/shops');
    for (const [kind, t, cost] of s.more || []) add(`${kind}: ${t}${cost ? ` (${cost})` : ''}`, `#/item/${key}`);
    if (s.banners?.length) add(`Summon: ${s.banners.length} banner${s.banners.length > 1 ? 's' : ''}`, `#/item/${key}`);
  }
  if (!isOffline() || !out.length) {
    for (const x of g.exchange || []) add(`${x.shopName} (${fmt.num(x.price)})`, `#/shop/${x.shop}`);
    for (const x of g.recipes || []) add(`Craft it${x.bookName ? ` (${x.bookName.replace(/^Recipe: /, 'recipe: ')})` : ''}`, `#/item/${key}`);
    for (const x of g.missions || []) add(`${x.how || 'Quest reward'}: ${x.quest}`, `#/item/${key}`);
    for (const x of g.events || []) add(`Event: ${x.title}`, `#/event/${x.ev}`);
    for (const x of g.wiki || []) if (!/trust master/i.test(x.group)) add(x.group === 'Other' ? x.lines[0] : `${x.group}: ${x.lines[0]}`, `#/item/${key}`);
  }
  return out;
}

/* ---------- the panel under the party: what each member was given, and what is still to get ---------- */
// does a build have anything on: equipment, materia, an esper or a vision card (either Brave Shift set)
export const wears = b => !!b && (Object.keys({ ...b.eq, ...b.seq }).length > 0 || [...(b.mat || []), ...(b.smat || [])].some(Boolean) || !!b.es?.id || !!b.vc);
export const hasGear = m => !!m?.builds?.[m.b || 0]?.job;
const SLOTS = [['1', 'Right hand'], ['2', 'Left hand'], ['3', 'Head'], ['4', 'Body'], ['5', 'Accessory'], ['6', 'Accessory']];
// list: [{ m, i }]; on: { job(m, job), open(i), bare(m) (take everything off), stats(m) -> totals }
export async function gearPanel(list, on) {
  const [items, vcs, es, gear] = await Promise.all(['items', 'visioncards', 'espers', 'gear'].map(f => load(`data/${f}.json`))), own = ownedCounts();
  const miss = new Map(); // what isn't owned, over the whole party
  const asked = new Map(); // two members choosing one piece of which there is one
  const piece = (m, k, id, label) => {
    const r = k === 'v' ? vcs.rows[id] : k === 's' ? es.rows[id] : items.rows[k + id], n = own ? (k === 's' ? (own.es.has(String(id)) ? 1 : 0) : own[k].get(String(id)) || 0) : null;
    const nth = (asked.get(k + id) || 0) + 1; asked.set(k + id, nth);
    const have = n != null && nth <= n, icon = k === 'v' || k === 's' ? r?.[2] : r?.[4], href = `#/${k === 'v' ? 'vc' : k === 's' ? 'esper' : 'item'}/${k === 'e' || k === 'm' ? k : ''}${id}`;
    const on1 = have ? (own.on.get(k + id) || []) : [], elsewhere = on1.length >= n && on1.length && !on1.some(o => `s:${o.iid}` === m.ck) ? on1[0] : null;
    const st = k === 'e' ? STATS.map((s, j) => (gear.e[id]?.[j] ? `${s} +${gear.e[id][j]}` : null)).filter(Boolean).join(' · ') : k === 'm' ? gear.m[id]?.[2] : '';
    const where = h('span.gp-how');
    if (!have) { miss.set(k + id, (miss.get(k + id) || 0) + 1); waysTo(k, id).then(w => put(where, w.length ? [h('b', 'Get it: '), w.map((x, j) => [j ? ' · ' : '', h('a', { href: x.href }, x.t)])] : 'No way to get it is known.')); }
    return h('li.gp-i', { 'data-have': have ? '1' : own ? '0' : null }, icon ? img(icon, '', { w: 32, h: 32 }) : h('span.bxu-empty', { 'aria-hidden': 'true' }, '?'),
      h('span.gp-t', h('span.gp-s', label), h('a.gp-n', { href }, r?.[0] || `No. ${id}`), st ? h('span.gp-st', st) : null, where,
        elsewhere ? h('span.gp-how', 'Now worn by one of your other units: take it off there first.') : null),
      own ? h('span.gp-o', have ? 'Owned' : 'Not owned') : null);
  };
  const cards = await Promise.all(list.map(async ({ m, i }) => {
    const b = m.builds[m.b || 0], t = await on.stats(m), main = { P: ['ATK', 'HP'], M: ['MAG', 'HP'], T: ['HP', 'DEF'], W: ['HP', 'SPR'], H: ['SPR', 'HP'], S: ['HP', 'DEF'] }[b.job] || ['HP', 'ATK'];
    const rows = [...SLOTS.filter(([n]) => b.eq?.[n]).map(([n, l]) => ['e', b.eq[n], l]), ...(b.mat || []).filter(Boolean).map((id, j) => ['m', id, `Materia ${j + 1}`]), ...(b.es ? [['s', b.es.id, 'Esper']] : []), ...(b.vc ? [['v', b.vc, 'Vision card']] : [])];
    return h('article.gp', h('header.gp-h', img(m.u.icon, '', { w: 56, h: 38, cls: 'uic' }), h('div.gp-ht', h('b', nm(m.name)), t ? h('span.dim.small', main.map(k => `${k} ${fmt.num(t[k].total)}`).join(' · ')) : null),
        h('label.gp-job', h('span.sr', `Gear for ${m.name}: which job`), h('select', { onchange(e) { on.job(m, e.target.value); } }, Object.entries(JOBS).map(([k, l]) => h('option', { value: k, selected: k === b.job || null }, l))))),
      h('ul.gp-l', rows.flatMap(r => [piece(m, ...r), r[0] === 'e' && r[2] === 'Right hand' && !b.eq?.[2] && b.hand ? h('li.gp-i.gp-none', h('span.bxu-empty', { 'aria-hidden': 'true' }, '–'), h('span.gp-t', h('span.gp-s', 'Left hand'), h('span.gp-how', b.hand))) : null].filter(Boolean))),
      h('div.gp-acts', h('button.btn.sm', { type: 'button', onclick() { on.open(i); } }, 'Change it by hand'), h('button.btn.sm.ghost', { type: 'button', 'aria-label': `Remove ${m.name}'s equipment`, onclick() { on.bare(m); } }, 'Remove equipment')));
  }));
  const n = [...miss.values()].reduce((a, b) => a + b, 0);
  return h('div.gpwrap', h('p.gp-sum', own ? (n ? h('span', h('b', String(n)), ` piece${n > 1 ? 's' : ''} you don't own yet. Each says where to get it.`) : 'You own every piece here.') : 'Every piece says where to get it. Import your Exvius Offline save (My Box) to build from the gear you own.'), h('div.gps', cards));
}
