// ffbe-jptext.mjs: English names for the Japanese text left on unit pages (Japan-only units: skills, limit bursts,
// leader skills, enhancements, trust rewards, awakening materials), taken from Exvius Offline, which brought those
// units into its Global client with English text.
//
//   node tools/ffbe-jptext.mjs          rewrites site/games/ffbe/data/units/*.json and team/*.json in place
//
// Run after ffbe-units.mjs build and after ffbe-team.mjs build (both write these files): items → units → … → team →
// jptext → kit → save → search. Idempotent: text that is already English is left alone; a unit's own Japanese name
// (nameJp) is kept on purpose.
//
// Inputs (fetched once with tools/remote-zip.py from Exvius Offline's data packs, newest pack wins; see README):
//   tools/cache/offline/text/F_TEXT_*.ndjson   English text tables, keyed by the Offline client's ids
//   tools/cache/offline/text/F_ABILITY_MST, F_MAGIC_MST, F_LEADER_SKILL_MST.ndjson, packs/F_UNIT_MST-r39.ndjson
//   tools/cache/datamine/jp/*.json              the Japanese datamine our unit pages were built from
// How a Japanese name finds its English one:
//   1. the same id in the English tables (shared abilities, materia, items keep their ids);
//   2. the compendium id: the Offline client gave imported Japan-only abilities and magic new ids but kept the
//      game's compendium id (field Z0EN6jSh), so both sides meet there;
//   3. unit forms with the same compendium number: their limit burst, leader skill and trust rewards;
//   4. Exvius Offline's own translations of battle labels.
import { offlineIds } from './eo-ids.mjs';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OFF = path.join(ROOT, 'tools', 'cache', 'offline');
const PIN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'exvius-offline.json'), 'utf8')); // the pinned Exvius Offline release
const DM = path.join(ROOT, 'tools', 'cache', 'datamine', 'jp');
const DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data');
const JP = /[぀-ヿ㐀-鿿＀-￯]/;
const nd = f => fs.readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l)); // some packs carry a stray \r line (v0.2.6)
const text = t => Object.fromEntries(nd(path.join(OFF, 'text', `${t}.ndjson`)).map(r => [r.key, r.v[0]]));
const dm = f => JSON.parse(fs.readFileSync(path.join(DM, `${f}.json`), 'utf8'));
const en = s => (s && !JP.test(s) ? s.trim() : null);

const T = { ab: text('F_TEXT_ABILITY_NAME'), mg: text('F_TEXT_MAGIC_NAME'), lb: text('F_TEXT_LIMIT_BURST_NAME'), eq: text('F_TEXT_ITEM_EQUIP_NAME'),
  ma: text('F_TEXT_MATERIA_NAME'), it: text('F_TEXT_ITEM_NAME'), imp: text('F_TEXT_IMPORTANT_ITEM_NAME'), vc: text('F_TEXT_VISION_CARD_NAME') };
const abName = id => en(T.ab[`MST_ABILITY_NAME_${id}`]), mgName = id => en(T.mg[`MST_MAGIC_NAME_${id}`]);

// candidate English names per Japanese name, with how often each was seen (the most seen wins)
const cand = new Map();
const pair = (jp, eng) => { if (!jp || !eng || !JP.test(jp)) return; const c = cand.get(jp) || new Map(); c.set(eng, (c.get(eng) || 0) + 1); cand.set(jp, c); };

// 1. same ids
const abil = { ...dm('skills_ability'), ...dm('skills_passive') }, magic = dm('skills_magic');
for (const [id, s] of Object.entries(abil)) pair(s.name, abName(id));
for (const [id, s] of Object.entries(magic)) pair(s.name, mgName(id));
for (const [id, s] of Object.entries(dm('limitbursts'))) pair(s.name, en(T.lb[`MST_LIMITBURST_NAME_${id}`]));
for (const [id, s] of Object.entries(dm('equipment'))) pair(s.name, en(T.eq[`MST_EQUIP_ITEM_NAME_${id}`]));
for (const [id, s] of Object.entries(dm('materia'))) pair(s.name, en(T.ma[`MST_MATERIA_NAME_${id}`]));
for (const [id, s] of Object.entries(dm('items'))) pair(s.name, en(T.it[`MST_ITEM_NAME_${id}`]) || en(T.imp[`MST_IMPORTANT_ITEM_NAME_${id}`]));
for (const [id, s] of Object.entries(dm('vision_cards'))) pair(s.name, en(T.vc[`MST_VISION_CARD_NAME_${id}`]));

