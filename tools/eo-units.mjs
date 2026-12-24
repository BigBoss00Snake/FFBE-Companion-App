// eo-units.mjs: a unit only Exvius Offline has, written in the SAME layout as every other unit's file
// (data/units/<id>.json, tools/ffbe-units.mjs), so one page (unitView in site/app/units.js) draws them all. Owner,
// 2026-12-11: "when a new unit is added it must follow the same template as every other unit; use the Poppy page".
// The template is site/app/template.js ("unit"), shared with the app and tools/check.mjs; what a new unit lacks is left empty.
//   site/games/ffbe/data/offline/units/<id>.json   the unit, and one file for its Brave Shift form, as for other units;
//                                                  ids inside carry the eo- prefix (#/unit/eo-<id>)
//   site/games/ffbe/data/offline/units-index.json  the same fields as units.json's rows that lists, search and My Box use
// Where each field comes from (Exvius Offline's tables): the unit table (stats, pots, resistances, gender, origin, roles,
// equipment, slots, normal attack, magic levels, trust rewards), its level table (abilities with the level and the EX step
// they need), F_NV_EX_CLASS_UP (EX steps and their materials), eo-skills.mjs (what abilities and Limit Bursts do, upgrades)
// and F_CHAIN_FAMILY_DETAIL (chain families). Numbers such as a role or a chain family have no names in those tables: the
// names are learned from the units the datamine shares with them, and a number that does not clearly mean one name is left out.
// Called by eo-detail.mjs; alone, it refreshes the units already built: node tools/eo-units.mjs, then ffbe-kit.mjs
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { skillReader } from './eo-skills.mjs';
import { feetReader } from './unit-feet.mjs';
import { TEMPLATES, fill } from '../site/app/template.js';

const STAT = { em5hx4FX: 'HP', L0MX7edB: 'MP', o7Ynu1XP: 'ATK', '6tyb58Kc': 'DEF', Y9H6TWnv: 'MAG', sa8Ewx3H: 'SPR' };
const KEYS = Object.values(STAT), SCHOOLS = ['White', 'Black', 'Green', 'Blue'];
const nd = f => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l)) : []);
const json = f => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
const ints = s => String(s || '').split(',').map(Number);

