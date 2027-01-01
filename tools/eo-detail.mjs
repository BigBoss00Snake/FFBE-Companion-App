// eo-detail.mjs: the full detail of every Exvius Offline Vortex event, and pages for the units only Exvius Offline has.
// Called by ffbe-offline.mjs build. Reads the pinned repository files (event archive, raid archive, encounters) and the
// offline app's own tables in tools/cache/offline/text/ (missions, challenges, English names, units, abilities), all
// fetched by tools/eo-update.mjs. Writes:
//   site/games/ffbe/data/offline/events/<area>.json   battles (name, difficulty, energy, waves, gil, EXP, challenges with
//                                                     their rewards, bosses with level and HP), and for raids: points per
//                                                     battle, unlock order, clear drops with their chances, eligible units,
//                                                     raid coins and the score milestones
//   site/games/ffbe/data/offline/units/<id>.json      a unit the original game never had (Christmas Thief Xon), in the same
//                                                     layout as every other unit's file (written by eo-units.mjs)
//   site/games/ffbe/data/offline/units-index.json     those units, for lists and search
// Exvius Offline data and files are used from the FFBE Offline repo, with the permission of its author (Elvlin).
import { offlineIds } from './eo-ids.mjs';
import fs from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { writeOfflineUnits } from './eo-units.mjs';
import { battleReader } from './eo-battles.mjs';
import { collectBestiary } from './eo-bestiary.mjs';
import { officialFights } from './eo-official.mjs';

const nd = f => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l)) : []);
const writeJson = (p, o) => fs.writeFile(p, JSON.stringify(o));
// text tables are keyed MST_<TABLE>_<id>; v[0] is the English text
const textById = rows => { const m = new Map(); for (const r of rows) { const id = r.key.slice(r.key.lastIndexOf('_') + 1); if (!m.has(id)) m.set(id, r.v?.[0] ?? null); } return m; };