// the same, where the offline app has it under a number of its own (tools/eo-ids.mjs): its English is what the player reads there
{ const A = offlineIds(ROOT); for (const [k, f, t, key] of [['e', 'equipment', T.eq, 'MST_EQUIP_ITEM_NAME'], ['m', 'materia', T.ma, 'MST_MATERIA_NAME'], ['i', 'items', T.it, 'MST_ITEM_NAME'], ['v', 'vision_cards', T.vc, 'MST_VISION_CARD_NAME']]) { const D = dm(f); for (const [o, id] of Object.entries(A[k])) pair(D[id]?.name, en(t[`${key}_${o}`])); } }

// 2. compendium ids: per compendium, the Japanese records and the Offline records, paired by name when one side has
// a single name, else in id order when both sides have as many
const byComp = (rows, idOf, compOf, nameOf) => { const m = new Map(); for (const r of rows) { const c = compOf(r); if (c && c !== '0') { if (!m.has(c)) m.set(c, []); m.get(c).push([idOf(r), nameOf(r)]); } } return m; };
function pairComp(jpRows, offRows) {
  for (const [c, js] of jpRows) {
    const os = (offRows.get(c) || []).filter(([, n]) => n);
    if (!os.length) continue;
    const jn = [...new Set(js.map(([, n]) => n))], on = [...new Set(os.map(([, n]) => n))];
    if (jn.length === 1) { for (const [, n] of os) pair(jn[0], n); continue; }
    if (js.length === os.length) { const a = [...js].sort((x, y) => x[0] - y[0]), b = [...os].sort((x, y) => x[0] - y[0]); a.forEach(([, n], i) => pair(n, b[i][1])); continue; }
    if (on.length === 1) for (const n of jn) pair(n, on[0]);
  }
}
const offAb = nd(path.join(OFF, 'text', 'F_ABILITY_MST.ndjson')), offMg = nd(path.join(OFF, 'text', 'F_MAGIC_MST.ndjson'));
pairComp(byComp(Object.entries(abil), ([id]) => +id, ([, s]) => String(s.compendium_id || ''), ([, s]) => s.name),
  byComp(offAb, r => +r.Ga5V42LZ, r => r.Z0EN6jSh, r => abName(r.Ga5V42LZ) || en(r.G4L0YIB2)));
pairComp(byComp(Object.entries(magic), ([id]) => +id, ([, s]) => String(s.compendium_id || ''), ([, s]) => s.name),
  byComp(offMg, r => +r.QV1HE7Wq, r => r.Z0EN6jSh, r => mgName(r.QV1HE7Wq) || en(r.G4L0YIB2)));

// 3. unit forms with the same compendium number: limit burst, leader skill, trust rewards
const leaderAbility = Object.fromEntries(nd(path.join(OFF, 'text', 'F_LEADER_SKILL_MST.ndjson')).map(r => [r.Uv6Rj1b0, r.Ga5V42LZ]));
const offUnits = byComp(nd(path.join(OFF, 'packs', PIN.unitTable)), r => +r['3HriTp6B'], r => r.Z0EN6jSh, r => r);
const lbs = dm('limitbursts'), leaders = dm('leader_skills'), eqs = dm('equipment'), mats = dm('materia');
const trustName = t => { const [type, id] = t || []; return type === 'EQUIP' ? eqs[id]?.name : type === 'MATERIA' ? mats[id]?.name : null; };
const offTrust = v => { const id = String(v || '').split(':')[1]; return id ? en(T.eq[`MST_EQUIP_ITEM_NAME_${id}`]) || en(T.ma[`MST_MATERIA_NAME_${id}`]) : null; };
const jpForms = new Map(); // compendium -> [{ lb, leader }]
const units = dm('units');
for (const u of Object.values(units)) for (const [id, e] of Object.entries(u.entries || {})) {
  const c = String(e.compendium_id || ''); if (!c) continue;
  if (!jpForms.has(c)) jpForms.set(c, { lb: [], leader: [], tmr: [], stmr: [] });
  const j = jpForms.get(c);
  j.lb.push([+e.limitburst_id, lbs[e.limitburst_id]?.name]); j.leader.push([+e.leader_skill_id, leaders[e.leader_skill_id]?.name]);
  j.tmr.push([+id, trustName(u.TMR)]); j.stmr.push([+id, trustName(u.sTMR)]);
}
for (const [c, j] of jpForms) {
  const os = (offUnits.get(c) || []).map(([id, r]) => [id, r]);
  if (!os.length) continue;
  const each = (jpList, offName) => {
    const offList = os.map(([id, r]) => [id, offName(r)]).filter(([, n]) => n);
    pairComp(new Map([[c, jpList.filter(([, n]) => n)]]), new Map([[c, offList]]));
  };
  each(j.lb, r => en(T.lb[`MST_LIMITBURST_NAME_${r.PR2HIc71}`]));
  each(j.leader, r => abName(leaderAbility[r.Uv6Rj1b0]));
  each(j.tmr, r => offTrust(r['9mu4boy7']));
  each(j.stmr, r => offTrust(r.C74EmZ1I));
}

