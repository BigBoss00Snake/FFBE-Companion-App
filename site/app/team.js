// team.js: the Team Builder (#/team). Five slots plus a friend's unit, what the party covers (roles in words,
// damage, elements, killers, stats, weak spots), an event's bosses and what to bring against them, recommended
// types and units, and an auto-pick from My Box.
// Data: data/team-units.json, data/team/<id>.json, data/team-events.json, data/team-events/<key>.json
// (tools/<game>-team.mjs). Words, roles and goals come from game.json "team"; nothing here reads skill text.
// The address carries the whole team (u=, fr=, ev=, d=, goal=, pool=), so a link reopens it.
import { G, load, rows, h, img, fmt, store, toast, search, cmp, STATS, onInput, put, unitFile, closeBeside, lightUp, holdPressed, once, localDay } from './core.js';
import { section, why, pill, jumpBar } from './views.js';
import { readBox } from './box.js';
import { saveCopies, boxCopies, updateCopy, ownedUnitIds, ownedItems, buildsOf } from './copies.js';
import { compute, loadBuild, FORM_RANK } from './stats.js';
import { unitIndex, standStage } from './units.js';
import { eventArt, artFor, bannerImg } from './events.js';
import { readAccount } from './save.js';
import { scoped, isOffline } from './offline.js';
import { lookPicker } from './look.js';
import { ctxOf, dmgOf, lvOf, meet, score, maxOf, fitPct, autoPick, together, rankFriends, bestFriend } from './teamscore.js';
import { capAt, eventDay, rankOf } from './release.js';
import { rulesData, ruleOf, barred, problems, rankIn } from './partyrules.js';
import { pickGear, fightOf, gearPanel, hasGear, wears, BUILD } from './gearview.js';
import { nm } from './i18n.js';

const cfg = () => G.cfg.team;
const fam = id => cfg().families.find(f => f.id === id) || { id, label: id, type: 'Support' };
const LEVEL = l => cfg().levels[l] || 'None';
const elCfg = id => G.cfg.elements.find(e => e.id === id) || { id, label: id };
const ailCfg = id => G.cfg.ailments.find(a => a.id === id) || { id, label: id };
const TYPE_FAMS = { DPS: ['pdps', 'mdps'], Tank: ['ptank', 'mtank'], Healer: ['heal'], Mitigator: ['mitig'], Breaker: ['breaks', 'imperil'], Buffer: ['buffs'], Support: ['status', 'raise', 'killers', 'imbue', 'lb', 'mp'] };
const TYPES = Object.keys(TYPE_FAMS);

/* =========================================================
   Data: role profiles, decoded on first use
   ========================================================= */
const teamData = once(() => Promise.all([load('data/team-units.json'), unitIndex(), rulesData()]).then(([tu, ui, PR]) => {
    if (!tu) return null;
    const FAM = tu.families;
    const kv = s => Object.fromEntries((s || '').split(',').filter(Boolean).map(x => { const [k, v] = x.split(':'); return [k, +v]; }));
    const list = s => (s || '').split(',').filter(Boolean);
    const decode = r => {
      const [tiers, levels, powP, powM, els, imp, imb, kil, own, ails, stats, elsP, elsM, party, powMx] = r;
      const lv = {};
      FAM.forEach((f, i) => (lv[f] = +levels[i] || 0));
      return { tiers: tiers.split(' '), lv, powP, powM, els: list(els), imp: kv(imp), imb: list(imb), kil: kv(kil), own: list(own), ails: list(ails), stats: stats || null, elsP: list(elsP), elsM: list(elsM), party: { ptank: +(party || '')[0] || 0, mtank: +(party || '')[1] || 0 }, powMx: powMx ?? powM };
    };
    const cache = new Map();
    const profiles = id => {
      if (!cache.has(id)) cache.set(id, tu.rows[id] ? tu.rows[id].map(decode) : null);
      return cache.get(id);
    };
    // the best five of each stat in the game, for the stat bars
    const best5 = STATS.map((s, i) => Object.keys(tu.rows).map(id => { const p = profiles(id); return p[p.length - 1].stats?.[i] || 0; }).sort((a, b) => b - a).slice(0, 6).reduce((a, b) => a + b, 0));
    return { tu, ui, PR, profiles, best5, shift: new Set(tu.shift || []) };
  }));
// a box copy -> the profile tier it uses ('7', 'NV2', 'all')
function tierOf(copy, profs) {
  const all = profs.flatMap(p => p.tiers);
  if (all.includes('all')) return 'all';
  if (!copy) return all[all.length - 1];
  const t = copy.f === 'NV+' ? 'NV3' : copy.f === 'NV' ? `NV${copy.ex || 0}` : String(parseInt(copy.f, 10));
  return all.includes(t) ? t : all[all.length - 1];
}
const tierLabel = t => (!t || t === 'all' ? '' : t.startsWith('NV') ? (t === 'NV0' ? 'NV' : `NV EX${t[2]}`) : `${t}★`);
function member(D, id, tier, o = {}) {
  const u = D.ui.byId.get(id), profs = D.profiles(id);
  if (!u || !profs) return null;
  const t = tier && profs.some(p => p.tiers.includes(tier)) ? tier : profs[profs.length - 1].tiers.slice(-1)[0];
  const p = profs.find(x => x.tiers.includes(t)) || profs[profs.length - 1];
  return { id, tier: t, u, p, name: u.name, key: u.name.toLowerCase(), pow: Math.max(p.powP, p.powM), ...o };
}
// a party member from one of the reader's copies (save or My box): the slot keeps the copy's key and its own working
// copy of the details and builds, so changes made in the Team Builder stay with the team until saved to the unit
const DETAIL = ['f', 'fid', 'ex', 'lv', 'lb', 'pots', 'doors', 'up'];
const jclone = x => (x == null ? x : JSON.parse(JSON.stringify(x)));
function fromCopy(D, c, o = {}) {
  const profs = D.profiles(c.uid);
  if (!profs) return null;
  const m = member(D, c.uid, tierOf(c, profs), { owned: true, src: c.src, ck: c.key, ...o });
  if (!m) return null;
  m.cp = Object.fromEntries(DETAIL.filter(k => c[k] != null).map(k => [k, jclone(c[k])]));
  m.builds = jclone(buildsOf(c)); m.b = Math.min(m.builds.length - 1, Math.max(0, c.b || 0));
  return m;
}
// the unit's job words: the types it does at Solid or better, strongest first
function typesOf(p, n = 2) {
  const sc = TYPES.map(t => [t, Math.max(...TYPE_FAMS[t].map(f => p.lv[f] || 0))]).filter(([, l]) => l >= 2);
  sc.sort((a, b) => b[1] - a[1] || TYPES.indexOf(a[0]) - TYPES.indexOf(b[0]));
  return sc.slice(0, n).map(([t]) => t);
}
// replaceChildren would print null as text and arrays as [object …]: flatten and drop empties first
const typePill = t => h('span.ttype', { 'data-tone': cfg().types[t]?.tone || 'steel' }, t);

/* =========================================================
   The page
   ========================================================= */