export async function buildDetails({ ROOT, DATA, CACHE, archive, itemIdx, unitIdx, unitOfEntry, events, poolUnits = [] }) {
  const TXT = path.join(ROOT, 'tools', 'cache', 'offline', 'text');
  const OFFPK = path.join(ROOT, 'tools', 'cache', 'offline', 'packs');
  const pin = JSON.parse(readFileSync(path.join(ROOT, 'tools', 'exvius-offline.json'), 'utf8'));
  const repo = f => JSON.parse(readFileSync(path.join(CACHE, f), 'utf8'));
  const T = n => textById(nd(path.join(TXT, `${n}.ndjson`)));
  const tMission = T('F_TEXT_MISSION'), tChallenge = T('F_TEXT_CHALLENGE_NAME'), tItem = T('F_TEXT_ITEM_NAME'), tEquip = T('F_TEXT_ITEM_EQUIP_NAME'),
    tMateria = T('F_TEXT_MATERIA_NAME'), tKey = T('F_TEXT_IMPORTANT_ITEM_NAME'), tUnit = T('F_TEXT_UNITS_NAME'), tVc = T('F_TEXT_VISION_CARD_NAME'),
    tMonster = T('F_TEXT_MONSTER_NAME');
  const CJK = /[\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]/;
  // the English the offline app shows, where the record itself is in Japanese
  // and where no source has English: this companion's own translation (tools/jp-en-unofficial.json), shown with the
  // Japanese in brackets so a mistake can be spotted ("Stardust Sword (星屑の剣)+1")
  const own = (() => { try { return JSON.parse(readFileSync(path.join(ROOT, 'tools', 'jp-en-unofficial.json'), 'utf8')); } catch { return {}; } })();
  const ownEn = jp => { const m = String(jp).match(/^(.*?)(\+\d+)?$/); const t = own[m[1]]; return t ? `${t} (${m[1]})${m[2] || ''}` : jp; };
  const en = (jp, eng) => (jp && CJK.test(jp) ? (eng && !CJK.test(eng) ? eng : ownEn(jp)) : jp);
  const missionMst = new Map(nd(path.join(TXT, 'F_MISSION_MST.ndjson')).map(r => [r.qo3PECw6, r]));
  const challenges = new Map();
  for (const r of nd(path.join(TXT, 'F_CHALLENGE_MST.ndjson'))) { if (!challenges.has(r.qo3PECw6)) challenges.set(r.qo3PECw6, []); challenges.get(r.qo3PECw6).push(r); }
  const unitMst = new Map(nd(path.join(OFFPK, pin.unitTable)).map(r => [r['3HriTp6B'], r]));
  const encounters = repo('source__server__event_encounters.json').missions || {};
  const raids = new Map((repo('source__server__raid_archive.json').events || []).map(e => [String(e.event_id), e]));
  const dm = s => { try { return JSON.parse(readFileSync(path.join(ROOT, 'tools', 'cache', 'datamine', s, 'recipes.json'), 'utf8')); } catch { return {}; } };
  const recipes = { ...dm('jp'), ...dm('gl') };
  const vcIdx = JSON.parse(readFileSync(path.join(DATA, 'visioncards.json'), 'utf8'));
  const wikiIcons = (() => { try { return JSON.parse(readFileSync(path.join(ROOT, 'tools', 'cache', 'wiki', 'reward-icons.json'), 'utf8')); } catch { return {}; } })();
  const uFam = new Map(); for (const id of Object.keys(unitIdx.rows)) if (!uFam.has(id.slice(0, -2))) uFam.set(id.slice(0, -2), id);

  // units only Exvius Offline has: rewards point at them, and they get a page of their own (eo-<id>)
  const offlineUnits = new Map();
  // Exvius Offline numbers some late Japan units itself (891/892...): the save map already names them (data/save-map.json)
  const saveMap = (() => { try { return JSON.parse(readFileSync(path.join(DATA, 'save-map.json'), 'utf8')).units || {}; } catch { return {}; } })();
  const appUnit = id => { id = String(id); if (unitIdx.rows[id]) return id; const u = unitOfEntry[id]; if (u && unitIdx.rows[u]) return u;
    const sm = saveMap[id]?.[0]; if (sm && unitIdx.rows[sm]) return sm; return /^89/.test(id) ? null : uFam.get(id.slice(0, -2)) || null; };
  const unitRef = id => {
    id = String(id);
    const uid = appUnit(id);
    if (uid) return { k: 'u', id: uid, name: unitIdx.rows[uid][0], icon: unitIdx.rows[uid][7] || null };
    const row = unitMst.get(id);
    if (!row) return null;
    offlineUnits.set(id, row);
    const pic = `assets/units/icon-${id}.png`;
    return { k: 'eu', id, name: tUnit.get(id) || row.G4L0YIB2 || `Unit ${id}`, ...(existsSync(path.join(DATA, '..', pic)) ? { icon: pic } : {}) };
  };
  // one reward (kind, id, count) as { k, id, name, icon, n }: k = i item page, u unit page, eu offline unit page, v vision card,
  // r recipe (its crafted item's page), l Lapis, g gil, x no page of ours (a key item; its wiki icon when there is one)
  const ALIAS = offlineIds(ROOT);
  const reward = (kind, id, n = 1) => {
    kind = +kind; id = String(id); n = +n || 1;
    id = ({ 20: ALIAS.i, 21: ALIAS.e, 22: ALIAS.m, 27: ALIAS.v }[kind])?.[id] || id; // the app's own number for something we have
    const item = (p, names) => { const k = `${p}${id}`; const r = itemIdx.rows[k]; const name = r?.[0] || names.get(id) || null; return name ? { k: r ? 'i' : 'x', id: r ? k : null, name, icon: r?.[4] || wikiIcons[name] || null, n } : null; };
    if (kind === 10) { const u = unitRef(id); return u && { ...u, n }; }
    if (kind === 27) { if (vcIdx.rows[id]) return { k: 'v', id, name: vcIdx.rows[id][0], icon: vcIdx.rows[id][2] || null, n }; const u = unitRef(id); return u && { ...u, n }; }
    if (kind === 20) return item('i', tItem);
    if (kind === 21) return item('e', tEquip);
    if (kind === 22) return item('m', tMateria);
    if (kind === 23) { const name = tKey.get(id); return name ? { k: 'x', id: null, name, icon: wikiIcons[name] || null, n } : null; }
    if (kind === 30) return { k: 'g', id: null, name: 'Gil', n };
    if (kind === 50) return { k: 'l', id: null, name: 'Lapis', n };
    if (kind === 60) { const r = recipes[id]; if (!r) return null; const [t, c] = String(r.item || '').split(':'); const key = `${{ 20: 'i', 21: 'e', 22: 'm' }[t] || 'i'}${c}`; const row = itemIdx.rows[key];
      // the crafted item's English name from the offline app's tables when ours is only in Japanese
      const made = en(row?.[0] || r.name, ({ 21: tEquip, 22: tMateria }[t] || tItem).get(c)); return { k: row ? 'r' : 'x', id: row ? key : null, name: `Recipe: ${made}`, icon: row?.[4] || null, n }; }
    return null; // titles, backgrounds and the like: not shown
  };
  const rewardList = s => String(s || '').split(/[,&]/).filter(Boolean).map(p => { const [k, id, n] = p.split(':'); return reward(k, id, n); }).filter(Boolean);

  // element resistances (the game's order; minus = weak) and the race, for the Team Builder (owner, 2026-12-17)
  const ELS = ['fire', 'ice', 'lightning', 'water', 'wind', 'earth', 'light', 'dark'];
  const RACE = { 1: 'Beasts', 2: 'Avians', 3: 'Aquatics', 4: 'Demons', 5: 'Humans', 6: 'Machinas', 7: 'Dragons', 8: 'Fairies', 9: 'Insects', 10: 'Stones', 11: 'Plants', 12: 'Reapers' }; // F_TRIBE_MST
  const resOf = s => { const o = {}; String(s || '').split(',').slice(0, 8).forEach((v, i) => { if (+v) o[ELS[i]] = +v; }); return o; };
  const racesOf = s => [...new Set(String(s || '').split(',').map(x => RACE[+x]).filter(Boolean))];
  // what can be stolen (2026-12-21): 3frn4ILX the usual item, four slots that are nearly always the same; IRf10dwx the rare one
  const stealOf = r => {
    const list = s => rewardList([...new Set(String(s || '').split(','))].join(',')), usual = list(r['3frn4ILX']), rare = list(r.IRf10dwx);
    return { ...(usual.length ? { steal: usual } : {}), ...(rare.length ? { stealRare: rare } : {}) };
  };
  // the bosses of a battle from the offline app's encounter records: the monsters flagged as bosses, else the last wave's
  const bossesOf = mid => {
    const b = encounters[mid]?.bundle; if (!b) return [];
    const stats = new Map((b.bV34YIJQ || []).map(r => [r.xqartN26, r]));
    const flagged = (b.Bi6hVv34 || []).filter(r => r['3t7pZM5V'] === '1').map(r => r.xqartN26);
    const ids = flagged.length ? flagged : (b.bV34YIJQ || []).map(r => r.xqartN26);
    return [...new Set(ids)].map(id => stats.get(id)).filter(Boolean).map(r => ({ name: en(r.G4L0YIB2, tMonster.get(r.xqartN26)), level: +r['7wV3QZ80'] || null, /* 6Yc4RkdM, read until 2026-12-24, is the number of the body part */ hp: +r.fh31sk7B || null, boss: flagged.includes(r.xqartN26),
      ...(Object.keys(resOf(r.hn42BL3Q)).length ? { res: resOf(r.hn42BL3Q) } : {}), ...(racesOf(r.a9qg8vnP).length ? { races: racesOf(r.a9qg8vnP) } : {}),
      ...stealOf(r) }));
  };
  // every enemy and what it can drop (eo-battles.mjs, owner 2026-12-24)
  const engNames = (() => { try { return repo('source__server__battle_names.json').monster || {}; } catch { return {}; } })();
  const fights = battleReader({ CACHE, encounters, resOf, racesOf, reward, hasPic: sp => !!sp && existsSync(path.join(DATA, '..', 'assets', 'monsters', `${sp}.webp`)), nameOf: (id, jp, same) => { const e = [engNames[id], tMonster.get(id), same].find(x => x && !CJK.test(x)); return e || (jp && CJK.test(jp) ? ownEn(jp) : jp) || ''; } });
  const tips = JSON.parse(await fs.readFile(path.join(import.meta.dirname, 'eo-battle-tips.json'), 'utf8')).battles; // hand-written, from the release notes
  const battleOf = (mid, t) => {
    const m = missionMst.get(mid);
    const name = tMission.get(mid) || m?.G4L0YIB2 || null;
    // a hidden objective is written as question marks ("？？？？"): say so in English
    const chText = c => { const t = tChallenge.get(c.V36ygRYs) || c.G4L0YIB2 || ''; return /^[？?]+$/.test(t) ? '??? (a hidden objective)' : t; };
    const ch = (challenges.get(mid) || []).map(c => [chText(c), rewardList(c.dX6cor8j)]);
    // the quest's own clear reward, given on the first clear (F_MISSION_MST column 1x4bG2J8: 200 Candy Corn on Pumpkin
    // Rider Strikes Again BGN). Not read before 2026-12-17; it comes first, like the game lists it
    const clear = m ? rewardList(m['1x4bG2J8']) : [];
    if (clear.length) ch.unshift(['First clear', clear]);
    const bosses = bossesOf(mid);
    const fight = fights.read(mid, t);
    if (!m && !ch.length && !bosses.length && !fight) return null;
    return { id: mid, name, diff: m ? +m['52KBR9qV'] || null : null, energy: m ? +m.B6kyCQ9M || 0 : null, waves: m ? +m['8xi6Xvyk'] || null : null,
      gil: m ? +m['7UR4J2SE'] || 0 : null, exp: m ? +m.B6H34Mea || 0 : null, challenges: ch, bosses, ...(fight || {}), ...(tips[mid] ? { tips: tips[mid] } : {}) };
  };
  const raidOf = e => {
    const r = raids.get(String(e.area)); if (!r) return null;
    const drops = Object.fromEntries(Object.entries(r.clear_drops || {}).map(([m, list]) => {
      const tot = list.reduce((s, x) => s + (+x.weight || 0), 0) || 1;
      return [m, list.map(x => ({ ...reward(x.kind, x.id, x.count), pct: Math.round((+x.weight || 0) / tot * 1000) / 10 })).filter(x => x.name)];
    }));
    const eligible = Object.fromEntries(Object.entries(r.eligible_unit_families || {}).map(([m, ids]) => [m, ids.map(id => unitRef(id)).filter(Boolean)]));
    return {
      ends: r.ends || null, points: r.mission_points || {}, levelBonus: r.level_bonus_percent ?? null, after: r.required_clears || {},
      coin: r.raid_coin ? { ...(reward(r.raid_coin.kind ?? 20, r.raid_coin.id ?? r.raid_coin, 1) || { name: String(r.raid_coin.id ?? r.raid_coin) }), perCoin: r.points_per_coin ?? null } : null,
      drops, eligible,
      milestones: (r.personal_milestones || []).map(m => ({ points: m.points, after: m.required_mission_id || null, label: m.label || null, rewards: (m.rewards || []).map(x => reward(x.kind, x.id, x.count)).filter(Boolean) })),
    };
  };

  await fs.mkdir(path.join(DATA, 'offline', 'events'), { recursive: true });
  const byArea = new Map(archive.map(e => [String(e.area), e]));
  let written = 0, battles = 0, raidN = 0, fought = 0;
  for (const ev of events) {
    const a = byArea.get(String(ev.area)); if (!a) continue;
    const t = fights.tables();
    const list = (a.missions || []).map(m => battleOf(String(m), t)).filter(Boolean);
    if (list.some(b => b.foes)) fought++;
    const raid = raidOf(a);
    if (!list.length && !raid) continue;
    await writeJson(path.join(DATA, 'offline', 'events', `${ev.area}.json`), { area: ev.area, name: ev.name, battles: list, raid, ...(t.M.length ? { monsters: t.M, rewards: t.R } : {}) });
    ev.detail = true; written++; battles += list.length; if (raid) raidN++;
  }

  // every quest's enemies, by species, for the Bestiary and "Dropped by" on item pages (tools/ffbe-bestiary.mjs writes the pages)
  const eventOf = new Map();
  for (const ev of events) for (const m of byArea.get(String(ev.area))?.missions || []) if (!eventOf.has(String(m))) eventOf.set(String(m), { key: ev.key || `eo-${ev.area}`, name: ev.name });
  const best = collectBestiary({ ROOT, fights, eventOf, missionMst, tMission, T, reward, resOf, racesOf, en, CJK });
  await writeJson(path.join(ROOT, 'tools', 'cache', 'offline', 'bestiary-raw.json'), best.out);
  console.log(best.line);
  // each quest's own enemies and drops, for the missions of the story tracker (tools/ffbe-story-info.mjs): { M, R, m: { mission: [foes, loot, remade by the offline app] } }
  { const t = fights.tables(), m = {}; for (const id of fights.missions()) { const b = fights.read(id, t); if (b?.foes.length) m[id] = [b.foes, b.loot, fights.changed(id) ? 1 : 0]; }
    await writeJson(path.join(ROOT, 'tools', 'cache', 'offline', 'mission-foes.json'), { M: t.M, R: t.R, m }); }
  // the same for the event pages on the Official side, from the original game's fights only
  console.log(officialFights({ DATA, fights, events, byArea, pictured: sp => !!sp && existsSync(path.join(DATA, '..', 'assets', 'monsters', `${sp}.webp`)), missionName: m => { const n = tMission.get(m) || missionMst.get(m)?.G4L0YIB2 || ''; return CJK.test(n) ? '' : n.replace(/\u001a/g, '').replace(/\s*<br\s*\/?>\s*/gi, ' ').trim(); } }));

  console.log(`enemies: ${fought} of ${written} events; reward kinds not shown: ${JSON.stringify(fights.unread)}`);

  // offline-only units that only a summon pool names (Elena (JP)): a page each too, like those rewards name (2026-12-17)
  for (const id of poolUnits) unitRef(id);
  // pages for the units only Exvius Offline has: every form of the same unit (same id but the last two digits)
  // (a unit the app has since gained, through the save map's aliases, loses its offline-only page: the folder is rewritten)
  const fam = new Map();
  // forms share the id but the last two digits (8209904 07 and 17); Exvius Offline's own 89… ids are a running count, so
  // there the forms are the rows with the same name
  const famKey = id => (/^89/.test(id) ? `n:${unitMst.get(id)?.G4L0YIB2}` : id.slice(0, -2));
  for (const id of offlineUnits.keys()) for (const [fid] of unitMst) if (famKey(fid) === famKey(id) && !appUnit(fid)) { if (!fam.has(famKey(id))) fam.set(famKey(id), new Set()); fam.get(famKey(id)).add(fid); }
  const families = [];
  for (const [, set] of fam) {
    const ids = new Set([...set].sort());
    // where the offline app gives it: the events whose challenges or milestones reward it
    const from = [];
    for (const ev of events) {
      if (!ev.detail) continue;
      const d = JSON.parse(readFileSync(path.join(DATA, 'offline', 'events', `${ev.area}.json`), 'utf8'));
      const hits = [...d.battles.flatMap(b => b.challenges.filter(([, rs]) => rs.some(x => x.k === 'eu' && ids.has(x.id))).map(([t]) => `${b.name}: ${t}`)),
        ...(d.raid?.milestones || []).filter(m => m.rewards.some(x => x.k === 'eu' && ids.has(x.id))).map(m => `${m.points.toLocaleString('en-US')} points`)];
      if (hits.length) from.push({ area: ev.area, key: ev.key || null, name: ev.name, how: hits });
    }
    families.push({ ids: [...ids], from });
  }
  const unitN = writeOfflineUnits(ROOT, families); // in the same layout as every other unit (eo-units.mjs)

  // the offline app's permanent shops (Obnixus Drop Exchange, EX Coin Shop …): a page each, #/shop/eo-<slug>
  const shopSlug = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  await fs.rm(path.join(DATA, 'offline', 'shops'), { recursive: true, force: true });
  await fs.mkdir(path.join(DATA, 'offline', 'shops'), { recursive: true });
  const shopIndex = {};
  for (const s of repo('source__server__content__permanent_shops.json').shops || []) {
    if (!s.name) continue;
    const slug = shopSlug(s.name);
    const cur = s.currency ? reward(s.currency[0], s.currency[1], 1) : null;
    const products = (s.products || []).map(p => { const [k, id, n] = String(p.reward).split(':'); const r = reward(k, id, n); return r && { icon: null, ...r, price: p.price, limit: p.limit || null }; }).filter(Boolean);
    await writeJson(path.join(DATA, 'offline', 'shops', `${slug}.json`), { slug, name: s.name, currency: cur, resetMonths: s.reset_months || null, products });
    shopIndex[slug] = [s.name, cur?.id || null, products.length];
  }
  await writeJson(path.join(DATA, 'offline', 'shops-index.json'), { fields: ['name', 'currency', 'offers'], rows: shopIndex });
  return { written, battles, raids: raidN, units: unitN };
}
