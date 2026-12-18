// fx-lang.js: the game's effect lines in Japanese and Indonesian, by rule (owner, 2026-12-18). A line is a base sentence with
// parts around it ("At the start of a battle: | increase ATK by 20% | for 3 turns | to all allies | (can not be removed)").
// The parts are taken off one by one, each is put into the language's own order, and the base is looked up in BASE
// (fx-lines.js). A line with a part nobody has written down stays in English as a whole: never half a sentence, never a guess.
// The words are the game's own (tools/lang/glossary.*.md). Coverage: node tools/fx-cover.mjs.
import { BASE, FRONT, BACK } from './fx-lines.js';

let L = 0, nameOf = s => s; // 0 ja, 1 id; how a skill's or unit's name is said

/* ---------- words ---------- */
const W = t => Object.fromEntries(t.trim().split('\n').map(l => { const [k, ...v] = l.split('|').map(x => x.trim()); return [k.toLowerCase(), v]; }));
const STAT = W(`HP|HP|HP
MP|MP|MP
ATK|攻撃|ATK
DEF|防御|DEF
MAG|魔力|MAG
SPR|精神|SPR
LB|LB|LB
limit burst|LB|LB
EVO MAG|召喚魔力|EVO MAG
EvoMAG|召喚魔力|EVO MAG
EVO|召喚|EVO
accuracy|命中率|akurasi
all stats|全能力|semua status`);
const ELEM = W(`Fire|火|api
Ice|氷|es
Lightning|雷|petir
Water|水|air
Wind|風|angin
Earth|土|tanah
Light|光|cahaya
Dark|闇|kegelapan
non-elemental|無|tanpa elemen`);
const AIL = W(`Poison|毒|poison
Blind|暗闇|blind
Sleep|睡眠|sleep
Silence|沈黙|silence
Paralyze|麻痺|paralyze
Paralysis|麻痺|paralyze
Confusion|混乱|confuse
Confuse|混乱|confuse
Disease|病気|disease
Petrify|石化|petrify
Petrification|石化|petrify
Stop|ストップ|stop
Charm|魅了|charm
Berserk|バーサク|berserk
Zombie|ゾンビー|zombie
Death|即死|death`);
const RACE = W(`Beast|獣系|monster
Avian|鳥系|makhluk bersayap
Aquatic|水棲系|makhluk perairan
Demon|悪魔系|demon
Human|人系|manusia
Machina|機械系|mesin
Dragon|竜系|naga
Fairy|精霊系|peri
Fairie|精霊系|peri
Insect|虫系|serangga
Stone|石系|batu
Plant|植物系|tumbuhan
Reaper|死霊系|reaper`);
const GEAR = W(`short sword|短剣|belati
dagger|短剣|belati
sword|剣|pedang
great sword|大剣|pedang besar
katana|刀|katana
staff|杖|staff
rod|ロッド|tongkat
bow|弓|busur
axe|斧|kapak
hammer|ハンマー|palu
spear|槍|tombak
instrument|楽器|instrumen
whip|鞭|cambuk
throwing weapon|投擲武器|senjata lempar
gun|銃|senapan
mace|メイス|gada
fist weapon|格闘武器|senjata tinju
fist|格闘武器|senjata tinju
light shield|軽盾|perisai ringan
heavy shield|重盾|perisai berat
hat|帽子|topi
helm|兜|helm
clothes|服|pakaian
cloth armor|服|pakaian
light armor|軽鎧|armor ringan
heavy armor|重鎧|armor berat
robe|ローブ|jubah
accessory|アクセサリー|aksesori
shield|盾|perisai
armor|防具|armor
weapon|武器|senjata`);
const MAGIC = W(`white magic|白魔法|magic putih
black magic|黒魔法|magic hitam
green magic|緑魔法|magic hijau
blue magic|青魔法|magic biru
ability|アビリティ|ability
abilities|アビリティ|ability`);
const CAST = W(`Dual|2|2
Triple|3|3
Quadra|4|4`);
const TARGET = W(`caster|自分|diri sendiri
self|自分|diri sendiri
the caster|自分|diri sendiri
one ally|味方1体|satu teman
an ally|味方1体|satu teman
target|対象|target
one random ally|ランダムな味方1体|satu teman acak
one ally on the party|パーティの味方1体|satu teman di party
all allies|味方全体|semua teman
the rest of the party|自分以外の味方全体|semua teman selain diri sendiri
one ally, except caster|自分以外の味方1体|satu teman selain diri sendiri
all allies, except caster|自分以外の味方全体|semua teman selain diri sendiri
one enemy|敵1体|satu musuh
an enemy|敵1体|satu musuh
one random enemy|ランダムな敵1体|satu musuh acak
all enemies|敵全体|semua musuh
all units|敵味方全体|semua unit`);