export async function teamView() {
  const [D] = await Promise.all([teamData(), eventArt()]);
  if (!D) return h('div.page', h('div.empty', h('h1.page-title', 'Team Builder'), h('p.dim', 'The team data has not been built yet (tools/ffbe-team.mjs build).')));
  const T = cfg();
  const box = readBox();
  const qs = new URLSearchParams(location.hash.split('?')[1] || '');
  const last = store.get(scoped('team.last'), {});
  // a link with a team in it is the whole state: what it leaves out is empty there, not the reader's own (2026-12-22: a shared
  // team came with the reader's own event and friend). A link to an event opens that event's own first stage, not the last one's
  const linked = qs.has('u');
  const pick = k => (qs.has(k) ? qs.get(k) : linked || (k === 'd' && qs.has('ev')) ? null : last[k]);

  /* ---------- state ---------- */
  const parseM = (s, o) => { const [id, tier, pin] = String(s || '').split('~'); return id ? member(D, id, tier, { ...o, pin: pin === '1' }) : null; };
  // auto: the friend was chosen for the reader, so it follows the party and the event (fa=0: picked by hand)
  const parseF = (s, fa) => { const m = parseM(s, { friend: true }); return m && Object.assign(m, { auto: fa !== '0' && !m.pin }); };
  const st = {
    slots: Array.from({ length: T.slots }, (_, i) => parseM((pick('u') || '').split(',')[i])),
    friend: parseF(pick('fr'), pick('fa')),
    ev: pick('ev') || null, d: /^\d+$/.test(pick('d') ?? '') ? +pick('d') : null,
    goal: T.goals.some(g => g.id === pick('goal')) ? pick('goal') : T.goals[0].id,
    pool: ['save', 'box', 'all'].includes(pick('pool')) ? pick('pool') : null,
    fillFriend: pick('ff') !== '0',
    gear: ['own', 'all', 'no'].includes(pick('gear')) ? pick('gear') : null, // auto-pick also equips: from what you own, from everything, or not at all
    cap: pick('cap') === '1', // only what was out when the event was released
    // the party leader (a slot, 0-4), whose leader skill the party gets; null = the first member with a leader skill
    lead: /^[0-9]$/.test(pick('ld') ?? '') ? +pick('ld') : null,
  };
  // where auto-pick and the picker look first: your save's units, then My box, then every unit
  const SAVE = saveCopies(), hasSave = SAVE.length > 0;
  if (!st.pool || (st.pool === 'save' && !hasSave)) st.pool = hasSave ? 'save' : Object.keys(box.units).length ? 'box' : 'all';
  if (!st.gear || (st.gear === 'own' && !hasSave)) st.gear = hasSave ? 'own' : 'all'; // only a save says which gear you have
  const owned = ownedUnitIds();
  // each slot's copy and build, kept beside the address (the address holds only unit and tier)
  const loadout = store.get(scoped('team.loadout'), []) || [];
  const restore = (m, L) => { if (m && L && L.id === m.id) Object.assign(m, { src: L.src, ck: L.ck, cp: L.cp, builds: L.builds, b: L.b || 0, job: L.builds?.[L.b || 0]?.job }); };
  st.slots.forEach((m, i) => restore(m, loadout[i]));
  restore(st.friend, loadout[T.slots]);
  for (const m of st.slots) if (m) m.owned = owned.has(m.id);
  /* ---------- party boxes: Party 1 to 10 (owner, 2026-12-13) ----------
     One is always selected, and everything happens in it: adding a unit, auto-pick, Clear, loading a saved team. Until its
     changes are saved they are only on screen (and kept for the next visit); going to another party asks what to do with
     them. A party starts as the game has it (an imported save, each member's own copy); a saved change lies beside that, in
     this app only: the save itself is never changed. */
  const acct = readAccount(), PARTIES = scoped('team.parties'), BOXES = 10;
  const gameParty = i => (acct?.parties?.[i]?.members?.some(m => m?.uid) ? acct.parties[i] : null);
  const ownParty = i => (store.get(PARTIES, {}) || {})[i] || null;
  const putParty = (i, p) => { const all = { ...(store.get(PARTIES, {}) || {}) }; if (p) all[i] = p; else delete all[i]; store.set(PARTIES, all); };
  const partyName = i => acct?.parties?.[i]?.name || `Party ${i + 1}`;
  const activeParty = Math.max(0, (acct?.parties || []).findIndex(p => p.active));
  const fiveOf = f => Array.from({ length: T.slots }, (_, k) => f(k) || null);
  // what a party holds when it is opened: your saved change, else the game's party, else nothing
  function partyContent(i, own = ownParty(i)) {
    if (own) {
      const slots = fiveOf(k => parseM(own.u?.[k])), friend = own.fr ? parseF(own.fr, '0') : null;
      slots.forEach((m, k) => restore(m, own.L?.[k]));
      restore(friend, own.L?.[T.slots]);
      return { slots, friend, lead: own.ld ?? null };
    }
    const p = gameParty(i);
    return { friend: null, lead: null, slots: fiveOf(k => {
      const m = p?.members[k], c = m?.iid ? SAVE.find(x => x.iid === m.iid) : null;
      if (c) return fromCopy(D, c);
      const profs = m?.uid ? D.profiles(m.uid) : null;
      return profs ? member(D, m.uid, tierOf(m, profs), { owned: true, copy: m }) : null;
    }) };
  }
  // a party as a short text, to see whether it changed: units, stars, copies, builds, the leader, and a friend chosen by hand
  // (one found by the app follows the fight and is no change). An empty "Build 1" made by opening a slot is none either.
  const signOf = ({ slots, friend, lead }) => {
    const one = m => (m ? [m.id, m.tier, m.ck || '', m.cp || 0, (m.builds || []).some(b => Object.keys(b).some(k => k !== 'n' && b[k] != null && JSON.stringify(b[k]).length > 2)) ? [m.builds, m.b || 0] : 0] : 0);
    const s = JSON.stringify([slots.map(one), friend && !friend.auto ? one(friend) : 0, lead || 0]);
    let a = 7, b = 11; for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 0x5bd1e995); b = Math.imul(b + s.charCodeAt(i), 0x9e3779b1); }
    return `${s.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
  };
  let at = store.get(scoped('team.party'), null); // { i: the selected party, sign: its content when it was opened or saved }
  const setAt = (i, sign) => { at = { i, sign }; store.set(scoped('team.party'), at); };
  const changed = () => signOf({ slots: st.slots, friend: st.friend, lead: st.lead }) !== at.sign;
  const openParty = i => {
    const c = partyContent(i);
    st.slots = c.slots;
    for (const m of st.slots) if (m) m.owned = owned.has(m.id);
    st.friend = c.friend || (st.friend?.auto && c.slots.some(Boolean) ? st.friend : null); // an empty party has no friend to suggest yet
    st.lead = c.lead;
    savedId = null; store.set(scoped('team.savedId'), null);
    setAt(i, signOf(c));
  };
  let savedId = store.get(scoped('team.savedId'), null); // the saved team loaded last
  let askFor = null; // a party to open once the page stands, because the one on screen has unsaved changes
  if (!(at && at.i >= 0 && at.i < BOXES)) {
    // the first visit with party boxes: the party whose units are on screen, else the one used in the game
    const ids = c => c.slots.map(m => m?.id || '').join(), now = ids(st);
    if (!st.slots.some(Boolean)) openParty(activeParty);
    else { const i = Array.from({ length: BOXES }, (_, k) => k).find(k => ids(partyContent(k)) === now) ?? activeParty; setAt(i, signOf(partyContent(i))); }
  }
  const wantSave = store.get(scoped('team.fromSave'), null); // "Open in Team Builder" on the Account page, and a new import
  if (wantSave != null) {
    store.set(scoped('team.fromSave'), null);
    if (!qs.has('u')) { if (+wantSave !== at.i && changed()) askFor = +wantSave; else openParty(+wantSave); }
  }
  let EV = null; // the chosen event's file
  const enc = m => (m ? `${m.id}~${m.tier}${m.pin ? '~1' : ''}` : '');
  const loadOf = m => (m && (m.ck || m.builds) ? { id: m.id, src: m.src, ck: m.ck, cp: m.cp, builds: m.builds, b: m.b } : null);
  const save = () => {
    const o = { u: st.slots.map(enc).join(','), fr: enc(st.friend), fa: st.friend && !st.friend.auto ? '0' : '', ev: st.ev || '', d: st.d ?? '', goal: st.goal, pool: st.pool, ff: st.fillFriend ? '' : '0', gear: st.gear, cap: st.cap ? '1' : '', ld: st.lead ?? '' };
    const q = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null));
    // only while this page is open: a pop-up closing on the way to a unit's page would pull the reader back here
    if (/^#\/team(\?|$)/.test(location.hash)) history.replaceState(null, '', `#/team${q.toString() ? `?${q}` : ''}`);
    store.set(scoped('team.last'), o);
    store.set(scoped('team.loadout'), [...st.slots.map(loadOf), loadOf(st.friend)]);
  };

  /* ---------- saved teams: the party, each slot's copy and build, the event or goal, by name ---------- */
  const TEAMS = scoped('teams');
  const readTeams = () => store.get(TEAMS, []) || [];
  const writeTeams = l => store.set(TEAMS, l);
  const snapshot = () => ({ u: st.slots.map(enc), fr: enc(st.friend), fa: st.friend?.auto ? '1' : '0', ev: st.ev || null, d: st.d, goal: st.goal, en: EV?.title || null, ld: st.lead, cap: st.cap, L: [...st.slots.map(loadOf), loadOf(st.friend)] });
  // into the selected party; its own content comes back with Undo, or with "Undo changes"
  async function loadTeam(t) {
    const was = { slots: st.slots, friend: st.friend, lead: st.lead, ev: st.ev, d: st.d, goal: st.goal, cap: st.cap }, wasId = savedId;
    st.slots = fiveOf(i => parseM(t.u[i]));
    st.friend = parseF(t.fr, t.fa ?? '0'); // a team saved before the friend followed the party keeps the one it has
    st.slots.forEach((m, i) => restore(m, t.L?.[i]));
    restore(st.friend, t.L?.[T.slots]);
    for (const m of st.slots) if (m) m.owned = owned.has(m.id);
    st.ev = t.ev || null; st.d = t.d ?? null; st.goal = T.goals.some(g => g.id === t.goal) ? t.goal : st.goal; st.lead = t.ld ?? null; st.cap = !!t.cap;
    const as = id => { savedId = id; store.set(scoped('team.savedId'), id); };
    as(t.id);
    await loadEvent(); await draw();
    undoToast(`"${t.name}" loaded into ${partyName(at.i)}`, async () => { Object.assign(st, was); as(wasId); await loadEvent(); draw(); });
  }

  /* ---------- the box as candidates: each unit at its best copy ---------- */
  // each unit once, at its best copy (the slot pop-up can switch to another copy)
  const bestOf = list => [...list].sort((a, b) => (FORM_RANK[b.f] || 0) - (FORM_RANK[a.f] || 0) || (b.ex || 0) - (a.ex || 0) || (b.lv || 999) - (a.lv || 999))[0] || null;
  const poolOf = (list, n = 1) => { const by = new Map(); for (const c of list) (by.get(c.uid) || by.set(c.uid, []).get(c.uid)).push(c);
    return [...by.values()].flatMap(l => { const out = []; let rest = l; while (rest.length && out.length < n) { const b = bestOf(rest); out.push(b); rest = rest.filter(c => c !== b); } return out.map(c => fromCopy(D, c)); }).filter(Boolean); };
  // n: how many copies of one unit may be offered (auto-pick takes up to 3: two that chain together can beat two different units)
  const boxPool = n => poolOf(boxCopies(), n);
  const savePool = n => poolOf(saveCopies(), n);
  const poolFor = (v, n = 1) => (v === 'save' ? capped(savePool(n)) : v === 'box' ? capped(boxPool(n)) : allPool());
  /* ---------- who may join: the rule of the quest chosen (partyrules.js) ---------- */
  const fight = () => (EV ? EV.groups[st.d ?? EV.groups.length - 1] : null);
  const rule = () => ruleOf(D.PR, fight()?.rule);
  const bars = m => barred(D.PR, rule(), m.id, rankIn(m.tier)); // why a unit may not join, or null
  const allowed = l => (rule() ? l.filter(m => !bars(m)) : l);
  const friendPool = () => (rule()?.friend ? allowed(allPool()) : allPool());
  const ctx = needs => Object.assign(ctxOf(needs, EV), { rule: rule(), chains: chainsOf });
  /* ---------- "Cap to event date": only what was out when the event was released ----------
     CAP is release.js's answer for the event's server and first day while the box is ticked, else null. A unit that got
     its NV later takes part as it was then, at 7★; gear, espers and vision cards from later come off its build. */
  let CAP = null, evDay = ''; // the chosen event's first day, '' when nobody wrote it down
  const capOn = () => !!(CAP && EV);
  // a member as it was that day, or null when it wasn't out; the same object when nothing changes
  function capMember(m) {
    const top = CAP.unit(m.id);
    if (!top) return null;
    let n = m;
    if (rankOf(m.cp?.f || m.tier) > top) {
      const tier = D.profiles(m.id).flatMap(p => p.tiers).filter(t => t === 'all' || rankOf(t) <= top).at(-1);
      if (!tier) return null;
      // a plan from here on: the reader's copy is at a later star, and must not be changed by saving this one
      n = member(D, m.id, tier, { owned: m.owned, pin: m.pin, friend: m.friend, auto: m.auto });
      if (m.builds) { n.builds = jclone(m.builds); n.b = m.b; n.cp = { f: formOfTier(tier) || m.u.rarity, lb: m.cp?.lb, pots: m.cp?.pots, doors: m.cp?.doors }; for (const k of Object.keys(n.cp)) if (n.cp[k] == null) delete n.cp[k]; }
    }
    const b = n.builds?.[n.b || 0];
    if (b) {
      const keep = jclone(b);
      for (const k of ['eq', 'seq']) for (const [s, id] of Object.entries(keep[k] || {})) if (!CAP.item('e', id)) { delete keep[k][s]; const e = keep[k === 'eq' ? 'en' : 'sen']; if (e) delete e[s]; }
      for (const k of ['mat', 'smat']) if (keep[k]) keep[k] = keep[k].map(id => (id && CAP.item('m', id) ? id : ''));
      if (keep.vc && !CAP.vc(keep.vc)) { delete keep.vc; delete keep.vclv; }
      if (keep.es?.id) { const r = CAP.esper(keep.es.id); if (!r) delete keep.es; else if ((keep.es.r || 9) > r) { keep.es.r = r; delete keep.es.lv; } }
      if (JSON.stringify(keep) !== JSON.stringify(b)) { // its own name, so "Save to the unit" adds it beside the real build
        keep.n = `${b.n} (${CAP.date.slice(0, 4)})`;
        n = { ...n, builds: jclone(n.builds) }; n.builds[n.b || 0] = keep; delete n.totals;
      }
    }
    return n;
  }
  const capped = list => (capOn() ? list.map(capMember).filter(Boolean) : list);
  const tooNew = m => !!(m && capOn() && (!CAP.unit(m.id) || rankOf(m.cp?.f || m.tier) > CAP.unit(m.id)));
  let allPoolC = null;
  // every unit once: Brave Shift forms are their unit's other side in battle, not a separate unit to pick
  let allCapC = null, allCapKey = '';
  const allPool = () => {
    const all = everyUnit();
    if (!capOn()) return all;
    const key = CAP.server + CAP.date;
    if (allCapKey !== key) { allCapKey = key; allCapC = capped(all); }
    return allCapC;
  };
  const everyUnit = () => (allPoolC ??= Object.keys(D.tu.rows).filter(id => !D.ui.shiftOf?.[id] && !D.ui.copies?.has(id) && (isOffline() || !id.startsWith('eo-'))).map(id => member(D, id)).filter(Boolean));

  // a fight with no boss data asks for an all-round party; every party that deals damage wants two hitters that chain
  const CHAIN = { k: 'chain', w: 1.5, why: 'Two hitters with the same chain family multiply each other\'s damage. Two of the same unit always chain.' };
  const needsNow = () => { const g = fight(), n = g?.needs?.length ? g.needs : EV ? T.goals[0].needs : T.goals.find(x => x.id === st.goal).needs; return n.some(x => x.k === 'dmg') ? [...n, CHAIN] : n; };
  const party = () => [...st.slots.filter(Boolean), ...(st.friend ? [st.friend] : [])];

  /* ---------- page parts (each redrawn by draw()) ---------- */
  const status = h('div.tstatus', { role: 'status' });
  const floorEl = h('div.tfloor');
  const readyEl = h('div.tready');
  // Idle | Attack: how the party's units move (remembered)
  const motionEl = h('div.fgroup.tmotion', { role: 'group', 'aria-label': 'Animation' }, h('span.fg-l', 'Animation'),
    h('div.fg-chips', [['idle', 'Idle'], ['attack', 'Attack']].map(([v, t]) => h('button.chip', { type: 'button', 'aria-pressed': String(store.get('team.motion', 'idle') === v), onclick() {
      store.set('team.motion', v);
      this.parentNode.querySelectorAll('.chip').forEach(b => b.setAttribute('aria-pressed', String(b === this)));
      draw();
    } }, t))));
  const ctlEl = h('div.tctl');
  const gearEl = h('div.tgear');
  const partiesEl = h('div.tparties');
  const evEl = h('div.tev');
  const covEl = h('div');
  const dmgEl = h('div');
  const statEl = h('div');
  const weakEl = h('div');
  const whyEl = h('div');
  const leadEl = h('div');

  async function loadEvent() {
    EV = st.ev ? await load(`data/team-events/${st.ev}.json`) : null;
    if (st.ev && !EV) { st.ev = null; toast('That event has no boss data.'); }
    // an event with bonus units but no boss on its page (15 of them): an all-round team with its bonus units (it failed until 2026-12-12)
    if (EV && !isOffline() && EV.key.startsWith('eo-')) { EV = null; st.ev = null; toast('That event is only in Exvius Offline.'); }
    if (EV && !EV.groups.length) EV.groups = [{ label: 'Event', bosses: [], needs: [...(EV.bonus.length ? [{ k: 'bonus', w: 2, why: 'Event bonus units earn more points or rewards.' }] : []), ...T.goals[0].needs] }];
    if (EV && (st.d == null || !EV.groups[st.d])) st.d = /^(eo|q)-/.test(EV.key) ? 0 : Math.max(0, EV.groups.length - 1); // an offline event opens on its first quest, as the game does
    await loadCap();
  }
  async function loadCap() {
    const r = EV ? (await evIndex()).find(x => x.id === EV.key) : null;
    evDay = r && (r.server === 'GL' || r.server === 'JP') ? await eventDay(r.id, r.start) : '';
    CAP = st.cap && evDay ? await capAt(r.server, evDay) : null;
  }
  // the tick box: beside Clear, and on the event itself
  const capBox = () => (EV && !/^(eo|q)-/.test(EV.key) ? h('label.capbox', { 'data-on': st.cap && evDay ? '1' : null, 'data-none': evDay ? null : '1', title: 'Only units, stars, equipment, materia, espers and vision cards that were out when the event was released' },
    h('input', { type: 'checkbox', checked: (st.cap && !!evDay) || null, disabled: !evDay || null, async onchange(e) { st.cap = e.target.checked; await loadCap(); draw(); } }),
    h('span.cap-t', 'Cap to event date'), h('span.cap-d', evDay ? fmt.date(evDay, true) : 'date not known')) : null);
  // the party as it could have been that day: later stars go back, later units leave
  function fitToDate() {
    const keep = st.slots.slice(), fr = st.friend;
    st.slots = st.slots.map(m => (m ? capMember(m) : null));
    if (st.friend) st.friend = capMember(st.friend);
    draw();
    undoToast('Party fitted to the event\'s date', () => { st.slots = keep; st.friend = fr; draw(); });
  }

  // Everything the party's panels show (units, stats, what each still needs, leader skills) is made ready off the page and
  // swapped in together, in one frame: drawing as things loaded made the page jump two or three times at every switch
  // (reported 2026-12-12). The choices light up at once. After `patience` ms it shows what there is and fills in later.
  let drawN = 0;
  async function draw(patience = 900) {
    const n = ++drawN, wait = ms => new Promise(r => setTimeout(r, ms));
    let shown, followed = false;
    save();
    // another event, or none: that row is taller or shorter, so it changes together with the panels below
    if (floorEl.firstChild && ctlFor === EV) drawCtl();
    // the friend first (it needs the leader's skill); on a slow connection the party doesn't wait for it
    const follow = followFriend().then(() => { followed = true; }, () => { followed = true; });
    await Promise.race([follow, wait(patience)]);
    if (n !== drawN) return;
    if (!followed) follow.then(() => { if (n === drawN) draw(); });
    save();
    const start = new Promise(r => { shown = r; });
    const slots = [...st.slots.map((m, i) => slotCard(m, i, start)), slotCard(st.friend, 'f', start)];
    const list = st.slots.map((m, i) => (m ? { m, i } : null)).filter(Boolean);
    const ways = await Promise.race([waysOf(), wait(patience).then(() => ({ chains: chainsOf }))]);
    if (n !== drawN) return;
    let res = null, skills = null, whole = false;
    const all = Promise.all([Promise.all(list.map(x => readiness(x.m))), Promise.all(list.map(x => leaderOf(x.m))), ...slots.map(s => s.ready)])
      .then(([r, l]) => { res = r; skills = l; whole = true; }, () => { whole = true; });
    const show = () => {
      if (n !== drawN) return;
      const needs = needsNow(), c = ctx(needs), ms = party();
      holdPressed(() => { // cards that got shorter or taller don't move the button pressed under them
        floorEl.classList.toggle('nobase', !store.get('unit.base', true)); // the same Base setting as the unit page
        drawStatus(needs, c, ms);
        put(floorEl, slots.map(s => s.el));
        if (res) drawReady(list, res);
        drawCtl();
        drawGear();
        drawEvent(needs, c, ms);
        drawCover(needs, c, ms);
        drawDamage(c, ms);
        drawStats(ms);
        drawWeak(needs, c, ms);
        drawWhy(needs, c, ms, ways);
        drawLeader(skills);
        keepHeight();
      });
      shown();
    };
    return Promise.race([all, wait(patience)]).then(() => { show(); if (!whole) all.then(show); });
  }
  // The friend follows the party, the event and the goal while "Pick the friend for me" is on, unless the reader chose one
  let friendFor = null;
  async function followFriend() {
    if (fight()?.solo && st.friend?.auto) st.friend = null; // its missions ask for no companion
    if (!st.fillFriend || fight()?.solo || !st.slots.some(Boolean) || (st.friend && !st.friend.auto)) return;
    const ways = await waysOf(), sig = [st.slots.map(m => (m ? `${m.id}~${m.tier}` : '')).join(), st.ev, EV ? st.d : st.goal, ways.lead?.id, capOn() ? CAP.date : '', fight()?.rule].join('|');
    if (friendFor === sig && st.friend) return;
    const needs = needsNow(), f = bestFriend(st.slots, friendPool(), needs, ctx(needs), ways);
    friendFor = sig;
    if (f && (f.id !== st.friend?.id || f.tier !== st.friend?.tier)) st.friend = f;
  }
  // what the friend's choice needs to know beyond roles: chain families, and who the leader's skill helps
  async function waysOf() {
    const list = st.slots.map((m, i) => (m ? { m, i } : null)).filter(Boolean), skills = await Promise.all(list.map(x => leaderOf(x.m)));
    const at = leaderAt(list, skills), boosts = boostsOf(at ? skills[list.indexOf(at)] : null);
    return { lead: at && boosts.length ? at.m : null, chains: chainsOf, boosted: m => (boosts.length ? boosts.map(b => getsBoost(m.u, b)).reduce((a, v) => (a === true || v === true ? true : a === null || v === null ? null : false), false) : null) };
  }
  const chainsOf = m => (m.chains ??= new Set((m.u.kit || []).filter(x => x.startsWith('chain|')).map(x => x.slice(6))));
  // the line-up never gets lower while the page keeps its width, so a party with shorter names doesn't move what is below
  let floorH = 0, floorW = 0;
  function keepHeight() {
    const w = floorEl.offsetWidth;
    if (!w) return;
    if (w !== floorW) { floorW = w; floorH = 0; floorEl.style.minHeight = ''; }
    floorH = Math.max(floorH, Math.ceil(floorEl.getBoundingClientRect().height)); // whole pixels: part ones wobble by 1px
    floorEl.style.minHeight = `${floorH}px`;
  }
  new ResizeObserver(() => { if (floorEl.offsetWidth !== floorW) keepHeight(); }).observe(floorEl);

  function drawStatus(needs, c, ms) {
    const n = st.slots.filter(Boolean).length;
    const core = T.families.filter(f => f.core);
    const dps = ms.some(m => m.p.lv.pdps >= 2 || m.p.lv.mdps >= 2);
    const coreHave = core.filter(f => f.type !== 'DPS' && ms.some(m => (m.p.lv[f.id] || 0) >= 2)).length + (dps ? 1 : 0);
    const coreAll = core.filter(f => f.type !== 'DPS').length + 1;
    const fit = ms.length ? fitPct(ms, needs, c) : 0;
    const target = EV ? `${EV.title}${EV.groups.length > 1 ? ` (${EV.groups[st.d].label})` : ''}` : `${T.goals.find(g => g.id === st.goal).label} team`;
    put(status, 
      h('div.ts-fit', { style: { '--fit': `${fit}%` }, 'aria-hidden': 'true' }, h('b', ms.length ? `${fit}%` : '–')),
      h('div.ts-text',
        h('p.ts-main', n === T.slots ? 'Full party' : n ? `${n} of ${T.slots} slots filled` : 'Empty party', st.friend ? ' + friend' : '',
          ms.length ? ` · ${coreHave} of ${coreAll} core jobs at Solid or better` : ''),
        h('p.ts-sub', ms.length ? ['Fit for ', h('b', target), ': ', h('b.num', `${fit}%`), ' of what it asks for.'] : ['Add units, or press ', h('b', 'Auto-pick'), ' to fill the party from your units.'])));
  }

  // why a member may not join this quest, or null (a friend only where the rule says the friend counts)
  const barredHere = (m, isF) => (isF && !rule()?.friend ? null : bars(m));
  // { el, ready }: ready resolves when its unit, stats and pictures are in
  function slotCard(m, i, start) {
    const isF = i === 'f';
    const label = isF ? T.friend.label : String(i + 1);
    if (!m) return { ready: null, el: h('button.tslot.empty', { type: 'button', 'aria-label': isF ? 'Add a friend unit' : `Add a unit to slot ${i + 1}`, onclick: () => openPicker(i) },
      h('span.tslot-n', label), h('span.tslot-plus', { 'aria-hidden': 'true' }, '+'), h('span.tslot-add', isF ? 'Friend unit' : 'Add unit')) };
    const types = typesOf(m.p);
    // the unit on its form's stand, as on the Account party: its idle animation, or (the Idle | Attack switch above the
    // party) its basic attack played once, then its battle-ready stance. The icon shows until the unit's
    // file has loaded.
    const stage = h('span.tslot-stage', img(m.u.icon, '', { w: 56, h: 38, cls: 'uic' }));
    const statsEl = h('span.tslot-st');
    const ready = load(unitFile(m.id)).then(async u => {
      if (!u) return;
      const want = m.cp?.f || (!m.tier || m.tier === 'all' ? null : String(m.tier).startsWith('NV') ? 'NV' : `${m.tier}★`);
      const f = (u.forms || []).find(x => m.cp?.fid && x.id === m.cp.fid) || (u.forms || []).find(x => x.label === want) || (u.forms || []).at(-1);
      const fig = standStage(u, f, f?.label || want || u.rarity, { sw: 100, attack: store.get('team.motion', 'idle') === 'attack', eager: true, start });
      const t = await memberStats(m, u);
      if (t) { const main = t.ATK.total >= t.MAG.total ? 'ATK' : 'MAG'; statsEl.textContent = `HP ${fmt.num(t.HP.total)} · ${main} ${fmt.num(t[main].total)}`; }
      await fig.ready;
      stage.replaceChildren(fig);
    }).catch(() => null);
    const srcLabel = isF ? (m.auto ? 'Best match' : 'Your pick') : m.src === 'save' ? 'From save' : m.src === 'box' ? 'My box' : m.owned ? 'Plan · owned' : 'Plan · not owned';
    const tier = D.shift.has(m.id) ? 'shift' : String(m.tier || '').startsWith('NV') ? 'nv' : 'star';
    return { ready, el: h('button.tslot', { type: 'button', 'data-type': types[0] || '', 'data-tier': tier, 'aria-label': `${isF ? 'Friend' : `Slot ${i + 1}`}: ${m.name} ${tierLabel(m.tier)}. Change or remove.`, onclick: () => openSlot(i) },
      h('span.tslot-n', label), m.pin ? h('span.tslot-pin', { title: 'Locked: auto-pick keeps this unit in the party' }, 'Locked') : null,
      stage,
      h('span.tslot-name', nm(m.name)),
      h('span.tslot-form', tierLabel(m.tier) || m.cp?.f || '', m.cp?.lv ? ` · Lv ${m.cp.lv}` : ''),
      h('span.tslot-src', { 'data-src': isF ? 'friend' : m.src || (m.owned ? 'owned' : 'plan') }, srcLabel, m.builds?.length && (m.ck || Object.keys(m.builds[m.b || 0] || {}).length > 1) ? ` · ${m.builds[m.b || 0]?.n || 'Build'}` : ''),
      statsEl,
      h('span.tslot-need', { 'data-off': m.needs || tooNew(m) || barredHere(m, isF) ? null : '1', 'data-late': tooNew(m) || barredHere(m, isF) ? '1' : null, title: barredHere(m, isF) }, barredHere(m, isF) ? 'Not allowed' : tooNew(m) ? 'Too new' : m.needOwn ? 'Not owned' : 'Needs work'), // off: its place stays, so every box is as tall
      h('span.tslot-types', types.map(typePill))) };
  }
  // a member's stats from its copy and build (stats.js), cached on the member until either changes
  async function memberStats(m, u) {
    const copy = m.cp || { f: !m.tier || m.tier === 'all' ? u.forms?.at(-1)?.label : String(m.tier).startsWith('NV') ? 'NV' : `${m.tier}★`, ...(String(m.tier).startsWith('NV') && +String(m.tier)[2] ? { ex: +String(m.tier)[2] } : {}) };
    const build = m.builds?.[m.b || 0] || {};
    const sig = JSON.stringify([copy, build]);
    if (m.totals && m.totalsSig === sig) return m.totals;
    const { formOf, levelCap } = await import('./boxunit.js');
    const f = formOf(u, copy);
    const L = await loadBuild(build);
    const upMap = (await load('data/save-map.json').catch(() => null))?.up || null;
    const r = compute({ u, f, copy, build, cap: levelCap(copy.f), items: L.items, esper: L.esper, vc: L.vc, cats: L.catsOf?.(u.id), rules: L.rules, enh: L.enh, upMap });
    m.totals = r.stats; m.totalsSig = sig;
    return m.totals;
  }
  /* ---------- getting the team ready: what each of your copies still needs ----------
     Auto-pick judges a unit by what it can do at its star; a copy that isn't there yet (level, EX, pots,
     enhancements) is said here, with what it learns on the way. Plans and the friend are left out. */
  // your best copy of a unit (the save's first, then My box): for checking a member that isn't tied to a copy
  const bestCopyOf = id => { const l = [...saveCopies(), ...boxCopies()].filter(c => c.uid === id); return l.length ? [...l].sort((a, b) => (FORM_RANK[b.f] || 0) - (FORM_RANK[a.f] || 0) || (b.ex || 0) - (a.ex || 0) || (b.lv || 999) - (a.lv || 999))[0] : null; };
  async function readiness(m0) {
    if (!m0 || m0.friend) return null;
    let m = m0;
    if (!m.ck) {
      const c = bestCopyOf(m.id);
      if (!c) return [{ k: 'own', t: 'Not owned yet', d: 'This slot is a plan: the unit isn\'t in your save or My box. Its unit page says how to get it.' }];
      m = { ...m0, ck: c.key, src: c.src, cp: Object.fromEntries(DETAIL.filter(k => c[k] != null).map(k => [k, jclone(c[k])])) };
    }
    if (!m.cp) return null;
    const [u, map] = await Promise.all([load(unitFile(m.id)), load('data/save-map.json').catch(() => null)]);
    if (!u) return null;
    const cp = m.cp, nv = cp.f === 'NV' || cp.f === 'NV+', cap = levelCapOf(cp.f), lv = Math.min(cap, cp.lv || cap);
    const atForm = sk => { const r = String(sk.rarity || ''); return /^NV\+\d$/.test(r) ? nv : (+r || 0) <= Math.min(7, FORM_RANK[cp.f] || 7); };
    const out = [];
    if (lv < cap) {
      const later = (u.skills || []).filter(sk => sk.level > lv && atForm(sk) && !/^NV\+/.test(String(sk.rarity))).sort((a, b) => a.level - b.level);
      out.push({ k: 'level', t: `Level ${lv} → ${cap}`, d: later.length ? `Learns ${later.slice(0, 4).map(sk => `${sk.name} (Lv ${sk.level})`).join(', ')}${later.length > 4 ? ` and ${later.length - 4} more` : ''}.` : 'Its stats grow with every level.' });
    }
    if (nv && (cp.ex || 0) < 3) {
      const exs = (u.skills || []).filter(sk => /^NV\+(\d)$/.test(String(sk.rarity)) && +String(sk.rarity).slice(3) > (cp.ex || 0));
      out.push({ k: 'ex', t: `EX ${cp.ex || 0} → EX 3`, d: exs.length ? `Unlocks ${exs.slice(0, 4).map(sk => `${sk.name} (EX ${String(sk.rarity).slice(3)})`).join(', ')}${exs.length > 4 ? ` and ${exs.length - 4} more` : ''}.` : 'More stats at each EX level.' });
    }
    const { formOf } = await import('./boxunit.js');
    const f = formOf(u, cp);
    if (f?.pots) { const miss = STATS.map((k, i) => [k, cp.pots?.[i] || 0, +f.pots[k] || 0]).filter(([, a, b]) => b && a < b); if (miss.length) out.push({ k: 'pots', t: 'Stat pots not full', d: miss.map(([k, a, b]) => `${k} ${fmt.num(a)} / ${fmt.num(b)}`).join(' · ') }); }
    if (u.enhancements?.length) {
      const done = new Map();
      for (const [, nid] of cp.up || []) { const x = map?.up?.[nid]; if (x) done.set(x[0], Math.max(done.get(x[0]) || 0, x[1] || 0)); }
      const todo = u.enhancements.map(e => [e.skill, done.get(e.skill) || 0, Math.max(0, ...(e.steps || []).map(x => x.plus || 0))]).filter(([, d, mx]) => mx && d < mx);
      if (todo.length) out.push({ k: 'enh', t: `${todo.length} enhancement${todo.length > 1 ? 's' : ''} to do`, d: todo.slice(0, 6).map(([n, d, mx]) => `${n} ${d ? `+${d} → ` : ''}+${mx}`).join(', ') + (todo.length > 6 ? ` and ${todo.length - 6} more` : '') + (m.src === 'box' && !cp.up ? '. (My box copies don\'t record enhancements: these are all of them.)' : '.') });
    }
    return out;
  }
  // list: the party's members and their slots; res: readiness() of each
  function drawReady(list, res) {
    const need = list.map((x, k) => ({ ...x, r: res[k] })).filter(x => x.r?.length);
    for (const x of list) { const r = res[list.indexOf(x)]; x.m.needs = r?.length || 0; x.m.needOwn = r?.[0]?.k === 'own'; }
    floorEl.querySelectorAll('.tslot').forEach( // not through the document: at first the page isn't in it yet, and the tags stayed away until the next change (reported 2026-12-12)
      (el, i) => { const m = st.slots[i]; const b = el.querySelector('.tslot-need'); if (b && !tooNew(m) && !(m && bars(m))) { b.toggleAttribute('data-off', !m?.needs); b.textContent = m?.needOwn ? 'Not owned' : 'Needs work'; } });
    const late = [...st.slots, st.friend].filter(tooNew);
    put(readyEl, late.length ? h('div.tlate', { role: 'status' },
      h('p', h('b', `Not out on the ${CAP.server === 'JP' ? 'Japan' : 'Global'} server by ${fmt.date(CAP.date, true)}: `), late.map(m => (CAP.unit(m.id) ? `${m.name} (${m.cp?.f || tierLabel(m.tier)})` : m.name)).join(', '), '.'),
      h('button.btn.sm', { type: 'button', onclick: fitToDate }, 'Fit the party to the date')) : null, need.length ? h('details.tready-box', { open: true },
      // a heading like every section's (owner, 2026-12-09: make it stand out), with the count beside it
      h('summary.sh.tready-h', h('span.gem', { 'aria-hidden': 'true' }), h('span.sh-t', 'Getting the team ready'), h('span.pill', { 'data-tone': 'gold' }, `${need.length} of ${list.length} need work`)),
      EV ? h('p.dim.small.tready-ev', `For ${EV.title}.`) : null,
      h('p.tready-tip', h('b', 'Tap a unit'), ' to see what it still lacks: the levels and skills to go, its EX, stat pots and enhancements.'),
      h('p.dim.small', 'Checked whenever the party, the event or a build changes. The fit counts on each unit at its star: these aren\'t there yet.'),
      // one line per unit (tap for what it learns and which enhancements are left)
      h('ul.tready-l', need.map(x => h('li', h('details',
        h('summary', img(x.m.u.icon, '', { w: 42, h: 28, cls: 'uic' }), h('b', nm(x.m.name)), h('span.dim.small', `slot ${x.i + 1} · ${x.m.ck ? (x.m.src === 'save' ? 'from your save' : 'My box') : x.r[0]?.k === 'own' ? 'a plan' : 'your best copy'}`),
          h('span.tready-tags', x.r.map(y => h('span', y.k === 'enh' ? y.t.replace(' to do', '') : y.k === 'pots' ? 'Pots' : y.t)))),
        h('div.tready-in',
          h('ul.tready-n', x.r.map(y => h('li', { 'data-k': y.k }, h('b', y.t), ' ', h('span', y.d)))),
          h('div.bld-acts', h('button.btn.sm', { type: 'button', onclick() { openSlot(x.i); } }, 'Open its build'), h('a.btn.sm', { href: `#/unit/${x.m.id}` }, 'Unit page: enhancement materials')))))))) : null);
  }
  // the places units come from: the save's (Offline, when imported), My box, every unit
  const poolTabs = () => [hasSave ? ['save', `My save (${new Set(saveCopies().map(c => c.uid)).size})`] : null, ['box', `My box (${Object.keys(readBox().units).length})`], ['all', 'Every unit']].filter(Boolean);
  // one group of controls: a framed row with an icon, a colour and a heading of its own, so each is found at a glance (owner,
  // 2026-12-13). The headings share one column and the controls another
  const group = (title, tone, icon, what, ...kids) => h('div.tgrp', { role: 'group', 'aria-label': title, 'data-tone': tone },
    h('h3.tgrp-h', icon ? img(icon, '', { w: 26, h: 26 }) : null, h('span', title, what ? h('small', what) : null)), h('div.tgrp-b', kids));
  const navIcon = route => G.cfg.nav.find(n => n.route === route)?.icon;
  let ctlFor = null; // the event the rows were last drawn for
  lightUp(ctlEl);
  function drawCtl() {
    ctlFor = EV;
    drawTeams();
    const goalChips = h('div.fg-chips', T.goals.map(g => h('button.chip', { type: 'button', 'aria-pressed': String(!EV && st.goal === g.id), title: g.say, onclick() { st.goal = g.id; if (EV) { st.ev = null; EV = null; } draw(); } }, g.label)));
    // two questions, each answered by one of up to three cards that say what they do (owner's choice, 2026-12-18: example A)
    const IMG = 'assets/img/', nSave = hasSave ? new Set(saveCopies().map(c => c.uid)).size : 0, nBox = Object.keys(readBox().units).length;
    const cards = (title, now, set, list) => h('div.apk', { role: 'group', 'aria-label': title }, h('p.apk-l', title), h('div.apk-c', list.filter(Boolean).map(([v, t, say, pic]) =>
      h('button.apk-b', { type: 'button', 'aria-pressed': String(now === v), onclick() { set(v); draw(); } }, img(IMG + pic, '', { w: 36, h: 36 }), h('b', t), h('span', say)))));
    const units = n => `${fmt.num(n)} unit${n === 1 ? '' : 's'}`;
    const unitCards = cards('Pick units from', st.pool, v => { st.pool = v; }, [hasSave ? ['save', 'My save', `${units(nSave)} from your game`, 'nav-box.webp'] : null,
      ['box', 'My box', nBox ? `${units(nBox)} you added here` : 'Empty: add units in My Box', 'kind-chest.webp'], ['all', 'Every unit', 'Plan with units you don\'t own', 'nav-units.webp']]);
    const gearCards = cards('Equip them with', st.gear, v => { st.gear = v; }, [hasSave ? ['own', 'Best I own', 'Only gear in your save', 'equip-sword.webp'] : null,
      ['all', 'Best in the game', 'Says where to get each piece', 'nav-items.webp'], ['no', 'Leave gear alone', 'Only the units change', 'equip-clothes.webp']]);
    const ff = h('label.tswitch', h('input', { type: 'checkbox', role: 'switch', checked: st.fillFriend || null, onchange(e) { st.fillFriend = e.target.checked; if (st.fillFriend && !st.friend) friendFor = null; draw(); } }), h('span', 'Pick the friend for me'));
    // bases under the party: one setting shared with the unit page's Base on / off button
    const bases = h('label.tswitch', h('input', { type: 'checkbox', role: 'switch', checked: store.get('unit.base', true) || null, onchange(e) { store.set('unit.base', e.target.checked); floorEl.classList.toggle('nobase', !e.target.checked); } }), h('span', 'Show bases'));
    drawParties();
    put(ctlEl,
      group('Build for', 'red', navIcon('events'), null, EV ? h('p.tgrp-ev', h('b', EV.title), h('span.small.dim', ' Pick a goal to leave the event.')) : null, goalChips),
      group('Auto-pick', 'gold', 'assets/icons/cdn-ability_77.png', null, unitCards, gearCards,
        h('div.tctl-row.apk-go',
          h('button.btn.gold', { type: 'button', onclick: runAuto }, 'Auto-pick'),
          h('button.btn.sm', { type: 'button', disabled: st.gear === 'no' || !st.slots.some(Boolean) || null, onclick: () => runGear() }, 'Equip this party'),
          h('button.btn.sm.ghost', { type: 'button', disabled: !st.slots.some(wearing) || null, title: 'Takes off equipment, materia, espers and vision cards. Your own builds are kept.', onclick: () => unequip(st.slots.filter(Boolean)) }, 'Unequip this party'),
          h('button.btn.sm.ghost', { type: 'button', onclick() {
          const keep = { slots: st.slots.slice(), friend: st.friend };
          st.slots = st.slots.map(() => null); st.friend = null; draw();
          undoToast('Party cleared', () => { st.slots = keep.slots; st.friend = keep.friend; draw(); });
        } }, 'Clear party'), h('span.apk-sw', ff, bases)),
        capBox(), ruleBox(),
        h('p.fine', 'To keep a unit where it is, tap it and turn on ', h('b', 'Lock in this party'), '. Auto-pick then only fills the other slots.', hasSave ? '' : ' Import your Exvius Offline save to pick from the gear you own.')),
      teamsEl);
  }
  // the parties sit right under the units they fill (owner, 2026-12-12), and under them what the selected one is: changed or not
  function drawParties() {
    const i = at.i, n = partyName(i), own = ownParty(i), game = gameParty(i), ch = changed(), filled = st.slots.some(Boolean);
    const b = (text, fn, cls = '.ghost') => h('button.btn.sm' + cls, { type: 'button', onclick: fn }, text);
    put(partiesEl, group('Parties', 'nv', navIcon('team'), null, h('div.fg-chips', Array.from({ length: BOXES }, (_, k) => h('button.chip', { type: 'button', 'aria-pressed': String(k === i), 
          title: [k === i && ch ? 'Has changes that are not saved' : null, k === activeParty && acct ? 'The party in use when the save was made' : null, ownParty(k) ? 'Changed and saved in this app' : gameParty(k) ? null : 'Empty'].filter(Boolean).join('. ') || null, onclick() { pickParty(k); } },
        partyName(k), k === activeParty && gameParty(k) ? ' ★' : '', ownParty(k) ? h('span.pt-own', { 'aria-label': ' (changed)' }, ' ✎') : null, k === i && ch ? h('span.pt-dot', { 'aria-hidden': 'true' }) : null))),
      h('div.pt-bar', { role: 'status', 'data-changed': ch ? '1' : null }, ch
        ? [h('span', h('b', n), ' has changes that are not saved.'), b(`Save to ${n}`, saveParty, '.gold'), b('Undo changes', () => { openParty(i); friendFor = null; draw(); })]
        : [h('span.dim', own ? [h('b', n), ' as you saved it in this app.'] : game ? [h('b', n), ' as in your game.'] : filled ? h('b', n) : [h('b', n), ' is empty: add units, auto-pick, or load a saved team.']),
            own && game ? b('Back to the game\'s party', () => { openParty(i); putParty(i, null); openParty(i); friendFor = null; draw(); undoToast(`${n} is as in your game again`, () => { putParty(i, own); openParty(i); draw(); }); }) : null,
            own && !game ? b('Empty this party', () => { putParty(i, null); openParty(i); friendFor = null; draw(); undoToast(`${n} emptied`, () => { putParty(i, own); openParty(i); draw(); }); }) : null])));
  }
  function saveParty() {
    const i = at.i, now = { slots: st.slots, friend: st.friend, lead: st.lead }, hand = st.friend && !st.friend.auto ? st.friend : null, same = gameParty(i) && signOf(partyContent(i, null)) === signOf(now);
    putParty(i, same || (!st.slots.some(Boolean) && !gameParty(i)) ? null : { u: st.slots.map(enc), fr: hand ? enc(hand) : '', ld: st.lead, L: [...st.slots.map(loadOf), loadOf(hand)], t: Date.now() });
    setAt(i, signOf(now));
    toast(`${partyName(i)} saved${acct ? ' (in this app: your game save is not changed)' : ''}`);
    drawParties();
  }
  async function pickParty(i) {
    if (i === at.i) return;
    if (changed()) {
      const n = partyName(at.i);
      const a = await (await import('./core.js')).choose({ title: `Save the changes to ${n}?`, text: `${n} has changes that are not saved. ${acct ? 'Saving keeps them in this app; your game save is not changed.' : ''}`,
        buttons: [['no', 'Stay here'], ['drop', 'Don\'t save'], ['save', `Save to ${n}`, true]] });
      if (a === 'save') saveParty(); else if (a !== 'drop') return;
    }
    openParty(i); friendFor = null;
    await draw();
  }

  /* ---------- saved teams: a row under Auto-pick; the teams open in a pop-up with a search box, and a tap loads one into
     the selected party (owner, 2026-12-13) ---------- */
  const teamsEl = h('div'), listEl = h('ul.tsv-l'), intoEl = h('p.tsv-into.dim');
  const findEl = h('input.search-in.local', { type: 'search', 'aria-label': 'Find a saved team', placeholder: 'Find a team by name, event or unit', autocomplete: 'off', enterkeyhint: 'go' });
  let popEl = null, gone = null; // the open pop-up; the team deleted last, for its Undo line (a toast would lie under the pop-up)
  const forOf = t => (t.ev ? t.en || evIdx?.find(r => r.id === t.ev)?.title || 'An event' : T.goals.find(g => g.id === t.goal)?.label || '');
  const askTeamName = async v => { const { askText } = await import('./boxunit.js'); return (await askText('Name this team', v, 'e.g. Ifrit trial, Arena, Story 3', 80)) || ''; };
  const setTeams = l => { writeTeams(l); fillTeams(); };
  function openTeams() {
    if (popEl) return;
    findEl.value = '';
    popEl = h('dialog.tsvpop', { 'aria-labelledby': 'tsv-title' },
      h('div.fs-head', h('h2.fs-title#tsv-title', 'Saved teams'), h('button.fs-close', { type: 'button', 'aria-label': 'Close', onclick() { popEl.close(); } }, '×')),
      h('div.tsv-top', intoEl, findEl), listEl);
    popEl.addEventListener('close', () => { popEl.remove(); popEl = null; gone = null; drawTeams(); teamsEl.querySelector('.tsv-open')?.focus({ preventScroll: true }); });
    closeBeside(popEl);
    document.body.append(popEl);
    fillTeams();
    popEl.showModal();
    if (matchMedia('(min-width: 760px)').matches) findEl.focus(); // on a phone the keyboard would cover the teams
    if (!evIdx && readTeams().some(x => x.ev && !x.en)) evIndex().then(() => popEl && fillTeams()); // the names of events saved before teams kept them
  }
  function fillTeams() {
    const words = findEl.value.toLowerCase().split(/\s+/).filter(Boolean);
    const found = readTeams().map(t => ({ t, us: [...t.u, t.fr].map(x => D.ui.byId.get(String(x || '').split('~')[0]) || null) }))
      .filter(({ t, us }) => { const hay = [t.name, forOf(t), ...us.map(u => u?.name || '')].join(' ').toLowerCase(); return words.every(w => hay.includes(w)); });
    put(intoEl, 'Tap a team to load it into ', h('b', partyName(at.i)), '.');
    put(listEl,
      gone ? h('li.tsv-gone', h('span', `"${gone.name}" deleted`), h('button.linkbtn', { type: 'button', onclick() { const was = gone.was; gone = null; setTeams(was); } }, 'Undo')) : null,
      found.map(({ t, us }) => h('li.tsv-r', { 'data-on': t.id === savedId ? '1' : null },
        h('button.tsv-b', { type: 'button', title: `Load into ${partyName(at.i)}`, onclick() { popEl?.close(); loadTeam(t); } },
          h('span.tsv-n', h('b', t.name), h('span.dim', [forOf(t), fmt.date(localDay(t.at), true)].filter(Boolean).join(' · '))),
          h('span.tsv-u', us.map((u, k) => (u ? h('span', { class: k === T.slots ? 'fr' : null, title: `${u.name}${k === T.slots ? ' (friend)' : ''}` }, img(u.icon, u.name, { w: 42, h: 28, cls: 'uic' })) : k < T.slots ? h('span.none', { 'aria-hidden': 'true' }) : null)))),
        h('button.tsv-x', { type: 'button', title: 'Rename', 'aria-label': `Rename ${t.name}`, async onclick() { const n = await askTeamName(t.name); if (n) setTeams(readTeams().map(x => (x.id === t.id ? { ...x, name: n } : x))); } }, '✎'),
        h('button.tsv-x', { type: 'button', title: 'Delete', 'aria-label': `Delete ${t.name}`, onclick() { const was = readTeams(); gone = { name: t.name, was }; setTeams(was.filter(x => x.id !== t.id)); } }, '×'))),
      found.length || gone ? null : h('li.dim.small.tsv-none', readTeams().length ? 'No saved team matches.' : 'No saved teams yet.'));
  }
  findEl.addEventListener('input', fillTeams);
  for (const el of [findEl, listEl]) el.addEventListener('keydown', e => {
    const all = [...listEl.querySelectorAll('.tsv-b')], on = document.activeElement, k = all.indexOf(on);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (on === findEl || k >= 0)) { e.preventDefault(); const to = k + (e.key === 'ArrowDown' ? 1 : -1); (to < 0 ? findEl : all[Math.min(to, all.length - 1)])?.focus(); }
    if (e.key === 'Enter' && on === findEl && all.length) { e.preventDefault(); all[0].click(); }
  });
  function drawTeams() {
    const list = readTeams(), curT = list.find(t => t.id === savedId), n = partyName(at.i);
    const b = (text, fn) => h('button.btn.sm', { type: 'button', onclick: fn }, text);
    put(teamsEl, group('Saved teams', 'cyan', navIcon('box'), null,
      h('div.tsv-row',
        list.length ? h('button.tsv-open', { type: 'button', 'aria-haspopup': 'dialog', onclick: openTeams }, h('span', 'Find and load a saved team'), h('span.tsv-c', String(list.length)), h('span', { 'aria-hidden': 'true' }, '▾')) : null,
        b(`Save ${n} as a team`, async () => {
          if (!party().length) { toast('Add units first.'); return; }
          const name = await askTeamName(EV ? EV.title : '');
          if (!name) return;
          const t = { id: Date.now().toString(36), name, at: Date.now(), ...snapshot() };
          writeTeams([t, ...readTeams()].slice(0, 100)); savedId = t.id; store.set(scoped('team.savedId'), savedId);
          toast(`Saved "${name}"`); drawTeams();
        }),
        curT ? b(`Update "${curT.name}"`, () => { writeTeams(readTeams().map(t => (t.id === curT.id ? { ...t, at: Date.now(), ...snapshot() } : t))); toast(`"${curT.name}" updated`); drawTeams(); }) : null),
      list.length ? null : h('p.fine', 'A saved team keeps its units, builds and event by name: one for each trial or the arena. Load it into any party.')));
  }
  // the quest's rule, in words, with what the party breaks and (for a short list) the units themselves
  function ruleBox(full) {
    const r = rule(), solo = fight()?.solo;
    if (!r && !solo) return null;
    const bad = problems(D.PR, r, st.slots, st.friend), ids = r?.only?.u && r.only.u.length <= 24 ? r.only.u : null;
    return h('div.trule', { 'data-bad': bad.length ? '1' : null, role: 'status' },
      h('p.trule-t', h('b', 'Party rule: '), r ? r.say : '', solo ? `${r ? ' ' : ''}Its missions ask for no companion, so no friend is picked.` : ''),
      ids && full ? h('div.trec-row', ids.map(id => D.ui.byId.get(id)).filter(Boolean).map(u => h('a.trec-u', { href: `#/unit/${u.id}`, title: u.name }, img(u.icon, '', { w: 56, h: 38, cls: 'uic' }), h('span.trec-n', nm(u.name)), owned.has(u.id) ? h('span.tp-mine', 'Owned') : null))) : null,
      bad.length ? h('ul.trule-b', bad.map(x => h('li', x.m ? [h('b', nm(x.m.name)), `: ${x.t}`] : x.need ? `${x.need.map(id => D.ui.byId.get(id)?.name || id).join(' or ')} must be in the party` : x.t))) : st.slots.some(Boolean) && r ? h('p.trule-ok', '✓ Everyone in the party may join.') : null);
  }
  /* ---------- gear: the best set for each member's job (gearview.js) ---------- */
  let gearN = 0;
  async function runGear({ only = null, quiet = false } = {}) {
    if (st.gear === 'no' && !only) return;
    const me = ++gearN, list = st.slots.filter(Boolean), needs = needsNow(), c = ctx(needs), was = list.map(m => [m, jclone(m.builds), m.b, m.job]);
    if (!list.length) return;
    const say = t => put(gearEl, h('p.tgear-w', { role: 'status' }, t));
    say('Choosing gear…');
    const copyOf = m => m.cp || { f: formOfTier(m.tier) || m.u.maxRarity || m.u.rarity, ...(String(m.tier).startsWith('NV') && +String(m.tier)[2] ? { ex: +String(m.tier)[2] } : {}) };
    let got;
    try {
      got = await pickGear(list, { mode: st.gear === 'own' ? 'own' : 'all', cap: capOn() ? CAP : null, rule: rule(), ctx: c, ev: fightOf(fight()), friend: st.friend, copyOf, onStep: (i, n, m) => { if (me === gearN) say(`Choosing gear: ${m.name} (${i + 1} of ${n})…`); } });
    } catch (e) { console.error(e); put(gearEl); toast('The gear could not be chosen.'); return; }
    if (me !== gearN) return; // asked again meanwhile
    for (const [m, g] of got) {
      // beside the unit's own builds, never over them
      // a weapon it picks again keeps the enhancements the reader gave it
      const had = (m.builds || []).flatMap(b => Object.entries(b.en || {}).map(([s, e]) => [b.eq?.[s], e])).filter(x => x[0]);
      for (const s of ['1', '2']) { const e = had.findLast(x => x[0] === g.build.eq?.[s]); if (e) (g.build.en ??= {})[s] = [...e[1]]; }
      const l = (m.builds || []).filter(b => b.n !== BUILD && Object.keys(b).some(k => k !== 'n'));
      m.cp ??= copyOf(m); m.builds = [...l, g.build]; m.b = l.length; delete m.totals;
    }
    await draw();
    if (!quiet) undoToast(`Gear chosen for ${got.size} unit${got.size === 1 ? '' : 's'}`, () => { for (const [m, b, i, j] of was) { m.builds = b; m.b = i; m.job = j; delete m.totals; } draw(); });
  }
  // everything off: an empty build of its own, so the unit's other builds (in game, Auto-pick) stay to go back to (owner, 2026-12-18)
  const BARE = 'No gear', wearing = m => wears(m?.builds?.[m.b || 0]);
  const bare = m => { const l = (m.builds || []).filter(b => b.n !== BARE); m.builds = [...l, { n: BARE }]; m.b = l.length; delete m.totals; };
  function unequip(list, quiet) {
    const on = list.filter(wearing), was = on.map(m => [m, m.builds, m.b]);
    if (!on.length) return;
    gearN++; // a search still running must not dress them again
    put(gearEl); gearSig = null;
    on.forEach(bare); draw();
    if (!quiet) undoToast(on.length === 1 ? `${on[0].name}'s equipment removed` : `Equipment removed from ${on.length} units`, () => { for (const [m, l, b] of was) { m.builds = l; m.b = b; delete m.totals; } draw(); });
  }
  let gearSig = null;
  function drawGear() {
    const list = st.slots.map((m, i) => ({ m, i })).filter(x => hasGear(x.m)), sig = JSON.stringify(list.map(({ m, i }) => [i, m.id, m.builds[m.b || 0]]));
    if (sig === gearSig && gearEl.firstChild && !gearEl.querySelector('.tgear-w')) return;
    gearSig = sig;
    if (!list.length) { put(gearEl); return; }
    gearPanel(list, { stats: async m => memberStats(m, await load(unitFile(m.id))), open: openSlot, bare: m => unequip([m]), job: (m, j) => { m.job = j; runGear({ only: m, quiet: true }); } }).then(el => {
      if (gearSig !== sig) return;
      const was = gearEl.querySelector('details')?.open ?? true;
      put(gearEl, h('details.tgear-box', { open: was || null }, h('summary.sh.tready-h', h('span.gem', { 'aria-hidden': 'true' }), h('span.sh-t', 'Gear for this party'), h('span.pill', { 'data-tone': 'gold' }, `${list.length} equipped`)), el));
    });
  }
  async function runAuto() {
    const r = rule(), full = poolFor(st.pool, 3), pool = allowed(full);
    if (r?.fixed) { toast('The game sets the party for this quest.'); return; }
    if (full.length && !pool.length) { toast(`None of your units may join this quest. ${r.say} Pick from Every unit to plan for it.`); return; }
    if (!pool.length) { toast(st.pool === 'save' ? 'Your save has no units this companion knows.' : 'My box is empty: add units in My Box, or auto-pick from Every unit.'); return; }
    const needs = needsNow(), c = ctx(needs);
    const before = { slots: st.slots.slice(), friend: st.friend, lead: st.lead };
    // a unit the quest asks for goes in first and stays; a kept unit that may not join leaves its slot
    const slots = st.slots.map(m => (m?.pin && !bars(m) ? m : null)), asked = [], lacking = [];
    for (const need of r?.need || []) {
      if (slots.some(m => m && need.includes(m.id))) continue;
      const m = pool.find(x => need.includes(x.id)), k = slots.indexOf(null);
      if (!m) { lacking.push(need.map(id => D.ui.byId.get(id)?.name || id).join(' or ')); continue; }
      if (k >= 0) { slots[k] = { ...m, pin: true }; asked.push(k); }
    }
    const picked = autoPick(slots, fight()?.solo ? null : st.friend && !barredHere(st.friend, true) ? st.friend : null, pool, friendPool(), needs, c, st.fillFriend && !fight()?.solo, { chains: chainsOf });
    for (const k of asked) picked.team[k] = { ...picked.team[k], pin: false };
    // each slot its own member: two copies of one unit must not share their builds
    st.slots = picked.team.map(m => (m ? { ...m, ...(m.cp ? { cp: jclone(m.cp) } : {}), ...(m.builds ? { builds: jclone(m.builds) } : {}), owned: ownedUnitIds().has(m.id) } : null));
    st.friend = picked.friend;
    friendFor = null; // once more with the new leader's skill
    st.lead = 0; // the leader goes back to the unit in front
    await draw();
    if (st.gear !== 'no') await runGear({ quiet: true });
    const lowLv = st.slots.filter(m => m?.cp && (m.cp.lv || 999) < levelCapOf(m.cp.f)).length;
    undoToast(`Picked ${st.slots.filter(Boolean).length} units${st.friend && !before.friend ? ' and a friend' : ''}${st.gear !== 'no' ? ' with their gear' : ''}${lacking.length ? ` · you don't have ${lacking.join(', ')}, which this quest asks for` : ''}${lowLv ? ` · ${lowLv} need levelling (see Getting the team ready)` : ''}`, () => { st.slots = before.slots; st.friend = before.friend; st.lead = before.lead; draw(); });
  }
  function undoToast(msg, undo) {
    document.querySelectorAll('.toast.undo').forEach(t => t.remove());
    const t = h('div.toast.undo', { role: 'status' }, msg, h('button.linkbtn', { type: 'button', onclick() { undo(); t.remove(); } }, 'Undo'));
    document.body.append(t);
    requestAnimationFrame(() => t.classList.add('in'));
    setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, 5000);
  }

  /* ---------- the slot sheet: which copy, its whole build (the same editor as My Box), keep, remove ----------
     Changes here belong to this team: they are kept with the party (and with a saved team), and change the unit in
     My Box or the save copy only when "Save to the unit" is pressed. */
  const formOfTier = t => (!t || t === 'all' ? null : String(t).startsWith('NV') ? 'NV' : `${t}★`);
  function openSlot(i) {
    const isF = i === 'f';
    let sheetDrawn = null; // the friend as the sheet opened, to see whether the reader changed it
    const cur = () => (isF ? st.friend : st.slots[i]);
    const setM = v => { if (isF) st.friend = v; else st.slots[i] = v; };
    const profs = D.profiles(cur().id);
    // a plan (a unit you don't own, or the friend) still gets a working copy and a build to edit
    const ensure = m => { if (!m.cp) m.cp = { f: formOfTier(m.tier) || m.u.rarity, ...(String(m.tier).startsWith('NV') && +String(m.tier)[2] ? { ex: +String(m.tier)[2] } : {}) }; if (!m.builds?.length) { m.builds = [{ n: 'Build 1' }]; m.b = 0; } return m; };
    ensure(cur());
    if (isF) sheetDrawn = JSON.stringify([st.friend.cp, st.friend.builds]);
    const body = h('div.tsheet-body');
    const head = h('div.bd-head');
    let sheetN = 0;
    const drawSheet = async () => {
      const me = ++sheetN, m = cur();
      const mine = [...saveCopies(), ...boxCopies()].filter(c => c.uid === m.id);
      put(head, img(m.u.icon, '', { w: 56, h: 38, cls: 'uic' }), h('div', h('p.bd-t', nm(m.name)), h('p.dim.small', `${isF ? 'Friend unit' : `Slot ${i + 1}`} · ${m.src === 'save' ? 'from your save' : m.src === 'box' ? 'from My box' : m.owned ? 'a plan (you own this unit)' : 'a plan (not owned)'}`)));
      const which = h('div.fgroup', { role: 'group', 'aria-label': 'Which copy' }, h('span.fg-l', 'Which copy'),
        h('div.fg-chips',
          mine.map(c => h('button.chip.sm', { type: 'button', 'aria-pressed': String(m.ck === c.key), onclick() { setM(ensure(fromCopy(D, c, { friend: isF, pin: m.pin }))); draw(); drawSheet(); } },
            `${c.src === 'save' ? 'Save' : 'Box'} · ${c.f}${c.ex ? ` EX${c.ex}` : ''} · Lv ${c.lv || levelCapOf(c.f)}`)),
          h('button.chip.sm', { type: 'button', 'aria-pressed': String(!m.ck), onclick() { const n = member(D, m.id, m.tier, { friend: isF, pin: m.pin, owned: owned.has(m.id) }); n.cp = jclone(m.cp); n.builds = jclone(m.builds); n.b = m.b; setM(n); draw(); drawSheet(); } }, 'Plan')),
        h('p.dim.small', 'A plan starts from the unit itself; a copy starts from what that copy has. Either way, changes made here stay with this team.'));
      const target = {
        copy: () => { const x = cur(); return { ...jclone(x.cp), builds: jclone(x.builds), b: x.b || 0 }; },
        update: fn => {
          const x = cur(), c = target.copy();
          fn(c);
          const now = c.builds?.[c.b || 0];
          if (now?.hand) delete now.hand; // why auto-pick left a hand empty: no longer its set
          if (now?.n === BARE && wears(now)) now.n = 'My set'; // something put on by hand: no longer "No gear"
          x.cp = Object.fromEntries(DETAIL.filter(k => c[k] != null).map(k => [k, c[k]]));
          x.builds = c.builds; x.b = c.b || 0;
          const t = tierOf(x.cp, profs), nm = member(D, x.id, t);
          if (nm) Object.assign(x, { tier: nm.tier, p: nm.p, pow: nm.pow });
          delete x.totals;
          draw(); drawFoot();
        },
      };
      const { copyEditor } = await import('./boxunit.js');
      const editor = await copyEditor(m.u.forms ? m.u : await load(unitFile(m.id)), target, { owned: ownedItems(), compact: true, outBy: capOn() ? CAP : null });
      if (me !== sheetN) return; // another copy was picked while this one loaded
      const brings = h('details.tsheet-roles', h('summary', 'What it brings to a team'), h('div', h('p.dim.small', 'Reading its skills…')));
      brings.addEventListener('toggle', () => { if (brings.open) bringsList(cur()).then(n => put(brings.lastChild, n)); }, { once: true });
      const lock = h('label.tlock', h('input', { type: 'checkbox', role: 'switch', checked: m.pin || null, onchange(e) { const x = cur(); x.pin = e.target.checked; if (isF) x.auto = !x.pin; drawFoot(); draw(); } }),
        h('span', h('b', isF ? 'Lock this friend' : 'Lock in this party'), h('span.dim', isF ? 'Auto-pick and the app keep this friend instead of finding another.' : 'Auto-pick never swaps this unit out; it fills the other slots around it. Its gear can still be changed.')));
      put(body, which, lock, editor, brings);
      drawFoot();
    };
    const saveBtn = () => {
      const m = cur();
      if (!m.ck) return null;
      return h('button.btn.sm.gold', { type: 'button', onclick() {
        const nb = jclone(m.builds[m.b || 0]);
        updateCopy(m.ck, x => {
          for (const k of ['f', 'fid', 'ex', 'lv', 'pots', 'doors']) { if (m.cp[k] != null) x[k] = jclone(m.cp[k]); else delete x[k]; }
          x.builds = buildsOf(x);
          const j = x.builds.findIndex(y => y.n === nb.n);
          if (j >= 0) x.builds[j] = nb; else x.builds.push(nb);
          x.b = j >= 0 ? j : x.builds.length - 1;
        });
        toast(`Saved "${nb.n}" to ${m.name} in ${m.src === 'save' ? 'your save units (kept beside the save)' : 'My box'}`);
      } }, 'Save to the unit');
    };
    const foot = h('div.bd-foot.tsheet-foot');
    const drawFoot = () => put(foot,
      h('div.tsheet-acts',
        h('button.btn.sm', { type: 'button', onclick() { dlg.close(); openPicker(i); } }, 'Change unit'),
        h('button.btn.sm.ghost', { type: 'button', disabled: !wearing(cur()) || null, title: 'Takes off equipment, materia, esper and vision card. The unit\'s other builds are kept.', onclick() { unequip([cur()], true); drawSheet(); } }, 'Remove equipment'),
        isF && !cur().auto && !cur().pin ? h('button.btn.sm', { type: 'button', onclick() { st.friend = null; st.fillFriend = true; dlg.close(); } }, 'Find the best friend') : null,
        h('button.btn.sm.ghost', { type: 'button', onclick() { setM(null); if (isF) st.fillFriend = false; dlg.close(); } }, isF ? 'Remove friend' : 'Take out of party')),
      saveBtn(),
      h('a.btn.sm', { href: `#/unit/${cur().id}`, onclick() { dlg.close(); } }, 'Open unit page'),
      h('button.btn.sm', { type: 'button', onclick() { dlg.close(); } }, 'Done'));
    const dlg = h('dialog.boxdlg.tsheet.tbuild', { 'aria-label': `${cur().name}: ${isF ? 'friend unit' : `slot ${i + 1}`}` }, head, body, foot);
    // only its buttons (and Escape / Back) close it, like every pop-up in the app
    dlg.addEventListener('close', () => {
      dlg.remove();
      // a friend whose copy or build the reader changed is theirs: it stays
      if (isF && st.friend?.auto && st.friend.builds && sheetDrawn && JSON.stringify([st.friend.cp, st.friend.builds]) !== sheetDrawn) st.friend.auto = false;
      draw();
    });
    document.body.append(dlg);
    drawFoot();
    dlg.showModal();
    drawSheet();
  }
  const levelCapOf = f => G.cfg.box?.levelCap?.[f] || 120;
  // what one unit brings: each role at Light or better, with the effect line behind it
  async function bringsList(m) {
    const notes = await load(`data/team/${m.id}.json`) || {};
    const key = Object.keys(notes).find(k => k.split(' ').includes(m.tier));
    const why = key ? notes[key] : {};
    const fams = T.families.filter(f => (m.p.lv[f.id] || 0) > 0).sort((a, b) => m.p.lv[b.id] - m.p.lv[a.id]);
    if (!fams.length) return h('p.dim', 'No team role was read from its skills.');
    return h('ul.tbr', fams.map(f => h('li',
      h('span.tbr-h', famIcon(f), h('b', f.label), pips(m.p.lv[f.id])),
      why[f.id] ? h('span.tbr-w', why[f.id]) : null,
      f.id === 'pdps' || f.id === 'mdps' ? h('span.tbr-w.dim', `Damage power ${f.id === 'pdps' ? m.p.powP : m.p.powM} of 100 (a rough guide)${(f.id === 'pdps' ? m.p.elsP : m.p.elsM).length ? ` · ${(f.id === 'pdps' ? m.p.elsP : m.p.elsM).map(e => elCfg(e).label).join(', ')}` : ''}`) : null)),
    m.p.imb.length ? h('li', h('span.tbr-w', `Imbues: ${m.p.imb.map(e => elCfg(e).label).join(', ')}`)) : null,
    Object.keys(m.p.imp).length ? h('li', h('span.tbr-w', `Imperils: ${Object.entries(m.p.imp).map(([e, p]) => `${elCfg(e).label} ${p}%`).join(', ')}`)) : null,
    m.p.own.length ? h('li', h('span.tbr-w', `Own killers: ${m.p.own.join(', ')}`)) : null);
  }

  /* ---------- the unit picker ---------- */
  function openPicker(i) {
    const isF = i === 'f';
    let tab = isF ? 'all' : st.pool;
    let type = null, q = '', shown = 40;
    const needs = needsNow(), c = ctx(needs);
    let ways = { chains: chainsOf };
    if (isF) waysOf().then(w => { ways = w; drawList(); });
    const others = () => party().filter(m => m !== (isF ? st.friend : st.slots[i]));
    const listEl = h('ul.tpick'), countEl = h('p.status-line', { role: 'status' });
    const input = h('input.search-in.local', { type: 'search', placeholder: 'Search by name', 'aria-label': 'Search units', autocomplete: 'off', enterkeyhint: 'search' });
    const tabsEl = h('div.fg-chips'), typesEl = h('div.fg-chips');
    onInput(input, () => { q = input.value; shown = 40; drawList(); });
    const drawTabs = () => {
      put(tabsEl, ...poolTabs().map(([v, tx]) => h('button.chip', { type: 'button', 'aria-pressed': String(tab === v), onclick() { tab = v; shown = 40; drawTabs(); drawList(); } }, tx)));
      put(typesEl, ...TYPES.map(ty => h('button.chip.sm', { type: 'button', 'aria-pressed': String(type === ty), onclick() { type = type === ty ? null : ty; shown = 40; drawTabs(); drawList(); } }, ty)));
    };
    const drawList = () => {
      let pool = poolFor(tab, isF ? 1 : 3);
      if (!q.trim()) pool = isF && !rule()?.friend ? pool : allowed(pool); // a search still finds the others, marked as not allowed
      if (type) pool = pool.filter(m => typesOf(m.p, 3).includes(type));
      const base = score(others(), needs, c);
      const taken = new Set(others().filter(m => !m.friend).map(m => m.key));
      let list;
      if (q.trim()) {
        const by = new Map(pool.map(m => [m.ck || m.id, m]));
        list = search(pool.map(m => ({ id: m.ck || m.id, name: m.name, words: [m.u.role, ...typesOf(m.p, 3)] })), q).map(r => by.get(r.entry.id));
      } else if (isF) {
        list = rankFriends(st.slots, pool, needs, c, ways).map(x => x.m);
      } else {
        list = pool.map(m => [m, score([...others(), isF ? { ...m, friend: true } : m], needs, c) - base]).sort((a, b) => b[1] - a[1] || b[0].pow - a[0].pow).map(([m]) => m);
      }
      countEl.textContent = list.length ? `${fmt.num(list.length)} units${capOn() ? ` out by ${fmt.date(CAP.date, true)}` : ''}${q.trim() ? '' : isF ? ', the best match for this party and fight first' : ', best fit for this party first'}` : '';
      put(listEl, ...(list.length ? list.slice(0, shown).map(m => {
        const no = barredHere(m, isF), dup = !isF && !no && (rule()?.nodup ? taken.has(m.key) : m.ck ? others().some(x => x.ck === m.ck) : false);
        const gain = score([...others(), isF ? { ...m, friend: true } : m], needs, c) - base;
        return h('li', h('button.tprow', { type: 'button', disabled: dup || no || null, onclick() {
          const nm = { ...m, friend: isF, owned: ownedUnitIds().has(m.id), pin: false, auto: false };
          if (isF) st.friend = nm; else st.slots[i] = nm;
          dlg.close(); draw();
        } },
        img(m.u.icon, '', { w: 56, h: 38, cls: 'uic' }),
        h('span.tp-t', h('b', nm(m.name)), h('span.dim', ` ${tierLabel(m.tier)}${m.ck && m.cp?.lv ? ` Lv ${m.cp.lv}` : ''}`), tab === 'all' && owned.has(m.id) ? h('span.tp-mine', 'Owned') : null,
          h('span.tp-types', typesOf(m.p, 3).map(typePill), no ? h('span.tp-no', no) : dup ? h('span.dim.small', ' Already in the party') : null)),
        h('span.tp-gain', { title: 'How much this unit adds to the fit' }, gain > 0.05 ? `+${Math.round((gain / Math.max(1, maxOf(needs))) * 100)}%` : '')));
      }) : [h('li.dim', tab === 'all' ? 'No unit matches.' : 'None of your units match. Try Every unit.')]),
      list.length > shown ? h('li', h('button.more-btn', { type: 'button', onclick() { shown += 60; drawList(); } }, `Show more (${fmt.num(list.length - shown)} left)`)) : null);
    };
    const dlg = h('dialog.boxdlg.tpicker', { 'aria-label': isF ? 'Pick a friend unit' : `Pick a unit for slot ${i + 1}` },
      h('p.bd-t', isF ? 'Pick a friend unit' : `Pick a unit for slot ${i + 1}`),
      h('p.dim.small', isF ? T.friend.say : 'Sorted by how much each unit adds to this party.'),
      isF ? null : tabsEl, typesEl, h('div.search.boxadd', input), countEl, listEl,
      h('div.bd-foot', h('span'), h('button.btn.sm', { type: 'button', onclick() { dlg.close(); } }, 'Close')));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    drawTabs(); drawList();
    dlg.showModal();
    input.focus();
  }

  /* ---------- the event: picker, bosses, what to bring, recommendations ---------- */
  let evIdx = null;
  const evQuery = { q: '' };
  async function evIndex() { return (evIdx ??= rows(await load('data/team-events.json')).filter(r => r.server !== 'EO' || isOffline()).sort((a, b) => cmp(String(b.start), String(a.start)))); }
  function drawEvent(needs, c, ms) {
    if (!EV) return drawEventPicker();
    const g = EV.groups[st.d];
    put(evEl, 
      h('div.tev-head',
        h(EV.key.startsWith('q-') ? 'span.tev-ban' : 'a.tev-ban', EV.key.startsWith('q-') ? {} : { href: `#/event/${EV.key}` }, bannerImg(artFor(EV.key, (evIdx || []).find(r => r.id === EV.key)?.banner), EV.title, false, EV.title)),
        h('div.tev-t', h('p.tev-name', EV.title), h('div.tev-acts', EV.key.startsWith('q-') ? null : h('a.btn.sm', { href: `#/event/${EV.key}` }, 'Event page'),
          h('button.btn.sm.ghost', { type: 'button', onclick() { st.ev = null; EV = null; draw(); } }, 'Change event')),
          capBox(),
          capOn() ? h('p.small.dim', `${fmt.num(allPool().length)} of ${fmt.num(everyUnit().length)} units were out by then on the ${CAP.server === 'JP' ? 'Japan' : 'Global'} server. The pickers, Auto-pick, the friend and the recommendations keep to them, at the stars they had.`) : null)),
      EV.groups.length > 1 ? h('div.fgroup', { role: 'group', 'aria-label': 'Difficulty or stage' }, h('span.fg-l', 'Difficulty / stage'),
        h('div.fg-chips', EV.groups.map((x, j) => h('button.chip', { type: 'button', 'aria-pressed': String(j === st.d), onclick() { st.d = j; draw(); } }, x.label)))) : null,
      ruleBox(true),
      g.bosses.length ? h('div.tbosses', g.bosses.map(bossCard)) : h('p.dim', EV.bonus?.length ? 'This event lists bonus units but no boss.' : 'No boss data for this quest: what to bring is an all-round party.'),
      h('h3.sub', 'What to bring'),
      bringRows(needs, c, ms),
      h('h3.sub', 'Recommended types'),
      typePlan(needs),
      h('h3.sub', 'Recommended units'),
      recUnits(needs, c),
      EV.bonus?.length ? [h('h3.sub', 'Event bonus units'), bonusList(EV.bonus)] : null,
      h('p.fine', EV.wiki ? 'Boss data from the event\'s wiki page. The wiki does not list every attack, and the game may have changed a fight later: treat this as a starting point.' : 'Boss levels, HP, weaknesses and race from Exvius Offline\'s own files; they don\'t say how a boss attacks.', fight()?.rule || fight()?.solo ? ' Who can join comes from the game\'s own rules.' : ''));
  }
  async function drawEventPicker() {
    const idx = await evIndex();
    if (EV) return; // an event was chosen while the list loaded
    const input = h('input.search-in.local', { type: 'search', placeholder: `Search ${fmt.num(idx.length)} events and quests`, 'aria-label': 'Search events', value: evQuery.q, autocomplete: 'off', enterkeyhint: 'search' });
    const list = h('ul.tevlist');
    const fill = () => {
      const q = input.value.trim();
      evQuery.q = q;
      const res = q ? search(idx.map(r => ({ id: r.id, name: r.title, words: [r.server, r.races, r.weak, r.labels] })), q).map(x => idx.find(r => r.id === x.entry.id)) : idx;
      put(list, ...res.slice(0, 12).map(r => h('li', h('button.tevrow', { type: 'button', async onclick() { st.ev = r.id; st.d = null; await loadEvent(); draw(); } },
        bannerImg(artFor(r.id, r.banner), '', false, r.title),
        h('span.tev-rt', h('b', r.title), h('span.dim.small', [r.start ? fmt.date(r.start, true) : null, { JP: 'Japan', GL: 'Global', EO: 'Exvius Offline' }[r.server], r.bosses ? `${r.bosses} boss${r.bosses === 1 ? '' : 'es'}` : null, r.bonus ? `${r.bonus} bonus units` : null].filter(Boolean).join(' · ')), r.rule ? h('span.tp-no', 'Only some units can join') : null,
          h('span.tev-els', (r.weak ? r.weak.split(',') : []).map(e => img(elCfg(e).icon, `Weak to ${elCfg(e).label}`, { w: 20, h: 20, cls: 'elic' })), r.races ? h('span.dim.small', ` ${r.races.replace(/,/g, ', ')}`) : null))))),
      res.length > 12 ? h('li.dim.small', `${fmt.num(res.length - 12)} more: search to narrow`) : null);
      if (!res.length) put(list, h('li.dim', 'No event matches.'));
    };
    onInput(input, fill);
    fill();
    put(evEl, why('Pick an event to see its bosses, what to bring, and the types and units that suit it. Auto-pick then builds for that fight.'), h('div.search.boxadd', input), list);
  }
  function resChip(e, v) {
    const weak = typeof v === 'number' && v < 0, immune = v === 'null' || v >= 100;
    return h('span.tres', { 'data-s': weak ? 'weak' : immune ? 'immune' : v > 0 ? 'resist' : 'zero', title: `${elCfg(e).label}: ${v === 'null' ? 'immune' : `${v > 0 ? '+' : ''}${v}%`}` },
      img(elCfg(e).icon, '', { w: 22, h: 22 }), h('span', v === 'null' ? 'Null' : `${v > 0 ? '+' : ''}${v}%`));
  }
  function bossCard(b) {
    const a = b.abil;
    const dmgN = a.phys + a.mag + a.hyb;
    const immune = Object.entries(b.ail).filter(([, v]) => v === 'null').map(([k]) => k);
    return h('article.tboss',
      h('div.tboss-h', h('b.tboss-n', nm(b.name)), b.race ? pill(b.race, 'violet') : null, b.level ? h('span.dim.small', `Lv ${b.level}`) : null, b.hp ? h('span.small', h('b.num', fmt.compact(b.hp)), ' HP') : null),
      Object.keys(b.res).length ? h('div.tres-row', Object.entries(b.res).sort((x, y) => (x[1] === 'null' ? 999 : x[1]) - (y[1] === 'null' ? 999 : y[1])).map(([e, v]) => resChip(e, v))) : h('p.small.dim', 'No element resistances listed.'),
      immune.length ? h('p.small', h('span.dim', 'Immune to '), immune.map(x => ailCfg(x).label).join(', ')) : null,
      b.other ? h('p.small.dim', b.other) : null,
      a.n ? h('p.small', `${a.n} listed attacks`, dmgN ? `: ${a.phys} physical, ${a.mag} magic${a.hyb ? `, ${a.hyb} hybrid` : ''}` : '', a.fixed ? `, ${a.fixed} fixed` : '', a.aoe ? ` · ${a.aoe} hit the whole party` : '',
        a.use?.normal ? ` · normal attacks (physical), up to ${a.use.normal[1]} a turn` : '',
        a.ails.length ? ` · inflicts ${a.ails.map(x => (ailCfg(x).label || x).toLowerCase()).join(', ')}` : '', a.dispel ? ' · removes buffs' : '', a.death ? ' · can KO outright' : '')
        : h('p.small.dim', a.tips ? 'The wiki lists none of its attacks, but its tips say how it fights:' : EV.wiki ? 'The wiki lists none of its attacks.' : 'How it attacks isn\'t in the data.'),
      // attacks the wiki lists for the same boss elsewhere (another difficulty of this event, a rerun, the Japan page)
      a.from ? h('p.small.dim', ...(a.from[0] === EV.key ? [`Attacks as the wiki lists them for its ${a.from[2]} fight on this event.`]
        : ['Attacks from the wiki page of ', h('a', { href: `#/event/${a.from[0]}` }, a.from[1]), ', where the same boss appears.'])) : null,
      a.tips ? h('ul.small.tips', a.tips.lines.map(l => h('li', l))) : null,
      a.pattern?.length ? h('details.tatk', h('summary', 'How it fights'), h('ul.small', a.pattern.map(l => h('li', { class: l.startsWith('  ') ? 'ind' : null }, l.trim()))) ) : null,
      a.list?.length ? h('details.tatk', h('summary', `Attacks (${a.list.length})`),
        // one entry per attack (a five-column table broke words on phones): the name with its target, type and element, then the effect
        h('ul.tatk-l', a.list.map(([name, eff, tgt, type, el]) => h('li', h('b', nm(name)), [tgt, type, el].filter(Boolean).length ? h('span.tatk-tags', [tgt, type, el].filter(Boolean).join(' · ')) : null, eff ? h('p', eff) : null)))) : null);
  }
  const needLabel = n => (n.k === 'chain' ? 'Two hitters that chain' : n.k === 'fam' ? fam(n.fam).label + (n.party ? ' for the whole party' : '') + (n.min >= 3 ? ' (Strong)' : '') : n.k === 'el' ? `${elCfg(n.el).label} damage` : n.k === 'race' ? `Killers vs ${n.races.join(', ')}` : n.k === 'dmg' ? 'Strong damage dealers' : n.k === 'reflect' ? 'Damage that isn\'t reflected' : n.k === 'bonus' ? 'Event bonus units' : n.k === 'avoid' ? `Avoid ${elCfg(n.el).label}-only hitters` : n.k);
  function bringRows(needs, c, ms) {
    const sorted = [...needs].sort((a, b) => b.w - a.w);
    return h('ul.tbring', sorted.map(n => {
      const r = meet(n, ms, c);
      const state = n.k === 'avoid' ? (r.by.length ? 'gap' : 'note') : !ms.length ? 'open' : r.s >= 0.99 ? 'have' : r.s > 0.3 ? 'part' : 'gap';
      const word = { have: 'Covered', part: 'Partly', gap: n.k === 'avoid' ? 'Check' : 'Missing', note: 'Fine', open: 'Needed' }[state];
      return h('li.tbring-r', { 'data-s': state },
        h('span.tbring-m', { 'aria-hidden': 'true' }),
        h('div', h('p.tbring-t', n.k === 'fam' ? famIcon(fam(n.fam)) : n.k === 'el' || n.k === 'avoid' ? img(elCfg(n.el).icon, '', { w: 20, h: 20, cls: 'elic' }) : null, h('b', needLabel(n)), h('span.tbring-w', word)),
          n.why ? h('p.tbring-why', n.why) : null,
          ms.length && r.by.length ? h('p.tbring-by', h('span.dim', n.k === 'avoid' ? 'Only hits resisted elements: ' : 'In this party: '), r.by.map(m => m.name).join(', ')) : null,
          ms.length && !r.by.length && n.k !== 'avoid' ? h('p.tbring-by.dim', 'Nobody in this party brings it.') : null));
    }));
  }
  // the types the needs call for: two damage dealers, then the three heaviest support jobs
  function typePlan(needs) {
    const w = Object.fromEntries(TYPES.map(t => [t, 0]));
    for (const n of needs) {
      if (n.k === 'fam') w[fam(n.fam).type] += n.w;
      else if (n.k === 'dmg' || n.k === 'el' || n.k === 'race' || n.k === 'reflect') w.DPS += n.w;
    }
    const sup = TYPES.filter(t => t !== 'DPS').sort((a, b) => w[b] - w[a]).slice(0, 3);
    const els = needs.filter(n => n.k === 'el').map(n => elCfg(n.el).label);
    const races = needs.find(n => n.k === 'race')?.races || [];
    const plan = [...sup.map(t => [t, null]), ['DPS', els.length ? els.slice(0, 2).join(' or ') : null], ['DPS', races.length ? `${races[0]} killers help` : null]];
    return h('div',
      h('ol.tplan', plan.map(([t, note], j) => h('li', h('span.tplan-n', String(j + 1)), typePill(t), h('span.small', cfg().types[t]?.say || ''), note ? h('span.small.dim', ` · ${note}`) : null)),
        h('li', h('span.tplan-n', 'F'), typePill('DPS'), h('span.small', 'Friend: the strongest hitter you can borrow'))),
      h('p.fine', 'Many units do two jobs: a tank that mitigates or a healer that buffs frees a slot for more damage.'));
  }
  function recUnits(needs, c) {
    const all = allPool();
    const own = ownedUnitIds();
    const groups = [];
    const weighed = t => needs.filter(n => n.k === 'fam' && fam(n.fam).type === t);
    for (const t of TYPES) {
      let rank;
      if (t === 'DPS') rank = m => dmgOf(m, c) + (c.races.length && m.p.own.some(r => c.races.includes(r)) ? 5 : 0);
      else {
        const ns = weighed(t);
        if (!ns.length || ns.reduce((a, n) => a + n.w, 0) < 1) continue;
        rank = m => ns.reduce((a, n) => a + n.w * Math.min(1.5, lvOf(m, n) / (n.min || 2)), 0) * 100 + m.pow * 0.2 + typesOf(m.p, 3).length;
      }
      const top = all.filter(m => rank(m) > 0 && (t === 'DPS' || typesOf(m.p, 3).includes(t))).map(m => [m, rank(m)]).sort((a, b) => b[1] - a[1]);
      if (!top.length) continue;
      const mine = top.filter(([m]) => own.has(m.id)).slice(0, 4);
      groups.push(h('div.trec',
        h('p.trec-h', typePill(t), h('span.small.dim', t === 'DPS' ? ' strongest for this fight' : ` for ${weighed(t).map(n => fam(n.fam).label.toLowerCase()).join(', ')}`)),
        h('div.trec-row', top.slice(0, 8).map(([m]) => recTile(m, own.has(m.id)))),
        mine.length ? h('p.small', h('span.dim', 'Best of yours: '), mine.map(([m]) => m.name).join(', ')) : h('p.small.dim', 'You have none of these yet.')));
    }
    return h('div.trecs', groups, h('p.fine', 'Ranked from every unit in the game at its top form. Units you have (save or My box) are marked.'));
  }
  function recTile(m, mine) {
    return h('a.trec-u', { href: `#/unit/${m.id}`, title: `${m.name} ${tierLabel(m.tier)}` }, img(m.u.icon, '', { w: 56, h: 38, cls: 'uic' }), h('span.trec-n', nm(m.name)), mine ? h('span.tp-mine', 'Owned') : null);
  }
  function bonusList(list) {
    const own = ownedUnitIds();
    return h('div.trec-row', list.slice(0, 30).map(b => {
      const u = b.ids.map(id => D.ui.byId.get(id)).find(Boolean);
      const mine = b.ids.some(id => own.has(id));
      return h(u ? 'a.trec-u' : 'span.trec-u', u ? { href: `#/unit/${u.id}` } : {}, u ? img(u.icon, '', { w: 56, h: 38, cls: 'uic' }) : h('span.ph-ic', { 'aria-hidden': 'true' }), h('span.trec-n', nm(b.name)), h('span.tp-pct', `+${b.pct}%`), mine ? h('span.tp-mine', 'Owned') : null);
    }));
  }

  /* ---------- coverage ---------- */
  function pips(l) { return h('span.tpips', { 'data-l': l, title: LEVEL(l) }, h('span.tpips-d', { 'aria-hidden': 'true' }, [1, 2, 3].map(x => h('i', { class: x <= l ? 'on' : null }))), h('span.tpips-w', LEVEL(l))); }
  function famIcon(f) { return f.icon ? img(f.icon, '', { w: 22, h: 22, cls: 'famic' }) : null; }
  function drawCover(needs, c, ms) {
    const need = Object.fromEntries(needs.filter(n => n.k === 'fam').map(n => [n.fam, n]));
    const rowsL = T.families.map(f => {
      const prov = ms.filter(m => (m.p.lv[f.id] || 0) > 0).sort((a, b) => b.p.lv[f.id] - a.p.lv[f.id]);
      const l = prov.length ? prov[0].p.lv[f.id] : 0;
      const n = need[f.id];
      const ln = n ? Math.max(0, ...ms.map(m => lvOf(m, n))) : 0, state = !n ? '' : ln >= (n.min || 2) ? 'have' : l > 0 ? 'part' : 'gap';
      return h('li.tcov', { 'data-s': state, 'data-core': f.core ? '1' : null },
        h('span.tcov-f', famIcon(f), h('span.tcov-l', f.label), f.core ? h('span.tcov-core', 'core') : null),
        pips(l),
        h('span.tcov-by', prov.length ? prov.slice(0, 3).map(m => h('span.tcov-u', img(m.u.icon, '', { w: 28, h: 19, cls: 'uic' }), m.name, h('span.dim', ` ${LEVEL(m.p.lv[f.id])}`))) : h('span.dim', '—')),
        n ? h('span.tcov-need', `asks ${LEVEL(n.min || 2)}${n.party ? ', whole party' : ''}`) : null,
        h('details.tcov-why', h('summary', { 'aria-label': `About ${f.label}` }, '?'), h('p.small', f.why)));
    });
    put(covEl, why('The best level anyone in the party reaches for each job, and who brings it. Core jobs are what most fights need; "asks" is what the goal or event wants.'),
      h('ul.tcovs', rowsL));
  }

  /* ---------- damage, elements, killers ---------- */
  function drawDamage(c, ms) {
    const hitters = ms.map(m => [m, dmgOf(m, c)]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const elRow = G.cfg.elements.map(e => {
      const deal = ms.filter(m => m.p.els.includes(e.id)), imb = ms.some(m => m.p.imb.includes(e.id)), imp = Math.max(0, ...ms.map(m => m.p.imp[e.id] || 0));
      const st2 = c.weak.has(e.id) ? 'weak' : c.resist.has(e.id) ? 'resist' : '';
      return h('li.tel', { 'data-on': deal.length || imb || imp ? '1' : null, 'data-boss': st2 || null },
        // the icon beside one column of lines, however many there are (extra lines used to fall into the icon's column)
        img(e.icon, '', { w: 26, h: 26 }),
        h('span.tel-t', h('b', e.label),
          h('span.small', deal.length ? `${deal.length} hitter${deal.length > 1 ? 's' : ''}` : h('span.dim', 'no hitter')),
          imb ? h('span.small', 'imbue') : null, imp ? h('span.small', `imperil ${imp}%`) : null,
          st2 ? h('span.tel-boss', st2 === 'weak' ? 'Boss weak' : 'Boss resists') : null));
    });
    const races = [...new Set(ms.flatMap(m => [...Object.keys(m.p.kil), ...m.p.own]))];
    put(dmgEl, 
      why('Damage power is a rough 0–100 guide from each unit\'s strongest skill, its era and its job; gear, espers and chaining decide the real numbers. A boss weakness (×1.2) and own killers for its race (×1.1) multiply a hitter\'s bar, so it can pass 100.'),
      hitters.length ? h('ul.tbars', hitters.map(([m, v]) => h('li',
        h('span.tbar-n', nm(m.name), m.friend ? h('span.dim', ' (friend)') : ''),
        h('span.tbar', { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 120, 'aria-valuenow': Math.round(v), 'aria-label': `${m.name} damage power ${Math.round(v)}` }, h('span.tbar-f', { style: { width: `${Math.min(100, v)}%` } })),
        h('span.tbar-v', String(Math.round(v)))))) : h('p.dim', 'No damage dealer in the party yet.'),
      h('h3.sub', 'Elements'),
      h('ul.tels', elRow),
      h('h3.sub', 'Killers'),
      races.length ? h('p', races.map(r => pill(r, c.races.includes(r) ? 'green' : 'steel'))) : h('p.dim', 'No killer effects.'));
  }

  /* ---------- stats ---------- */
  function drawStats(ms) {
    const tot = STATS.map((s, i) => ms.reduce((a, m) => a + (m.totals ? m.totals[s].total : m.p.stats?.[i] || 0), 0));
    const missing = ms.filter(m => !m.totals && !m.p.stats).length;
    const built = ms.filter(m => m.totals).length;
    put(statEl, 
      why(built ? `Each unit's stats with its build (equipment, materia, passives, esper and vision card), added up for the party, against the six highest base stats in the game.` : 'Base stats at each unit\'s form, added up for the party, against the six highest in the game. Gear, espers and vision cards add a lot on top.'),
      h('ul.tstats', STATS.map((s, i) => h('li', h('span.tst-k', s), h('span.tbar', h('span.tbar-f', { 'data-s': s, style: { width: `${Math.min(100, (tot[i] / Math.max(1, D.best5[i])) * 100)}%` } })), h('span.tst-v', fmt.num(tot[i]))))),
      missing ? h('p.fine', `${missing} unit${missing > 1 ? 's have' : ' has'} no stats in the data.`) : null);
  }

  /* ---------- weak spots ---------- */
  function drawWeak(needs, c, ms) {
    if (!ms.length) { put(weakEl, h('p.dim', 'Add units to see what the party lacks.')); return; }
    const out = [];
    for (const f of T.families.filter(x => x.core && x.type !== 'DPS')) if (!ms.some(m => (m.p.lv[f.id] || 0) >= 2)) out.push(f.gap);
    if (!ms.some(m => m.p.lv.pdps >= 2 || m.p.lv.mdps >= 2)) out.push('No strong damage dealer.');
    for (const n of needs) {
      const r = meet(n, ms, c);
      if (n.k === 'el' && r.s < 0.5) out.push(`Little ${elCfg(n.el).label.toLowerCase()} damage, which this boss is weak to.`);
      if (n.k === 'fam' && n.fam === 'dispel' && r.s < 0.8) out.push(r.by.length ? 'Only a partial dispel for the buffs this boss gives itself.' : 'Nobody removes the buffs this boss gives itself.');
      if (n.k === 'fam' && n.party && r.s < 0.8 && ms.some(m => (m.p.lv[n.fam] || 0) >= 2)) out.push(`Your ${n.fam === 'ptank' ? 'physical' : 'magic'} cover protects one ally at a time, and most of that damage hits the whole party.`);
      if (n.k === 'reflect' && r.s < 0.5) out.push('Your damage is spells, which this boss reflects.');
      if (n.k === 'avoid' && r.by.length) out.push(`${r.by.map(m => m.name).join(', ')} only hit${r.by.length > 1 ? '' : 's'} with elements this boss resists.`);
      if (n.k === 'fam' && n.ails && !n.ails.every(a => ms.some(m => m.p.ails.includes(a)))) out.push(`Nothing cures or blocks ${n.ails.filter(a => !ms.some(m => m.p.ails.includes(a))).join(', ')}.`);
    }
    for (const x of problems(D.PR, rule(), st.slots, st.friend)) out.push(x.m ? `${x.m.name} can't join this quest: ${x.t.toLowerCase()}.` : `${x.t}.`);
    if (needs.some(n => n.k === 'chain') && ms.some(m => m.p.lv.pdps >= 2 || m.p.lv.mdps >= 2) && ms.length > 2 && !meet({ k: 'chain' }, ms, c).s) out.push('No two hitters share a chain family, so their damage doesn\'t multiply. A second copy of your best hitter would.');
    put(weakEl, out.length ? h('ul.tweak', [...new Set(out)].map(t => h('li', h('span.tweak-m', { 'aria-hidden': 'true' }, '!'), t))) : h('p', 'No clear weak spot for this party.'));
  }

  /* ---------- why each one is in ---------- */
  // how the friend works with the party, in a sentence
  function friendWhy(m, c, ways) {
    const t = together(m, st.slots, c, ways), out = [];
    if (t.chain) out.push(`chains with ${t.chain.m.id === m.id ? `your own ${t.chain.m.name}` : t.chain.m.name} (${t.chain.fams.slice(0, 2).join(', ')})`);
    if (t.gets) out.push(`hits with ${elCfg(t.gets.e).label.toLowerCase()}, which ${t.gets.m.name} weakens the enemy to by ${t.gets.pct}%`);
    if (t.gives && t.gives.e !== t.gets?.e) out.push(`weakens the enemy to ${elCfg(t.gives.e).label.toLowerCase()} by ${t.gives.pct}% for ${t.gives.m.name}`);
    if (t.led) out.push(`gets ${ways.lead.name}'s leader boost`);
    return out.length ? `With your party it ${out.length > 1 ? `${out.slice(0, -1).join(', ')} and ${out.at(-1)}` : out[0]}.` : null;
  }
  function drawWhy(needs, c, ms, ways = {}) {
    if (!ms.length) { put(whyEl, h('p.dim', 'Each unit\'s part in the party shows here.')); return; }
    const full = score(ms, needs, c), mx = Math.max(1, maxOf(needs));
    put(whyEl, h('ol.twhy', ms.map(m => {
      const without = ms.filter(x => x !== m);
      const adds = Math.round(((full - score(without, needs, c)) / mx) * 100);
      const bits = [];
      for (const n of [...needs].sort((a, b) => b.w - a.w)) {
        const r = meet(n, ms, c), r2 = meet(n, without, c);
        if (r.s - r2.s < 0.15) continue;
        if (n.k === 'fam') bits.push(`${fam(n.fam).label} (${LEVEL(m.p.lv[n.fam])})`);
        else if (n.k === 'el') bits.push(`${elCfg(n.el).label} damage`);
        else if (n.k === 'race') bits.push(`killers vs ${n.races.join(', ')}`);
        else if (n.k === 'chain') { const o = r.by.find(x => x !== m); if (o) bits.push(o.id === m.id ? 'a chain with its own second copy' : `a chain with ${o.name}`); }
        else if (n.k === 'dmg') bits.push(`damage (power ${Math.round(dmgOf(m, c))})`);
      }
      if (c.bonus.has(m.id)) bits.push(`an event bonus of +${c.bonus.get(m.id)}%`);
      const withTeam = m.friend ? friendWhy(m, c, ways) : null;
      return h('li.twhy-r',
        img(m.u.icon, '', { w: 56, h: 38, cls: 'uic' }),
        h('div', h('p.twhy-t', h('b', nm(m.name)), h('span.dim', ` ${tierLabel(m.tier)}${m.friend ? ' · friend' : ''}`), h('span.twhy-pts', adds > 0 ? `+${adds}% fit` : 'adds little')),
          h('p.small', bits.length ? `Brings ${bits.slice(0, 4).join(', ')}.` : m.friend && (withTeam || adds > 0) ? 'Your party covers every job already, so this friend is here to hit hard with it.' : adds > 0 ? 'Backs up jobs others already cover.' : 'Nothing another member does not already cover: a swap could help.'),
          withTeam ? h('p.small', withTeam) : null,
          h('p.tp-types', typesOf(m.p, 3).map(typePill))));
    })));
  }

  /* ---------- the leader skill (feedback 2026-12-08: it wasn't shown at all) ----------
     The unit set as party leader gives its leader skill to the party. Only NV forms have one in FFBE. Its lines say
     which allies it helps ("to all FFVIII allies", "to all Fire or FFBE allies"); each member is checked where the
     data allows: a series by the unit's game, an element by the elements it deals (an estimate: the game's own
     element group isn't in the data), and groups such as Clash of Wills or The Gathering can't be checked. */
  const leaderOf = async m => {
    if (!m || !String(m.tier).startsWith('NV')) return null;
    const d = await load(unitFile(m.id));
    return d?.leader?.effects?.length ? d.leader : null;
  };
  // the party leader: the slot the reader chose, else the first member with a leader skill
  const leaderAt = (members, skills) => members.find(x => x.i === st.lead) || members.filter((x, k) => skills[k])[0] || members[0];
  // does a party member belong to one target group? true / false / null (can't tell)
  const inGroup = (u, g) => {
    const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    // the game's own categories first: they are what a leader skill asks for
    D.cats ??= new Map([...(D.ui.cats || [])].map(c => [norm(c), c]));
    const cat = D.cats.get(norm(g)), mine = (u.kit || []).filter(t => t.startsWith('cat|'));
    if (cat && mine.length) return mine.includes(`cat|${cat}`);
    const el = (G.cfg.elements || []).find(e => e.label === g); // (cfg() here is the Team Builder's own settings)
    if (el) return (u.elements || []).includes(el.id);
    const o = norm(u.origin), t = norm(g);
    const series = (D.series ??= new Set(D.ui.list.map(x => norm(x.origin)).filter(Boolean)));
    if (series.has(t) || [...series].some(s => s.length > 6 && (s.endsWith(t) || t.endsWith(s)))) return !!o && (o === t || (o.length > 6 && (o.endsWith(t) || t.endsWith(o))));
    return null;
  };
  // the stat boosts each line gives, and to whom: "Increase ATK and MAG (500%) and DEF and SPR (200%) to all Fire allies"
  const boostsOf = L => (L?.effects || []).map(e => {
    const m = e.match(/^Increase (.+?) to all (.+?) allies/);
    if (!m) return null;
    const stats = [...m[1].matchAll(/((?:HP|MP|ATK|DEF|MAG|SPR)(?:(?:, | and | ?, and )(?:HP|MP|ATK|DEF|MAG|SPR))*) \((\d+)%\)/g)]
      .flatMap(([, s, p]) => s.split(/, | and |, and /).map(k => `${k.replace(/^and /, '')} +${p}%`));
    const any = !/ and /.test(m[2].replace(/, and /g, ', ')) || / or /.test(m[2]);
    const groups = m[2].split(/, or |, and |, | or | and /).map(s => s.trim()).filter(Boolean);
    return stats.length ? { text: e, stats, groups, any } : null;
  }).filter(Boolean);
  const getsBoost = (u, b) => {
    const r = b.groups.map(g => inGroup(u, g));
    if (b.any) return r.includes(true) ? true : r.includes(null) ? null : false;
    return r.includes(false) ? false : r.includes(null) ? null : true;
  };
  let leadN = 0;
  async function drawLeader(known) { // known: the members' leader skills, when they are loaded already
    const n = ++leadN;
    const members = st.slots.map((m, i) => (m ? { m, i } : null)).filter(Boolean);
    if (!members.length) { put(leadEl, h('p.dim', 'Add units to the party to choose a leader.')); return; }
    const skills = known || await Promise.all(members.map(x => leaderOf(x.m)));
    if (n !== leadN) return; // the party changed while loading
    const withSkill = members.filter((x, k) => skills[k]);
    const at = leaderAt(members, skills);
    const L = skills[members.indexOf(at)];
    const lines = (L?.effects || []).filter(e => !/^\[Requirement: Set as party leader\]$/.test(e));
    const boosts = boostsOf(L), who = getsBoost;
    const verdict = v => (v === true ? h('b.tl-yes', 'Gets it') : v === false ? h('span.tl-no', 'No') : h('span.tl-may', { title: 'This group is not in the companion\'s data' }, 'Can\'t tell'));
    const rowsFor = [...members.map(x => x.m), ...(st.friend ? [st.friend] : [])];
    put(leadEl,
      h('p.ab-t', 'The unit you set as party leader gives its leader skill to the party (in FFBE only NV forms have one). Choose the leader:'),
      h('div.tl-pick', { role: 'radiogroup', 'aria-label': 'Party leader' }, members.map((x, k) => h('button.chip', { type: 'button', role: 'radio', 'aria-checked': String(x === at), 'aria-pressed': String(x === at),
        onclick() { st.lead = x.i; save(); drawLeader(); drawParties(); } }, img(x.m.u.icon, '', { w: 28, h: 19 }), x.m.name, skills[k] ? h('span.tl-star', { title: 'Has a leader skill' }, '★') : null))),
      !L ? h('p.dim', `${at.m.name}${String(at.m.tier).startsWith('NV') ? ' has no leader skill.' : ' has no leader skill at this form: only NV forms have one.'}${withSkill.length ? ' Members marked ★ have one.' : ''}`)
        : [h('div.tl-skill', h('p.ab-h', h('span.ab-n', nm(L.name)), h('span.pill', { 'data-tone': 'nv' }, 'Leader skill')), h('ul.effects', lines.map(e => h('li', e))),
            L.from === 'wiki' ? h('p.fine', 'Wording from the unit\'s wiki page: the game data has no English text for it.') : null),
          boosts.length ? h('div.tbl-wrap', h('table.tbl.tl-tbl', h('caption.sr', 'Who gets the leader skill'),
            h('thead', h('tr', h('th', { scope: 'col' }, 'Member'), ...boosts.map((b, k) => h('th', { scope: 'col', title: b.text }, boosts.length > 1 ? `Bonus ${k + 1}: ${b.stats.join(', ')}` : b.stats.join(', '))))),
            h('tbody', rowsFor.map(m => h('tr', h('th', { scope: 'row' }, nm(m.name), m.friend ? h('span.dim', ' (friend)') : null), ...boosts.map(b => h('td', verdict(who(m.u, b))))))))) : h('p.dim.small', 'This leader skill doesn\'t raise stats, so there is no table.'),
          boosts.length ? h('p.fine', 'Checked from the data: a game series by the unit\'s game, an element by the elements it deals (an estimate), and "Can\'t tell" for groups the data doesn\'t list (Clash of Wills, The Gathering, CW roles…). Auto-pick and the fit score don\'t count leader skills yet; the choice of a friend does.') : null]);
  }

  /* ---------- assemble ---------- */
  await loadEvent();
  if (EV) await evIndex();
  await draw(600); // the first time with everything in it, or after 0.6 s with what there is
  if (askFor != null) setTimeout(() => pickParty(askFor), 50);
  const methods = T.method.map(t => h('li', t));
  return h('div.page.teampage',
    h('h1.page-title', 'Team Builder'),
    why('Five units plus a friend\'s. Add units yourself, or press Auto-pick to fill the party from your units (your save first, then My box). Tap a unit to change its copy and its whole build. Auto-pick also equips each unit with the best gear for its job. Pick an event to build for its bosses and its rules on who can join. Every level is read from the units\' own skills, so treat it as a guide.'),
    jumpBar([['t-party', 'Party'], ['t-lead', 'Leader'], ['t-event', 'Event'], ['t-cover', 'Coverage'], ['t-dmg', 'Damage'], ['t-stats', 'Stats'], ['t-weak', 'Weak spots'], ['t-why', 'Why each one'], ['t-how', 'How it works']]),
    section('t-party', 'Your party', 'gold', status,
      h('div.tphead', lookPicker('party'), motionEl), floorEl, partiesEl, ctlEl, gearEl, readyEl), // over the units: background left, animation right
    section('t-lead', 'Leader skill', 'gold', leadEl),
    section('t-event', 'Build for an event', 'red', evEl),
    section('t-cover', 'What the party covers', 'cyan', covEl),
    section('t-dmg', 'Damage and elements', 'nv', dmgEl),
    section('t-stats', 'Party stats', 'steel', statEl),
    section('t-weak', 'Weak spots', 'red', weakEl),
    section('t-why', 'Why each one is in', 'green', whyEl),
    section('t-how', 'How it works', 'steel', h('ul.thow', methods),
      h('p.fine', 'Idea from BF Revive\'s Team builder (bfrevive.net), adapted to FFBE: words instead of scores for each job, what to bring for a boss, and the reason each unit is in.')));
}
