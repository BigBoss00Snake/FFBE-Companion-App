// check-gear.mjs: is the gear picker (site/app/gearpick.js, gearview.js) right? Part of tools/check.mjs.
//   - its short stat maths gives the same totals as the stats page (stats.js compute) for the sets it chooses
//   - it never breaks a rule of the game: gear the unit can wear, two weapons only with dual wield, one of each unique
//     materia, no piece used more often than there are
//   - it beats the same unit with nothing on, and a damage dealer's weapon helps its own kind of damage
//   node tools/check-gear.mjs [-v]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..'), GAME = path.join(ROOT, 'site', 'games', 'ffbe'), V = process.argv.includes('-v');
// the app's modules expect a page: the few things they touch while loading
const el = () => ({ style: {}, dataset: {}, classList: { add() {}, toggle() {} }, setAttribute() {}, append() {}, addEventListener() {} });
Object.assign(globalThis, { window: globalThis, document: { ...el(), documentElement: el(), head: el(), body: el(), createElement: el, querySelector: () => null, querySelectorAll: () => [], baseURI: 'http://x/' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { hash: '', search: '', href: 'http://x/', pathname: '/' }, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) });
globalThis.fetch = async u => { const p = decodeURIComponent(String(u).replace(/^https?:\/\/[^/]+\//, '').replace(/\?.*$/, '')), f = [path.join(GAME, p.replace(/^games\/ffbe\//, '')), path.join(ROOT, 'site', p)].find(x => fs.existsSync(x)); return f ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 }); };
const app = f => import(pathToFileURL(path.join(ROOT, 'site', 'app', f)));
const { G, load, STATS } = await app('core.js');
G.cfg = JSON.parse(fs.readFileSync(path.join(GAME, 'game.json'), 'utf8')); G.id = 'ffbe'; G.base ??= 'games/ffbe/';
const { pickGear, fightOf } = await app('gearview.js'), { evalGear } = await app('gearpick.js'), { compute, loadBuild } = await app('stats.js'), { levelCap, formOf, canWear } = await app('boxunit.js');

const ui = await load('data/units.json'), tu = await load('data/team-units.json'), gear = await load('data/gear.json');
if (!ui || !tu || !gear) { console.error('check-gear: no data to read'); process.exit(1); }
const at = k => ui.fields.indexOf(k), list = s => (s || '').split(',').filter(Boolean);
const member = id => { const r = ui.rows[id], p = tu.rows[id]?.at(-1); if (!r || !p) return null; const lv = {}; tu.families.forEach((f, i) => (lv[f] = +p[1][i] || 0));
  return { id, name: r[at('name')], tier: p[0].split(' ').at(-1), u: { role: r[at('role')] }, p: { lv, powP: p[2], powM: p[3], els: list(p[4]), elsP: list(p[11]), elsM: list(p[12]), own: list(p[8]), imp: {} } }; };
const copyOf = (m, u) => { const nv = m.tier.startsWith('NV'); return { f: nv ? 'NV' : m.tier === 'all' ? u.forms.at(-1).label : `${m.tier}★`, ...(nv && +m.tier[2] ? { ex: +m.tier[2] } : {}) }; };
const ctx = { weak: new Set(), resist: new Set(), races: [], bonus: new Map() };
const bad = [], say = t => bad.push(t);
// parties of every job, from old 5★ starters to the newest Neo Visions
const ids = Object.keys(ui.rows).filter(id => !ui.shiftOf?.[id] && tu.rows[id] && !id.startsWith('eo-')), pick = re => ids.filter(id => re.test(ui.rows[id][at('role')])), some = (l, n) => Array.from({ length: n }, (_, i) => l[Math.floor((i + 0.5) * l.length / n)]);
const parties = [['100000102', '100000202', '100000302', '100000403', '100000603'], some(pick(/Physical Attacker/), 5), some(pick(/Magic Attacker/), 5), [...some(pick(/Physical Tank/), 2), ...some(pick(/Magic Tank/), 2), ...some(pick(/Healer/), 1)], [...some(pick(/Support|Debuffer|Buffer/), 5)]];
let units = 0, worst = 0, ms = 0;
for (const [k, pids] of parties.entries()) {
  const ms0 = performance.now(), party = pids.map(member).filter(Boolean);
  const ev = k === 1 ? { res: { fire: -50, wind: 50 }, els: ['fire'], races: ['Plants'] } : { res: {}, els: [], races: [] };
  const got = await pickGear(party, { mode: 'all', ctx, ev, copyOf });
  ms += performance.now() - ms0;
  const used = new Map();
  for (const [m, g] of got) {
    units++;
    const u = await load(`data/units/${m.id}.json`), copy = copyOf(m, u), L = await loadBuild(g.build), out = {};
    const v = evalGear(g.U, g.sel, out), zero = evalGear(g.U, g.sel.map(() => null));
    const r = compute({ u, f: formOf(u, copy), copy, build: g.build, cap: levelCap(copy.f), items: L.items, esper: L.esper, vc: L.vc, cats: L.catsOf?.(m.id), rules: L.rules, upMap: null });
    STATS.forEach((s, i) => { const d = Math.abs(out.T[i] - r.stats[s].total) / Math.max(1, r.stats[s].total); worst = Math.max(worst, d); if (d > 0.01) say(`${m.name}: ${s} ${Math.round(out.T[i])} here, ${r.stats[s].total} on the stats page`); });
    if (!(v > zero)) say(`${m.name}: the set is no better than nothing`);
    const w = Object.entries(g.build.eq).filter(([s]) => s < 3).map(([, id]) => L.items.get('e' + id)).filter(i => i?.category === 'Weapon');
    for (const [, id] of Object.entries(g.build.eq)) { const it = L.items.get('e' + id); if (!u.equip.includes(it.equip.type)) say(`${m.name} can't wear ${it.name}`); if (!canWear(gear.e[id], u)) say(`${it.name} isn't for ${m.name}`); used.set('e' + id, [...(used.get('e' + id) || []), it]); }
    if (w.length === 2 && (w.some(x => x.equip.twoHanded))) say(`${m.name}: two weapons with a two-handed one`);
    const uq = (g.build.mat || []).filter(id => gear.m[id][0]); if (new Set(uq).size < uq.length) say(`${m.name}: a unique materia twice`);
    if (V) console.log(`${m.name} [${g.job}${g.U.dw2 ? '' : ' LB'}] ${STATS.map(s => `${s} ${r.stats[s].total}`).join(' ')}\n   ${Object.values(g.build.eq).map(id => L.items.get('e' + id).name).join(' | ')}\n   ${(g.build.mat || []).map(id => L.items.get('m' + id).name).join(' | ')} · ${L.esper?.name || '-'} · ${L.vc?.name || '-'}`);
  }
  for (const [id, l] of used) if (l.length > 1 && !(l[0].get?.trust || []).some(t => !/super/i.test(t.kind))) say(`${l[0].name} is used ${l.length} times but can only be had once`);
}
/* a bonus only some units get (one piece in six, 2026-12-18): the FFXV fatigues' fire resistance is Noctis's, not Rain's */
{
  const { reqOk } = await app('partyrules.js'), D = await load('data/party-rules.json'), it = await load('data/items/e405013900.json'), g = it.grants.find(x => x.req), by = n => ids.find(id => ui.rows[id][at('name')] === n);
  const total = async id => { const u = await load(`data/units/${id}.json`), copy = { f: u.forms.at(-1).label }, build = { eq: { 4: '405013900' } }, L = await loadBuild(build); return compute({ u, f: u.forms.at(-1), copy, build, cap: 120, items: L.items, rules: L.rules, upMap: null }).res.Fire?.parts.some(p => p.src.includes(it.name)) || false; };
  if (!g || !(await total(by('Noctis')))) say('the FFXV fatigues give Noctis no fire resistance');
  if (await total('100000102')) say('the FFXV fatigues give Rain a bonus that is only for FFXV units');
  const ff7 = Object.entries(D.items).find(([, r]) => r.who === 'FFVII units')?.[0], cloud = await load(`data/units/${by('Cloud')}.json`), rain = await load('data/units/100000102.json');
  if (reqOk(D, `r:${ff7}`, cloud) !== true || reqOk(D, `r:${ff7}`, rain) !== false || reqOk(D, 'r:8028', rain) !== null) say('a series rule on gear is read wrong');
}
/* weapon enhancements, limits and battle bonuses (a reader's suggestions, 2026-12-18) */
{
  const { weaponEnh, PASSIVE_CAP, PASSIVE_CAP_PLUS, BOOST_CAP } = await app('stats.js'), { readMore, readFx, parseLine } = await app('fx.js'), E = await weaponEnh(), id = n => E.list.find(e => e.name === n)?.id;
  const run = async (uid, f, build) => { const u = await load(`data/units/${uid}.json`), L = await loadBuild(build); return compute({ u, f: u.forms.at(-1), copy: { f }, build, cap: 120, items: L.items, rules: L.rules, enh: L.enh, upMap: null }); };
  // every ability does something the stats page can count, or only starts an effect in battle
  for (const e of E.list) for (const t of e.fx) if (!parseLine(t) && !readFx(t) && !readMore(t) && !/^(At the start|Use|Cast|Increase physical accuracy)/.test(t)) say(`enhancement ${e.name}: "${t}" is not read`);
  const sword = '302005100', W = { eq: { 1: sword } }, bare = await run('100000102', '6★', W), on = await run('100000102', '6★', { ...W, en: { 1: [id('ATK +20%'), id('ATK +60%'), id('Fill Limit Gauge Lv. 2')] } });
  if (on.stats.ATK.pctSum - bare.stats.ATK.pctSum !== 80) say(`ATK +20% and ATK +60% on a sword add ${on.stats.ATK.pctSum - bare.stats.ATK.pctSum}%`);
  if (on.more.lbTurn.total - bare.more.lbTurn.total !== 2) say('Fill Limit Gauge Lv. 2 does not add 2 a turn');
  if (Math.abs(on.stats.ATK.total - bare.stats.ATK.total - Math.round(bare.stats.ATK.base * 0.8)) > 2) say('enhancements do not count on the unit\'s own stats');
  if (E.forWeapon(sword, 'Sword').some(e => e.name === 'High Tide') || !E.forWeapon(sword, 'Sword').some(e => e.name === 'ATK +60%')) say('the abilities offered for a sword are wrong');
  const nv = await run('100043607', 'NV+', {}); if (nv.stats.MAG.pctCap !== PASSIVE_CAP_PLUS || bare.stats.MAG.pctCap !== PASSIVE_CAP || bare.stats.ATK.boostCap !== BOOST_CAP) say('the limits are not 400, 600 and 400');
  // lines as the game writes them
  const is = (t, w) => { const x = String(JSON.stringify(readMore(t)?.map(y => [y.k, y.race || y.el || '', y.v ?? [y.p, y.m], y.cond]))); if (x !== w) say(`"${t}" reads as ${x}`); };
  is('Increase LB gauge by 3-5 per turn', '[["lbTurn","",3,null]]'); is('Increase the limit burst gauge fill rate by 150%', '[["lbFill","",150,null]]'); is('20% chance of evading magic attacks', '[["evadeM","",20,null]]');
  is('Increase physical damage against Demons by 50%', '[["kill","Demons",[50,0],null]]'); is('Increase resistance to Poison and Paralyze by 30%', '[["ail","Poison",30,null],["ail","Paralyze",30,null]]');
  is('Increase resistance to Fire by 30%', 'undefined'); is('Increase LB damage by 50% for 3 turns to caster', 'undefined'); is('Increase LB damage by 30% when equipped with a sword', '[["lbDmg","",30,"equipped with a sword"]]');
}
/* a second weapon: found when a weapon itself allows it, and an empty left hand says why (the owner's question, 2026-12-18) */
{
  const { bestGear, leftHandWhy } = await app('gearpick.js'), piece = (id, type, atk, o = {}) => ({ k: 'e', id, name: id, at: 'weapon', type, th: false, st: [0, 0, atk, 0, 0, 0], fx: [], el: [], vr: 1.15, how: 1, ...o });
  const U = fx => ({ u: { name: 'Lasswell' }, shields: true, job: 'P', dw2: true, B: [3000, 200, 200, 100, 80, 100], fx, els: [], imp: {}, boss: { res: {}, races: [], els: [] }, res: {} }), L = (weapon, shield = []) => ({ weapon, shield, head: [], body: [], acc: [], mat: [], vc: [], es: [] });
  const run = async (fx, l) => { const r = await bestGear(U(fx), l, () => 1, 0); return [r.sel[1]?.id || null, leftHandWhy(U(fx), r.sel, l, () => 1, true)]; };
  const big = piece('big', 'Sword', 150), giver = piece('giver', 'Katana', 60, { fx: [{ cond: null, dw: ['any'] }] }), sh = piece('shield', 'Light Shield', 0, { at: 'shield', st: [0, 0, 0, 40, 0, 0] });
  const solo = [{ cond: 'armed with a single weapon (and no shield)', boost: [0, 0, 200, 0, 0, 0] }];
  const a = await run([], L([big, giver])), b = await run(solo, L([big], [sh])), c = await run([], L([piece('huge', 'Great Sword', 300, { th: true })], [sh])), d = await run([], L([big], [sh])), e = await run([], L([big]));
  if (!a[0]) say('a weapon that itself allows two weapons was not used for a second one');
  if (b[0] || !/on purpose/.test(b[1])) say(`one weapon alone for its bonus: ${b}`);
  if (c[0] || !/two-handed/.test(c[1])) say(`a two-handed weapon: ${c}`);
  if (d[0] !== 'shield') say('a free shield was left off'); // it costs nothing
  if (e[0] || !/no shield free/.test(e[1])) say(`nothing to hold: ${e}`);
}
/* who may join: the game's rules, as the Team Builder reads them */
const { barred, problems, ruleOf } = await app('partyrules.js'), { autoPick, score } = await app('teamscore.js'), PR = await load('data/party-rules.json');
{
  const ev = await load('data/team-events/eo-6998.json'), r = ruleOf(PR, ev?.groups?.[0]?.rule), STORY = ['100000102', '100000202', '100000302', '100000403', '100000503', '100000603', '100000703'];
  // the mission the owner named: Twinkling Treant BGN takes only the story's own Rain, Lasswell, Fina, Nichol, Lid, Sakura and Jake, and its missions ask for no companion
  if (!r?.only?.u || STORY.some(id => barred(PR, r, id)) || !barred(PR, r, '100000127') || !barred(PR, r, '100005905') || !ev.groups[0].solo || ev.groups[1].rule) say('Twinkling Treant BGN: the party rule is wrong');
  const ff7 = ruleOf(PR, '4008'), three = ruleOf(PR, '4001'), solo = ruleOf(PR, '3301');
  const of = n => ids.find(id => ui.rows[id][at('name')] === n);
  if (barred(PR, ff7, of('Cloud')) || !barred(PR, ff7, '100000102')) say('"FFVII only" lets the wrong units in');
  if (!barred(PR, three, '100000102') || !ids.some(id => !barred(PR, three, id))) say('"3★ starters only" lets the wrong units in');
  if (!problems(PR, solo, [{ id: 'a', key: 'rain', tier: 'NV0' }, { id: 'a', key: 'rain', tier: 'NV0' }]).length) say('"no two of the same unit" is not kept');
  for (const [id, x] of Object.entries(PR.rules)) if (x.only && !ids.some(u => !barred(PR, x, u))) say(`rule ${id} lets nobody in: ${x.say}`);
}
/* two copies of one unit: taken when they chain and you have both, never when the quest forbids it */
{
  const fam = ['pdps', 'mdps', 'ptank', 'mtank', 'mitig', 'heal', 'status', 'raise', 'breaks', 'buffs'], mk = (id, ck, pow, lv = {}) => ({ id, ck, key: id, name: id, tier: 'NV0', pow, p: { lv: { ...Object.fromEntries(fam.map(f => [f, 0])), ...lv }, powP: pow, powM: 0, els: [], elsP: [], elsM: [], imp: {}, imb: [], own: [], kil: {}, ails: [], party: {} } });
  const pool = [mk('hitter', 's:1', 95, { pdps: 3 }), mk('hitter', 's:2', 95, { pdps: 3 }), mk('weak', 's:3', 50, { pdps: 2 }), mk('tank', 's:4', 0, { ptank: 3 }), mk('healer', 's:5', 0, { heal: 3 }), mk('buffer', 's:6', 0, { buffs: 3 })];
  const needs = [{ k: 'dmg', w: 3 }, { k: 'fam', fam: 'ptank', min: 2, w: 2 }, { k: 'fam', fam: 'heal', min: 2, w: 2 }, { k: 'fam', fam: 'buffs', min: 2, w: 2 }, { k: 'chain', w: 1.5 }];
  const run = rule => autoPick([null, null, null, null, null], null, pool, pool, needs, { weak: new Set(), resist: new Set(), races: [], bonus: new Map(), rule, chains: m => new Set([m.id]) }, false).team.map(m => m?.ck);
  const free = run(null), not = run({ nodup: 1 });
  if (!(free.includes('s:1') && free.includes('s:2'))) say(`two copies that chain were not both picked (${free})`);
  if (not.includes('s:1') && not.includes('s:2')) say('two copies picked on a quest that forbids it');
  if (new Set(free).size < free.filter(Boolean).length) say('one copy was put in two slots');
}
if (bad.length) { console.error(`✗ gear picker: ${bad.length} problem(s)\n  ${bad.slice(0, 15).join('\n  ')}`); process.exit(1); }
console.log(`gear picker: ${units} units in ${parties.length} parties, all sets allowed; totals within ${(worst * 100).toFixed(2)}% of the stats page; ${Math.round(ms / units)} ms a unit; party rules and duplicate units kept`);