// 5. unit fragments (awakening materials): "カリナの欠片" is "Careena Fragment" in the Offline item table, found through
// the unit's own Japanese and English names
const unitEn = new Map();
for (const f of fs.readdirSync(path.join(DATA, 'units'))) { const u = JSON.parse(fs.readFileSync(path.join(DATA, 'units', f), 'utf8')); if (u.nameJp && u.name && !JP.test(u.name)) unitEn.set(u.nameJp, u.name); }
const offItemNames = new Set(Object.values(T.it).filter(Boolean));
for (const s of Object.values(dm('items'))) {
  const m = String(s.name || '').match(/^(.+)の欠片$/), e = m && unitEn.get(m[1].trim());
  if (e && offItemNames.has(`${e} Fragment`)) pair(s.name, `${e} Fragment`);
}

// 4. Exvius Offline's own translations of Japanese battle labels
const bst = JSON.parse(fs.readFileSync(path.join(OFF, PIN.commit.slice(0, 12), 'source__server__content__battle_skill_translations.json'), 'utf8'));
for (const [jp, eng] of Object.entries(bst.names || {})) pair(jp, en(eng));

const dict = new Map([...cand].map(([jp, c]) => [jp, [...c].sort((a, b) => b[1] - a[1])[0][0]]));
// kept for later steps: ffbe-kit.mjs knows a spell's school by its name, and the names are English after this step
fs.writeFileSync(path.join(OFF, 'jp-en-names.json'), JSON.stringify(Object.fromEntries(dict)));
// longest first, so "風巫女の祝詞" is replaced before a shorter name inside it
const keys = [...dict.keys()].sort((a, b) => b.length - a.length);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const re = new RegExp(keys.map(esc).join('|'), 'g');
// a name inside other text is replaced only where it stands on its own ("Unlock 風巫女の祝詞 on turn 1"), never as
// part of a longer Japanese word (that made half-translations like "魔闇のFighting")
const JPC = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/; // kana, kanji, full-width forms and Japanese punctuation (【】「」…)
// A field that is all Japanese (a name) is only replaced whole: replacing part of it mixed the languages ("Ray of Hope
// たまねぎ剣士の欠片"). English sentences with Japanese names in them get each name replaced where it stands on its
// own: not next to other Japanese, and not followed by a Japanese bracket ("プロテス(ラスウェル用)" is one name).
const alone = (str, at, m) => !JPC.test(str[at - 1] || '') && !JPC.test(str[at + m.length] || '') && !/^\s?[(（][^)）]*[\u3040-\u9fff]/.test(str.slice(at + m.length));
// Names no source has in English (the newest Japan-only units, which Exvius Offline never imported): our own
// translations, tools/jp-en-unofficial.json, used only where the sources above have nothing. They are shown with the
// Japanese in brackets, "Wild Dance (乱舞)", so a reader can check a translation; grammar pieces ("の欠片" → Fragment),
// single element characters and bracket pieces are left without one.
const unofficial = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'jp-en-unofficial.json'), 'utf8'));
const plain = jp => jp.length <= 2 || /^[のへ]/.test(jp) || /[【】]$|^[】]/.test(jp) || /^[！!]$/.test(jp);
let usedOwn = false, usedOff = false; // which kind of English a file took (its page's sources then say so)
const off = jp => { const e = dict.get(jp); if (e != null) usedOff = true; return e; };
const extra = jp => (dict.has(jp) ? null : unofficial[jp] ? ((usedOwn = true), plain(jp) ? unofficial[jp] : `${unofficial[jp]} (${jp})`) : null);
const lookup = jp => off(jp) ?? extra(jp);
// Japanese already in brackets after an English name is the original kept on purpose: never translated again
const bracketed = (str, at, m) => str[at - 1] === '(' && str[at + m.length] === ')';
const names = str => str.replace(re, (m, at) => (alone(str, at, m) && !bracketed(str, at, m) ? off(m) : m));
// a Japanese name inside other text: Japanese characters and 【…】 groups, joined by -, +, digits or roman numerals
const RUN = /(?:[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]|【[^】]*】)+(?:[\-+0-9IVX]*(?:[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]|【[^】]*】)+)*\+?(?:\([^)]*[\u3040-\u9fff][^)]*\))?/g;
// a translation placed against Latin text gets a space ("LBブースト(攻)II" → "LB Boost (ATK) (ブースト(攻)) II")
const spaced = (str, at, m, e) => (/[A-Za-z0-9)\]]/.test(str[at - 1] || '') ? ' ' : '') + e + (/[A-Za-z0-9([]/.test(str[at + m.length] || '') ? ' ' : '');
const runs = str => str.replace(RUN, (m, at) => { if (bracketed(str, at, m)) return m; const e = extra(m); return e ? spaced(str, at, m, e) : m; });
// a family member's English: its own name, else its base plus the ending ("+1", "II"), else the start and the ending
// translated apart ("究極召喚・" + "アレキサンダー" → "Ultimate Summon - Alexander")
const variant = (start, end) => {
  const name = (start + end).trim();
  const whole = lookup(name) ?? lookup(`${start}-${end}`.trim()); // フィジカルフォート skills [人・死霊-]: the record joins them with a hyphen
  if (whole) return whole;
  const m = name.match(/^(.*?)(\+\d*|[IVX]+)$/);
  if (m) { const b = off(m[1]); if (b) return b + m[2]; if (unofficial[m[1]]) { usedOwn = true; return `${unofficial[m[1]]}${m[2]} (${name})`; } }
  const a = off(start.trim()) ?? unofficial[start.trim()], z = off(end.trim()) ?? unofficial[end.trim()];
  if (a && z) { usedOwn = true; return `${a} ${z} (${name})`; }
  return null;
};
// The effect text writes a family of skills as a shared start and their endings: "of 明鏡・ skills [火華 / 雪華 (ids)]".
// An ending alone can match an unrelated skill, so each name is rebuilt in full and the list is only translated when
// every name in it has an English one ("of skills [Petals of Flame (ids) / ...]"); otherwise it stays as it is.
const family = str => str.replace(/(of|Gain) (\S*[\u3040-\u9fff\uff00-\uffef]\S*) skills \[([^\]]*)\]/g, (all, verb, start, list) => {
  const items = list.split(' / ').map(x => x.match(/^\s*(.*?)\s*(\([\d, ]+\))?\s*$/));
  const full = items.map(([, end, ids]) => [variant(start, end), ids || '']);
  return full.every(([e]) => e) ? `${verb} skills [${full.map(([e, ids]) => (ids ? `${e} ${ids}` : e)).join(' / ')}]` : all; // left whole
});
const translate = str => {
  if (!JP.test(str)) return str;
  const whole = lookup(str);
  if (whole) return whole;
  if (!/[A-Za-z]/.test(str)) return str; // a name nobody has: left as it is, never in pieces
  // English text: family lists first (kept whole when not all known), then source names, then our own
  const kept = [];
  // the Japanese originals kept in brackets after our own translations (" (乱舞)", " (究極の力 レインの欠片)") stay as they are
  const masked = family(str).replace(/(?:of|Gain) \S*[\u3040-\u9fff\uff00-\uffef]\S* skills \[[^\]]*\]| \((?=[^()]*[\u3040-\u9fff])[^()]*\)/g, m => `\u0000${kept.push(m) - 1}\u0000`);
  return runs(names(masked)).replace(/\u0000(\d+)\u0000/g, (m, i) => kept[+i]);
};