// families: [{ ids: [normal form, Brave Shift form], from: [{ area, key, name, how: [...] }] }]
export function writeOfflineUnits(ROOT, families) {
  const DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data'), UNITS = path.join(ROOT, 'site', 'games', 'ffbe', 'assets', 'units');
  const TXT = path.join(ROOT, 'tools', 'cache', 'offline', 'text'), PK = path.join(ROOT, 'tools', 'cache', 'offline', 'packs');
  const pin = json(path.join(ROOT, 'tools', 'exvius-offline.json'));
  const skills = skillReader(ROOT);
  const mst = new Map(nd(path.join(PK, pin.unitTable)).map(r => [r['3HriTp6B'], r]));
  const textOf = n => new Map(nd(path.join(TXT, `${n}.ndjson`)).map(r => [r.key.slice(r.key.lastIndexOf('_') + 1), r.v?.[0]]));
  const unitNames = textOf('F_TEXT_UNITS_NAME'), itemNames = textOf('F_TEXT_ITEM_NAME'), materia = textOf('F_TEXT_MATERIA_NAME'), equipNames = textOf('F_TEXT_ITEM_EQUIP_NAME');
  const acquire = Map.groupBy(nd(path.join(TXT, 'F_UNIT_SERIES_LV_ACQUIRE_MST.ndjson')), r => r.woghJa61);
  const exUps = Map.groupBy(nd(path.join(PK, 'F_NV_EX_CLASS_UP_MST.ndjson')), r => r.JPW8Vs40);
  const items = json(path.join(DATA, 'items.json')), eoItems = json(path.join(DATA, 'offline', 'eo-items.json'));
  const dm = f => ({ ...json(path.join(ROOT, 'tools', 'cache', 'datamine', 'jp', `${f}.json`)), ...json(path.join(ROOT, 'tools', 'cache', 'datamine', 'gl', `${f}.json`)) });
  const dmUnits = dm('units');

  /* names for numbers, learned from the shared units */
  const votes = { origin: new Map(), gender: new Map(), role: new Map(), job: new Map() };
  const vote = (m, k, v) => { if (v == null || k == null) return; if (!m.has(k)) m.set(k, new Map()); m.get(k).set(v, (m.get(k).get(v) || 0) + 1); };
  const winner = (m, k, min = 0.9) => { const v = [...(m.get(k) || [])].sort((a, b) => b[1] - a[1]), n = v.reduce((a, x) => a + x[1], 0); return n && v[0][1] / n >= min ? v[0][0] : null; };
  for (const u of Object.values(dmUnits)) for (const [id, e] of Object.entries(u.entries || {})) {
    const r = mst.get(id); if (!r) continue;
    vote(votes.origin, r.taQ69cIx, u.game); vote(votes.gender, r.UbSL8C7i, u.sex); vote(votes.job, r.IWv3u1xX, u.job);
    const n = r['27GkYdEu'].split(','); if (e.roles?.length === n.length) n.forEach((x, i) => vote(votes.role, x, e.roles[i]));
  }
  const equipType = {}; for (const e of Object.values(dm('equipment'))) if (e.type_id != null) equipType[e.type_id] = e.type;
  // chain families: the name nearly every unit with an ability of that family has in its list, when that name is common
  // only there (share of the family's units x share of the name's units)
  const famOf = new Map(); for (const r of nd(path.join(PK, 'F_CHAIN_FAMILY_DETAIL_MST.ndjson'))) { if (!famOf.has(r.ULAYukCb)) famOf.set(r.ULAYukCb, new Set()); famOf.get(r.ULAYukCb).add(r.wNqUFdyn); }
  const fam = new Map(), famN = new Map(), nameN = new Map();
  for (const id of Object.keys(json(path.join(DATA, 'units.json')).rows)) {
    const u = json(path.join(DATA, 'units', `${id}.json`)); if (!u?.chain?.length || !dmUnits[id]) continue;
    for (const c of u.chain) nameN.set(c, (nameN.get(c) || 0) + 1);
    for (const k of new Set((dmUnits[id].skills || []).flatMap(s => [...(famOf.get(String(s.id)) || [])]))) { famN.set(k, (famN.get(k) || 0) + 1); for (const c of u.chain) vote(fam, k, c); }
  }
  const famName = k => { const best = [...(fam.get(k) || [])].map(([c, n]) => [c, n / famN.get(k), n / nameN.get(c)]).sort((a, b) => b[1] * b[2] - a[1] * a[2])[0]; return best && best[1] >= 0.9 && famN.get(k) >= 10 ? best[0] : null; };
  // a Limit Burst is not in that table: its hits' timing names the family (the hand-written units list the timings)
  const timing = {}; for (const f of readdirSync(path.join(DATA, 'curated-units'))) Object.assign(timing, json(path.join(DATA, 'curated-units', f)).chains);
  const frames = s => String(s || '').split('-').filter(Boolean).map(x => x.split(':').map(Number)).filter(x => x[1] > 0).map(x => x[0]);
  const byTiming = fr => Object.entries(timing).find(([, t]) => fr.length === t.hits && fr.every((f, i) => f === t.start + i * t.step))?.[0] || null;

  const feet = feetReader(ROOT);
  const ground = json(path.join(ROOT, 'tools', 'cache', 'unit-ground.json')) || {};
  const at = rel => (existsSync(path.join(UNITS, rel)) ? `assets/units/${rel}` : null), foot = rel => ground[rel]?.[0] ?? null;
  const itemRef = (prefix, id, names) => {
    const k = `${prefix}${id}`, r = items.rows[k], e = (eoItems?.rows?.[`eo-${k}`]);
    return r ? { key: k, name: r[0], icon: r[4] || null } : { key: e ? `eo-${k}` : null, name: e?.[0] || names.get(id) || `Item ${id}`, icon: e?.[2] || null };
  };
  const bundle = s => String(s || '').split(',').filter(Boolean).map(x => { const [, id, n] = x.split(':'); return { ...itemRef('i', id, itemNames), n: +n || 1 }; });
  const resist = s => { const a = ints(s); return a.length === 8 ? a : null; };

  const out = path.join(DATA, 'offline', 'units'); rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  const index = {};
  // The unit table says what each id of a family is (checked on ~1,200 official NV ids, 2026-12-21): I3SKJ4q0 1 = a Brave Shift
  // form, 5Mgpv8hJ 2 = NV+, PR2HIc71 = its Limit Burst (NV and NV+ share one). Until then the second id was taken for the
  // Brave Shift, right for Christmas Thief Xon only: Deus's NV+ stood there as his shift, Miang's four forms as four units.
  const isShift = id => mst.get(id).I3SKJ4q0 === '1', isPlus = id => mst.get(id)['5Mgpv8hJ'] === '2';
  const nvPlus = new Map(nd(path.join(PK, 'F_UNIT_CLASS_UP_MST.ndjson')).map(r => [r['3HriTp6B'], r])); // NV id -> its NV+ and the cost
  const leaders = new Map(nd(path.join(TXT, 'F_LEADER_SKILL_MST.ndjson')).map(r => [r.Uv6Rj1b0, r.Ga5V42LZ]));
  // Limit Bursts the player can choose between (the offline app's "change Limit Burst"): form id -> their ids
  const lbChoice = json(path.join(ROOT, 'tools', 'cache', 'offline', pin.commit.slice(0, 12), 'source__server__content__change_limit_burst.json'))?.forms || {};
  // the series: its game title; when nearly every unit of its series category (3……) has another title, that one. Deus carries
  // FFIV's title and the Xenogears category, whose other units are all Xenogears
  const ofCat = new Map(); for (const r of mst.values()) for (const c of String(r.GPUkhv72 || '').split(',')) if (/^3/.test(c)) { if (!ofCat.has(c)) ofCat.set(c, new Map()); ofCat.get(c).set(r.taQ69cIx, (ofCat.get(c).get(r.taQ69cIx) || 0) + 1); }
  const originOf = r => {
    for (const c of String(r.GPUkhv72 || '').split(',')) { const m = ofCat.get(c), t = m && winner(ofCat, c), n = m ? [...m.values()].reduce((a, b) => a + b, 0) : 0; if (t && n >= 10 && t !== r.taQ69cIx && winner(votes.origin, t)) return winner(votes.origin, t); }
    return winner(votes.origin, r.taQ69cIx);
  };
  for (const { ids: all, from } of families) {
    const order = l => l.sort((a, b) => isPlus(a) - isPlus(b) || a - b);
    const normal = order(all.filter(id => !isShift(id))), shifted = order(all.filter(isShift));
    const sides = normal.length ? [normal, shifted].filter(s => s.length) : [shifted], eo = sides.map(s => `eo-${s[0]}`);
    sides.forEach((ids, i) => {
      const id = ids[0], r = mst.get(id), chain = new Set(), lbs = {};
      const upsOf = r => (exUps.get(r.JPW8Vs40) || []).sort((a, b) => a.f8vk4JrD - b.f8vk4JrD);
      const labelOf = r => (+r['9fW0TePj'] === 7 && upsOf(r).length ? (r['5Mgpv8hJ'] === '2' ? 'NV+' : 'NV') : `${r['9fW0TePj']}★`); // EX steps exist only for NV units
      const lbRec = k => { const l = skills.limitBurst(k); if (!l.name) return null; if (byTiming(l.frames || [])) chain.add(byTiming(l.frames)); return (lbs[k] = { name: l.name, min: l.min, max: l.max, hits: l.hits }); };
      const leader = (() => { const a = leaders.get(r.Uv6Rj1b0); if (!a) return null; const s = skills.ability(a); return s.name && s.effects.length ? { name: s.name, effects: s.effects } : null; })();
      const forms = ids.map(id => {
        const r = mst.get(id), quad = Object.fromEntries(Object.entries(STAT).map(([k, s]) => [s, ints(r[k])]));
        // a still that carries an aura the animations lack (Christmas Thief Xon's base form: 112px vs 92px) made the header
        // reserve room for it (owner, 2026-12-11: "the top panel is a bit too high"): then the idle animation's first frame
        const tall = (ground[`forms/${id}.png`]?.[1] || 0) > (ground[`idle/${id}.webp`]?.[1] || Infinity) * 1.1;
        const still = tall && existsSync(path.join(UNITS, `forms/${id}-idle.png`)) ? `forms/${id}-idle.png` : `forms/${id}.png`;
        const lbId = lbRec(r.PR2HIc71) ? r.PR2HIc71 : null, others = (lbChoice[id] || []).map(String).filter(k => k !== lbId && lbRec(k)), hits = frames(r.a9DvZ70c).length;
        return { id, label: labelOf(r), rarity: +r['9fW0TePj'], still: at(still), anim: at(`anim/${id}.webp`), stillFoot: foot(still), animFoot: foot(`anim/${id}.webp`), idle: at(`idle/${id}.webp`), idleFoot: foot(`idle/${id}.webp`),
          battle: at(`battle/${id}.png`), battleFoot: foot(`battle/${id}.png`), ...feet(id, still), stats: Object.fromEntries(KEYS.map(s => [s, quad[s].slice(0, 2)])), pots: Object.fromEntries(KEYS.map(s => [s, quad[s][2]])), lbId, ...(others.length ? { lbAlt: others } : {}),
          leader: leader?.name || null, slots: +r['19ykfMgL'] || null, hits: hits || null, resist: { element: resist(r.hn42BL3Q), status: resist(r.D9Nb7jgd) },
          ex: i ? [] : upsOf(r).map(x => Object.fromEntries(ints(x['3X2V5mxS']).map((v, n) => [KEYS[n], v]))) }; // a Brave Shift form uses its normal form's EX steps
      });
      const [f0] = forms, top = forms.at(-1), label = f0.label, hits = frames(r.a9DvZ70c), max = Object.fromEntries(KEYS.map(s => [s, f0.stats[s][1]]));
      const seen = new Set(), list = [];
      for (const row of (acquire.get(r.woghJa61) || []).sort((a, b) => a['7wV3QZ80'] - b['7wV3QZ80'])) for (const [col, magic] of [['1Zsh27mS', false], ['i6kc1jN0', true]])
        for (const sid of (row[col] || '').split(',').filter(Boolean)) {
          if (seen.has(sid)) continue; seen.add(sid);
          for (const k of famOf.get(sid) || []) if (famName(k)) chain.add(famName(k));
          const a = skills.ability(sid);
          list.push({ name: a.name || `Ability ${sid}`, type: magic ? 'Magic' : a.type, rarity: +row.f8vk4JrD ? `NV+${row.f8vk4JrD}` : +r['9fW0TePj'], level: +row['7wV3QZ80'] || 1, mp: a.mp, ...(a.ic ? { ic: a.ic } : {}), effects: a.effects, from: a.from });
        }
      // the game data's plain "Attacker" says which kind by its stats, as on other units
      const roles = [...new Set(r['27GkYdEu'].split(',').map(x => winner(votes.role, x)).filter(Boolean).map(x => (x === 'Attacker' ? (max.ATK >= max.MAG ? 'Physical Attacker' : 'Magic Attacker') : x === 'Mage' ? 'Magic Attacker' : x)))];
      const tr = (s, kind) => { const [k, tid] = String(s || '').split(':'); return tid ? { ...(+k === 22 ? itemRef('m', tid, materia) : itemRef('e', tid, equipNames)), kind } : null; };
      // NV+ first, then the EX steps from NV and from NV+, as on every other unit; a step that gives a vision card says so
      const cards = x => String(x.dX6cor8j || '').split(',').map(s => s.split(':')).filter(s => s[0] === '27').map(s => s[1]);
      const up = nvPlus.get(id), awaken = i ? [] : [...(up && ids.includes(up.t74crqAL) ? [{ to: 'NV+', from: label, gil: +up['7UR4J2SE'] || 0, needs: bundle(up.KCk8u0am) }] : []),
        ...ids.flatMap((fid, n) => upsOf(mst.get(fid)).map(x => ({ to: `EX${x.f8vk4JrD}`, from: forms[n].label, gil: +x['7UR4J2SE'] || 0, needs: bundle(x.KCk8u0am), ...(cards(x).length ? { gives: cards(x) } : {}) })))];
      const u = {
        id: eo[i], generated: true, only: 'eo', name: unitNames.get(id) || r.G4L0YIB2, nameJp: null, server: 'EO', rarity: label, maxRarity: top.label, roles, origin: originOf(r), job: winner(votes.job, r.IWv3u1xX),
        gender: winner(votes.gender, r.UbSL8C7i), acquisition: from.length ? 'Event reward' : null, limited: false, chain: [...chain].sort(), number: null, icon: at(`icon-${id}.png`), sprite: f0.still, anim: top.anim || f0.anim,
        released: { GL: null, JP: null }, stats: forms.map(f => ({ label: f.label, ...Object.fromEntries(KEYS.map(s => [s, f.stats[s][1]])) })), pots: f0.pots, attackHits: hits.length ? { count: hits.length, frames: hits } : null, resist: f0.resist,
        equip: r.yY7U9TsP.split(',').map(t => equipType[t]).filter(Boolean), leader, cats: [], shiftOf: i ? eo[0] : null, shift: i ? null : eo[1] || null,
        lb: lbs[f0.lbId] || null, skills: list, forms, lbs,
        enhancements: skills.upgrades(all), latent: [], trust: [tr(r['9mu4boy7'], 'Trust Master reward'), tr(r.C74EmZ1I, 'Super Trust Master reward')].filter(Boolean), awaken,
        banners: [], shops: [], related: i ? [eo[0]] : eo.slice(1), wikiRoles: [], roleSources: roles.map(tag => ({ tag, from: 'game' })),
        magicLevels: Object.fromEntries(ints(r['5VtY0SIU']).map((n, k) => [SCHOOLS[k], n]).filter(([, n]) => n > 0)), from,
        kit: null, // ffbe-kit.mjs fills this in
        sources: [{ label: `Exvius Offline ${pin.version} (its unit, ability, Limit Burst and EX tables)`, url: `https://github.com/${pin.repo}` }, { label: 'aEnigmatic/ffbe (Global datamine, MIT): wording of shared abilities', url: 'https://github.com/aEnigmatic/ffbe' }],
      };
      // the one template (site/app/template.js): what this build doesn't know yet becomes empty instead of stopping the whole
      // build (as it did on 2026-12-12, when units got a new field); node tools/check.mjs says what a new unit still lacks
      const lacks = Object.keys(TEMPLATES.unit.fields).filter(k => !(k in u) && !TEMPLATES.unit.fields[k].startsWith('*'));
      if (lacks.length) console.warn(`  ${u.name} (${id}): left empty, this build doesn't fill ${lacks.join(', ')}`);
      fill(`data/offline/units/${id}.json`, u);
      writeFileSync(path.join(out, `${id}.json`), JSON.stringify(u));
      if (!i) index[id] = [u.name, u.rarity, u.maxRarity, roles[0] || '', roles.slice(1), u.origin || '', u.icon, u.sprite, 'EO', u.acquisition || '', all.join('|')];
    });
  }
  writeFileSync(path.join(DATA, 'offline', 'units-index.json'), JSON.stringify({ fields: ['name', 'rarity', 'maxRarity', 'role', 'tags', 'origin', 'icon', 'sprite', 'server', 'acquisition', 'formIds'], rows: index }));
  return Object.keys(index).length;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const D = path.join('site', 'games', 'ffbe', 'data', 'offline'), ix = json(path.join(D, 'units-index.json')), f = ix.fields.indexOf('formIds');
  const n = writeOfflineUnits('.', Object.entries(ix.rows).map(([id, r]) => ({ ids: r[f].split('|'), from: json(path.join(D, 'units', `${id}.json`)).from || [] })));
  console.log(`${n} unit(s) only Exvius Offline has, in the unit template`);
}