/* ---------- pieces ---------- */
const num = s => (L ? s.replace(/[.,](?=\d)/g, c => (c === ',' ? '.' : ',')) : s);
const times = s => (L ? num(s) : s.replace(/(\d)x/g, '$1倍').replace(/ - /g, '〜'));
const pct = s => (L ? num(s) : s.replace(/%(?:-|~| - )(?=\d)/g, '%〜'));
const SPLIT = /, and | and | & |, | or |\//;
const listed = (out, s) => { const or = / or /.test(s || ''); return L ? (out.length < 3 ? out.join(or ? ' atau ' : ' dan ') : `${out.slice(0, -1).join(', ')}, ${or ? 'atau' : 'dan'} ${out.at(-1)}`) : out.join(or ? 'または' : '・'); };
const words = (T, join) => s => { const out = s.split(SPLIT).filter(Boolean).map(x => (T[x.toLowerCase()] || T[x.toLowerCase().replace(/s$/, '')] || [])[L]); return out.some(x => x == null) ? null : join(out, s); };
const alt = T => Object.keys(T).sort((a, b) => b.length - a.length).join('|');
const many = T => `((?:${alt(T)})s?(?:(?:, and |, | and | & | or |/)(?:${alt(T)})s?)*)`;
// a skill's name with its step: the game names the skill, the step stays ("Darkga+2" is ダーガ+2)
const oneName = x => { const t = x.trim().replace(/ \((?:\d{5,}(?:, )?)+\)$/, ''), n = nameOf(t); if (n !== t) return n; const m = /^(.+?)(\+\d+)$/.exec(t); return m ? nameOf(m[1]) + m[2] : t; };
// a run of skill names; null when there is more in it than names ("…, or X, if used after Y", "X on caster")
function skillNames(s) {
  if (!/^(?:[\p{Lu}\d"'«]|skills \[)/u.test(s) || /\((?:max|ignore|can not|\d[\d.]*x)| innate |-cast of | except |^\d+-cast/.test(s)) return null;
  const g = /^(?:(.+) )?skills \[([^[\]]*)\]$/i.exec(s); // "Quick Hit skills [ / +1 / +2]": the skill and its steps
  if (g && g[2].split(/ ?\/ ?/).some(x => /^\(/.test(x.trim()) || /^\++$/.test(x.trim()) || /, and /.test(g[1] || ''))) return null;
  if (g) return listed(g[2].split(/ ?\/ ?/).map(x => x.trim()).map(x => (x && !/^\+\d/.test(x) ? oneName(x) : oneName((g[1] || '') + x))), '');
  if (/(?:^|[ ,])(?:or|if used|uses? of|after an?|to caster|on caster|next turn|(?:on|to) (?:all|one)|at the start|for \d+ turns?|for one turn|by \(?\d|instead|when|chance|skills?|\[)(?: |,|$)/.test(s)) return null;
  return listed(s.replace(/ \((?:\d{5,}(?:, )?)+\)/g, '').replace(/(\+\d+) (?=[A-Z])/g, '$1, ').split(/, | and (?=[A-Z])/).map(oneName), '');
}
const target = s => {
  const t = TARGET[s.toLowerCase()]; if (t) return t[L];
  const m = /^all (.+) allies$/i.exec(s); if (!m) return null;
  const e = ELEM[m[1].toLowerCase()]; if (e) return L ? `semua teman berelemen ${e[1]}` : `${e[0]}属性の味方全体`;
  return L ? `semua teman kategori ${nameOf(m[1])}` : `「${nameOf(m[1])}」の味方全体`;
};
const PIECE = {
  n: ['([+-]?\\d+(?:[.,]\\d+)*(?:(?:-| - )\\d+(?:[.,]\\d+)*)?)', s => (L ? num(s) : s.replace(/(\d)(?:-| - )(?=\d)/g, '$1〜'))], x: ['(\\d[\\d,.]*x(?: - \\d[\\d,.]*x)?)', times], p: ['(\\d[\\d,.]*%?(?:(?:-|~| - | ?/ ?)\\d[\\d,.]*)?%)', pct], m: [many(MAGIC), words(MAGIC, listed)], c: [`(${alt(CAST)})`, s => CAST[s.toLowerCase()][L]],
  s: [many(STAT), words(STAT, listed)], a: [many(AIL), words(AIL, listed)], r: [many(RACE), words(RACE, listed)], w: [many(GEAR), words(GEAR, listed)],
  e: [many(ELEM), words(ELEM, (o, s) => (L ? listed(o, s) : `${listed(o, s)}属性`))],
  t: [`(${alt(TARGET)}|all [^():%]{2,40}? allies)`, target], k: ['([A-Z0-9][^%:]*?|skills \\[[^[\\]]*\\])', skillNames],
};

/* ---------- reading the tables ---------- */
// "%n" and its like become groups; other groups are optional words. order[i] = what group i+1 holds
function compile(src) {
  const order = []; for (const m of src.matchAll(/\\.|%([npxsaerwtkmc])|\((?!\?)/g)) if (m[1]) order.push(m[1]); else if (m[0] === '(') order.push(null);
  return { re: src.replace(/%([npxsaerwtkmc])/g, (_, k) => PIECE[k][0]), order };
}
// the Japanese and Indonesian are the last two columns; a "|" inside the pattern is allowed
const split = l => { const p = l.split('|'); return [p.slice(0, -2).join('|'), p.slice(-2)]; };
const rowsOf = t => t.split('\n').filter(l => l.trim());
let base, front, back;
function build() {
  base = new Map(); front = []; back = [];
  for (const l of rowsOf(BASE)) { const [en, to] = split(l), c = compile(en), key = /^[A-Za-z]/.test(en) ? en.match(/^[A-Za-z-]+/)[0].toLowerCase() : '#'; (base.get(key) || base.set(key, []).get(key)).push({ re: new RegExp(`^${c.re}$`, 'i'), order: c.order, to }); }
  for (const l of rowsOf(FRONT)) { const [en, to] = split(l), c = compile(en); front.push({ re: new RegExp(`^${c.re}${en.startsWith('\\[') ? ' ' : ': ?'}`, 'i'), order: c.order, to }); }
  for (const l of rowsOf(BACK)) { const [en, to] = split(l.slice(2)), c = compile(en); back.push({ k: l[0], re: new RegExp(`${c.re}$`, 'i'), order: c.order, to }); }
}
// the pieces of a match in the language; null when one has no translation
function pieces(m, order) {
  const v = {}; for (let i = 0; i < order.length; i++) { const raw = m[i + 1]; if (raw == null) continue; const x = order[i] ? PIECE[order[i]][1](raw) : '\u0001'; if (x == null) return null; v[i + 1] = x; }
  return v;
}
// {…$4…} is left out when piece 4 is not in the line
const fillIn = (tpl, v) => tpl.replace(/\{([^{}]*)\}/g, (_, x) => ([...x.matchAll(/\$(\d)/g)].every(m => v[m[1]]) ? x : '')).replace(/\$(\d)/g, (_, i) => v[i] ?? '').replace(/\u0001/g, '').trim();

function core(s) {
  const word = s.match(/^[A-Za-z-]+/)?.[0].toLowerCase();
  for (const r of [...((word && base.get(word)) || []), ...base.get('#')]) { const m = r.re.exec(s), v = m && pieces(m, r.order); if (v) return fillIn(r.to[L], v); }
  return null;
}
function line(s0) {
  let s = s0.trim().replace(/\s+/g, ' '); if (!s) return null;
  const auto = /^Auto cast \[(.+)\] at the start of a battle$/.exec(s); if (auto) s = `At the start of a battle: ${auto[1]}`; // the same thing, said another way
  for (const f of front) { // a condition in front
    const m = f.re.exec(s), v = m && pieces(m, f.order); if (!v) continue;
    const head = fillIn(f.to[L], v), rest = s.slice(m[0].length); if (!rest) return head + (L ? ':' : '：');
    const x = line(rest); if (x == null) return null;
    if (/^[[［]/.test(head)) return L ? `${head} ${x}` : head + x;
    return L ? `${head}: ${/^(?:[A-Z][a-z])/.test(x) ? x[0].toLowerCase() + x.slice(1) : x}` : `${head}${/^[^（]*：/.test(x) ? '、' : '：'}${x}`;
  }
  const got = { c: [], d: [], o: [], t: [] };
  for (let i = 0; i < 7; i++) {
    const whole = core(s); if (whole != null) return assemble(whole, got, s);
    s = s.replace(/\.$/, ''); let hit = false;
    for (const b of back) { if (b.k === 't' && got.t.length) continue; const m = b.re.exec(s); if (!m || !m.index) continue; const v = pieces(m, b.order); if (!v) continue; got[b.k].unshift(fillIn(b.to[L], v)); s = s.slice(0, m.index); hit = true; break; }
    if (!hit) return null;
  }
  return null;
}
// Japanese: condition, target, effect (how long, notes). Indonesian: effect, target, how long, condition (notes)
function assemble(b, g, s) {
  if (L) return [b, g.t.length && `${/^Remove/i.test(s) ? 'dari' : /^(?:Recover|Restore|Revive|Cure|Regenerate|Auto-revive|Dodge|Grant|Gain)/i.test(s) ? 'untuk' : 'pada'} ${g.t[0]}`, ...g.d, ...g.c, g.o.length && `(${g.o.join(', ')})`].filter(Boolean).join(' ');
  const note = [...g.d, ...g.o]; return `${g.c.length ? `${g.c.join('、')}：` : ''}${g.t.length ? `${g.t[0]}：` : ''}${note.length ? (b.endsWith('）') ? `${b.slice(0, -1)}、${note.join('、')}）` : `${b}（${note.join('、')}）`) : b}`;
}
// lang, how names are said -> a function: an effect text -> its translation, or null
export default function make(lang, name) {
  L = lang === 'id' ? 1 : 0; nameOf = name || (s => s); build();
  return t => { if (t.length > 1500) return null; if (!t.includes('\n')) return line(t); const l = t.split('\n'), x = l.map(v => (v.trim() ? line(v) : v)); return x.every(v => v != null) ? x.join('\n') : null; };
}