// the day of the Exvius Offline release these texts are from, not today: a build on another day must change nothing
const today = PIN.date;
const CREDIT = { label: 'Exvius Offline: English names for this unit\'s Japanese skill, limit burst, leader skill and item text', url: 'https://github.com/Elvlin/exvius-offline', read: today };
const OWN = { label: 'Names shown with the Japanese in brackets are this companion\'s own translations (no English source has them)', url: 'https://github.com/BigBoss00Snake/FFBE-Companion-App/blob/main/tools/jp-en-unofficial.json', read: today };
let files = 0, changed = 0, before = 0, after = 0;
const left = new Map();
const walk = (v, key) => {
  if (typeof v === 'string') {
    // the Japanese names kept on purpose (a unit's nameJp, an item's jpName) and links are never translated
    if (key === 'nameJp' || key === 'jpName' || key === 'url' || !JP.test(v)) return v;
    // already done when every Japanese word sits in brackets after English ("Healing Tone (いやしのトーン)", one level of
    // nested brackets allowed). The old test (no Japanese before the first bracket) also skipped sentences such as
    // "Enable unit to use Judgement Bolt (FFIX), …, いやしのハーモニー" and left 15 names untranslated (2026-12-11)
    if (!JP.test(v.replace(/ \((?:[^()]|\([^()]*\))*\)/g, g => (JP.test(g) ? '' : g)))) return v;
    before++;
    const t = translate(v);
    if (JP.test(t.replace(/ \((?=[^()]*[\u3040-\u9fff])[^()]*\)/g, ''))) { after++; for (const m of t.match(/[぀-ヿ㐀-鿿＀-￯][^\s,.;:()[\]]*/g) || []) left.set(m, (left.get(m) || 0) + 1); }
    return t;
  }
  if (Array.isArray(v)) return v.map(x => walk(x, key));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'sources' ? x : walk(x, k)]));
  return v;
};
for (const dir of ['units', 'team', 'items']) {
  for (const f of fs.readdirSync(path.join(DATA, dir))) {
    const p = path.join(DATA, dir, f), raw = fs.readFileSync(p, 'utf8');
    if (!JP.test(raw)) continue;
    usedOwn = usedOff = false;
    const obj = walk(JSON.parse(raw), '');
    // the unit page's sources say where the English came from
    if ((dir === 'units' || dir === 'items') && Array.isArray(obj.sources)) {
      const add = c => { if (!obj.sources.some(x => x.label === c.label)) obj.sources.push(c); };
      if (usedOff) add(CREDIT);
      if (usedOwn) add(OWN);
    }
    const out = JSON.stringify(obj);
    files++;
    if (out !== raw) { fs.writeFileSync(p, out); changed++; }
  }
}
/* ---------- item pages: names that point at something with an id, and our own translations (owner, 2026-12-10) ----------
   units by their id, linked items by their key, recipe books by the item they make; the rest through the dictionary,
   else our own translation with the Japanese in brackets ("Holy Sword II (聖なる剣II)") */
{
  const ix = JSON.parse(fs.readFileSync(path.join(DATA, 'items.json'), 'utf8')).rows;
  const ux = JSON.parse(fs.readFileSync(path.join(DATA, 'units.json'), 'utf8')).rows;
  const vx = (() => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'visioncards.json'), 'utf8')).rows || {}; } catch { return {}; } })();
  const headOf = v => { const i = String(v).search(/ \((?=.*[\u3040-\u9fff])/); return i > 0 ? v.slice(0, i) : v; };
  const english = v => v && !JP.test(headOf(v));
  const itemEn = new Map(); // an item's Japanese name -> its name on our pages
  for (const f of fs.readdirSync(path.join(DATA, 'items'))) { const d = JSON.parse(fs.readFileSync(path.join(DATA, 'items', f), 'utf8')); if (d.jpName && english(d.name)) itemEn.set(d.jpName.trim(), d.name); }
  const en0 = s => { // plain English for a Japanese name, or null
    s = String(s).trim();
    const v = dict.get(s) || (itemEn.has(s) ? headOf(itemEn.get(s)) : null) || unofficial[s];
    if (v) return v;
    const m = s.match(/^(.*?)[(（]([^()（）]+)[)）]$/);
    if (m && !JP.test(m[2])) { const b = en0(m[1]); return b ? `${b} (${m[2]})` : null; }
    return null;
  };
  const nm = s => {
    if (!s || !JP.test(headOf(s))) return s;
    if (dict.has(s)) return dict.get(s);
    if (itemEn.has(s)) return itemEn.get(s);
    const e = en0(s); if (e) return `${e} (${s})`;
    const m = s.match(/^(.*?)(\+\d+|IV|V?I{1,3}|V)$/);
    if (m && m[1]) { const b = en0(m[1]); if (b) return `${b}${/^\+/.test(m[2]) ? '' : ' '}${m[2]} (${s})`; }
    return s;
  };
  const MISSION = [
    [/^「(.+)」カテゴリのみ編成してクリア[(（]同行者を含む[)）]$/, (m, c) => `Clear with only "${en0(c) || c}" category units (companion included)`],
    [/^(\d+)ターン以内でクリア[(（]全バトル合計[)）]$/, (m, n) => `Clear within ${n} turns (all battles combined)`],
    [/^[?？]+$/, () => '??? (a hidden objective)'],
  ];
  const mission = s => { for (const [re, fn] of MISSION) { const m = s.match(re); if (m) return fn(...m); } return s; };
  let files = 0;
  for (const f of fs.readdirSync(path.join(DATA, 'items'))) {
    const p = path.join(DATA, 'items', f), raw = fs.readFileSync(p, 'utf8');
    if (!JP.test(raw)) continue;
    const d = JSON.parse(raw);
    const unit = r => { const n = ux[r.uid]?.[0]; if (JP.test(r.unit || '') && english(n)) r.unit = n; };
    (d.use?.awaken || []).forEach(unit); (d.get?.trust || []).forEach(unit);
    for (const x of d.use?.exchangesFor || []) if (JP.test(headOf(x.name))) {
      const n = (x.key && ix[x.key]?.[0]) || (x.type === 'UNIT' && ux[x.id]?.[0]) || (x.type === 'VISIONCARD' && vx[x.id]?.[0]);
      x.name = english(n) ? n : nm(x.name);
    }
    for (const x of d.use?.craftInto || []) if (JP.test(headOf(x.name)) && english(ix[x.key]?.[0])) x.name = ix[x.key][0];
    for (const r of d.get?.recipes || []) {
      if (r.bookName && JP.test(headOf(r.bookName))) r.bookName = r.bookName.replace(/^(Recipe: )(.*)$/, (a, pre, n) => pre + nm(n));
      if (r.from && JP.test(r.from)) r.from = nm(r.from);
      for (const x of r.mats || []) if (JP.test(headOf(x.name)) && english(ix[x.key]?.[0])) x.name = ix[x.key][0];
    }
    for (const g of d.grants || []) g.name = nm(g.name);
    // "Grant '聖なる剣II' passive": the quoted name as on its own line
    d.effects = (d.effects || []).map(e => e.replace(/'([^']+)'/g, (m, n) => `'${nm(n)}'`));
    // a list of skills: each name translated where we have one ("Enable unit to use 絆技： skills [... / ストップ回復 / ...]")
    for (const g of d.grants || []) g.effects = (g.effects || []).map(e => e.replace(/\[([^\]]*)\]/g, (m, l) => `[${l.split(' / ').map(nm).join(' / ')}]`).replace(/^(.*?)\s(\S*[\u3040-\u9fff]\S*)\s(skills)/, (m, a, b, c) => `${a} ${nm(b)} ${c}`));
    for (const r of d.get?.missions || []) if (r.how && JP.test(r.how)) r.how = r.how.replace(/^(Mission: )(.*)$/, (a, pre, t) => pre + mission(t));
    const out = JSON.stringify(d);
    if (out !== raw) { fs.writeFileSync(p, out); files++; }
  }
  console.log(`item pages: units, linked names and our own translations applied to ${files} pages`);
}
console.log(`dictionary: ${dict.size} Japanese names with an English one`);
console.log(`files with Japanese text: ${files}, rewritten: ${changed}; Japanese strings: ${before} → ${after} still Japanese`);
console.log('most common Japanese left:', [...left].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${k} ×${n}`).join(' · '));

/* ---------- Japan-only quests on item pages: their English event name, joined by the rewards they share ----------
   The datamine names late Japan quests in Japanese ("十賢者の脅威Lv1"), and no English text table has them. The wiki's
   Japan event page for the same event ("The Threat of the Ten Wise Men") lists the same rewards in its battles. Rewards
   that only one event gives (its pearls, its materials) join the two: an area whose quests give at least two of one
   event's own rewards, and more than any other event's, takes that event's English title (owner, 2026-12-10). */
{
  const CJKQ = /[぀-ヿ㐀-鿿＀-￯]/;
  const evIx = JSON.parse(fs.readFileSync(path.join(DATA, 'events-index.json'), 'utf8'));
  const giver = new Map(); // item key -> events (wiki battles) that give it
  for (const f of fs.readdirSync(path.join(DATA, 'battles'))) {
    const k = f.replace(/\.json$/, ''); if (!evIx.rows[k]) continue;
    const b = JSON.parse(fs.readFileSync(path.join(DATA, 'battles', f), 'utf8'));
    for (const bt of b.battles || []) for (const r of [...(bt.missions || []).flatMap(m => m[1]), ...(bt.clear || [])]) if (r[2] === 'i' && r[3]) { if (!giver.has(r[3])) giver.set(r[3], new Set()); giver.get(r[3]).add(k); }
  }
  const KP = { ITEM: 'i', EQUIP: 'e', MATERIA: 'm' };
  const areaVotes = new Map(); // Japanese area name -> Map(event key -> shared own rewards)
  for (const sv of ['gl', 'jp']) {
    let M, DG, W; try { M = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'cache', 'datamine', sv, 'missions.json'), 'utf8')); DG = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'cache', 'datamine', sv, 'dungeons.json'), 'utf8')); W = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'cache', 'datamine', sv, 'worlds.json'), 'utf8')); } catch { continue; }
    for (const m of Object.values(M)) {
      if (!CJKQ.test(m.name || '')) continue;
      const d = DG[m.dungeon_id]; if (!d) continue;
      const area = W[d.world_id]?.regions?.[d.region_id]?.subregions?.[d.subregion_id]?.names?.[0] || d.names?.[0];
      if (!area || !CJKQ.test(area)) continue;
      for (const rw of [...(m.rewards || []), ...(m.challenges || []).map(c => c.reward)]) {
        const key = Array.isArray(rw) && KP[rw[0]] ? `${KP[rw[0]]}${rw[1]}` : null;
        const evs = key && giver.get(key);
        if (!evs || evs.size !== 1) continue; // only rewards a single event gives
        const ev = [...evs][0];
        if (!areaVotes.has(area)) areaVotes.set(area, new Map());
        const v = areaVotes.get(area); v.set(ev, (v.get(ev) || 0) + 1);
      }
    }
  }
  const areaTitle = new Map();
  for (const [area, v] of areaVotes) {
    const [first, second] = [...v].sort((a, b) => b[1] - a[1]);
    if (first[1] >= 2 && (!second || first[1] > second[1])) areaTitle.set(area, evIx.rows[first[0]][0]);
  }
  // rewrite the quest rows of item pages: "十賢者の脅威Lv1" -> "The Threat of the Ten Wise Men Lv 1"
  const tr = s => {
    if (!s || !CJKQ.test(s)) return s;
    const m = s.match(/^(.*?)\s*(Lv\.?\s*\d+|EX\+?|EASY|NORMAL|HARD|・?EASY)?$/i);
    const base = (m?.[1] || s).replace(/・$/, '');
    // the wiki's English title when the rewards join them; else this companion's own translation, with the Japanese in
    // brackets so a mistake can be spotted (tools/jp-en-unofficial.json; owner, 2026-12-10)
    const t = areaTitle.get(base) || (unofficial[s] ? `${unofficial[s]} (${s})` : unofficial[base] ? `${unofficial[base]} (${base})` : null);
    if (t && unofficial[s] && !areaTitle.get(base)) return t;
    return t ? `${t}${m?.[2] ? ` ${m[2].replace(/^・/, '').replace(/^Lv\.?\s*/i, 'Lv ')}` : ''}` : s;
  };
  let rows = 0, files = 0;
  for (const f of fs.readdirSync(path.join(DATA, 'items'))) {
    const p = path.join(DATA, 'items', f), raw = fs.readFileSync(p, 'utf8');
    if (!raw.includes('"missions"') || !CJKQ.test(raw)) continue;
    const d = JSON.parse(raw); let ch = false;
    for (const r of d.get?.missions || []) {
      // an area and its dungeon often share a name: say it once ("Dimensional Vortex › X", not "… › X › X")
      const q = tr(r.quest), w = String(r.where || '').split(' › ').map(tr).filter((x, i, a) => x !== a[i - 1]).join(' › ');
      if (q !== r.quest || w !== r.where) { r.quest = q; r.where = w; rows++; ch = true; }
    }
    if (ch) { fs.writeFileSync(p, JSON.stringify(d)); files++; }
  }
  /* vision cards with only Japanese text (owner, 2026-12-10): name, description and music from Exvius Offline's text
     tables by the card's id; else our own translation with the Japanese in brackets. Skills were translated by the walk
     above; quests here as on item pages. The Japanese name stays as jpName. */
  {
    const tx = n => { try { return text(n); } catch { return {}; } };
    const VN = tx('F_TEXT_VISION_CARD_NAME'), VD = tx('F_TEXT_VISION_CARD_EXPLAIN_LONG'), VB = tx('F_TEXT_VISION_CARD_BGM');
    // the card under the app's own number (tools/eo-ids.mjs)
    for (const [o, id] of Object.entries(offlineIds(ROOT).v)) for (const [m, k] of [[VN, 'MST_VISION_CARD_NAME'], [VD, 'MST_VISION_CARD_EXPLAIN_LONG'], [VB, 'MST_VISION_CARD_BGM_NAME']]) if (!en(m[`${k}_${id}`]) && en(m[`${k}_${o}`])) m[`${k}_${id}`] = m[`${k}_${o}`].replace(k === 'MST_VISION_CARD_NAME' ? /\s*(?:\(JP\)|JP)$/ : /$^/, '');
    const own = v => (v && unofficial[v] ? `${unofficial[v]} (${v})` : v);
    // Japanese outside brackets: "Revenge of the Fallen Kingdom (亡国の逆襲)" is already done. Testing for any Japanese
    // made a second run copy that English text into jpName (21 cards, found and repaired 2026-12-11)
    const jpOutside = s => CJKQ.test(String(s || '').replace(/ \((?:[^()]|\([^()]*\))*\)/g, g => (CJKQ.test(g) ? '' : g)));
    const ixPath = path.join(DATA, 'visioncards.json'), vix = JSON.parse(fs.readFileSync(ixPath, 'utf8'));
    let vcs = 0;
    for (const f of fs.readdirSync(path.join(DATA, 'visioncards'))) {
      const p = path.join(DATA, 'visioncards', f), raw = fs.readFileSync(p, 'utf8');
      if (!CJKQ.test(raw)) continue;
      const d = JSON.parse(raw);
      if (jpOutside(d.name)) { d.jpName = d.name; d.name = en(VN[`MST_VISION_CARD_NAME_${d.id}`]) || own(d.name); }
      if (jpOutside(d.desc)) { d.descJp = d.desc; const e = en(VD[`MST_VISION_CARD_EXPLAIN_LONG_${d.id}`]) || unofficial[d.desc]; d.desc = e || d.desc; d.descOwn = !en(VD[`MST_VISION_CARD_EXPLAIN_LONG_${d.id}`]) && !!e; }
      if (jpOutside(d.music)) { const e = en(VB[`MST_VISION_CARD_BGM_NAME_${d.id}`]); d.music = e ? `♪${e.replace(/^♪/, '')}` : own(d.music); }
      for (const k of d.skills || []) { k.name = translate(k.name); k.effects = (k.effects || []).map(translate); }
      for (const r of d.get || []) { r.quest = tr(r.quest); r.where = String(r.where || '').split(' › ').map(tr).filter((x, i, a) => x !== a[i - 1]).join(' › '); }
      const out = JSON.stringify(d);
      if (out !== raw) { fs.writeFileSync(p, out); vcs++; }
      if (vix.rows[d.id] && d.name !== vix.rows[d.id][0]) vix.rows[d.id][0] = d.name;
    }
    fs.writeFileSync(ixPath, JSON.stringify(vix));
    console.log(`vision cards: English name, description and music applied to ${vcs} pages`);
  }
  console.log(`Japan-only quest areas named from the wiki's event pages by shared rewards: ${areaTitle.size} of ${areaVotes.size}; item pages ${files}, quest rows ${rows}`);
}
