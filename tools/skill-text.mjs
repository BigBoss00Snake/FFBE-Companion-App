// skill-text.mjs: an ability's effect lines from its datamine record, with the abilities it only names written out.
// About 6,000 records say nothing but "Unlock Shadow Self (918496) on turn 1 [5 turns CD]" or "Use Moonlight (515070) once":
// the number leads to the record that says what it does (owner, 2026-12-12). Used by ffbe-units.mjs and eo-skills.mjs.
//   Unlock X on turn 1 [5 turns CD]         -> "Usable from turn 1, 5-turn cooldown", then X's own lines
//   Use X once                              -> X's own lines
//   Gain / Use / Cast X at the start of ... -> "At the start of a battle: ..." before each of X's lines (a moment, not a
//   ... next turn, after a 2 turn delay,       standing bonus: site/app/stats.js only adds up lines that start with Increase)
//   ... when ...
// Anything else that names an ability (counters, "Gain 3-cast of ...") keeps its line. One level deep: what X itself names stays a name.
const DUD = /^(?:Unknown |Error:|Dummy entry$)/i, EMPTY = /^(?:Unknown |Error:|Dummy entry$|No effect$)/i;
const USES = /^\[\d+ uses? per battle\]$/;
export const COOLDOWN = /^Usable from turn \d+, \d+-turn cooldown$/;

/* Codes the datamine's text leaves as bare numbers (owner, 2026-12-17: "the remove effects only shows up as numbers").
   Worked out from the data itself, not guessed:
   - "Remove effects 27, 28 … 34": every element imbue removes the other seven, so the one it leaves out is its own
     element (Fire Imbue leaves out 27, Ice 28 … Dark 34); the wiki's own lists say the same ("Fire element added to
     physical attack" … in that order). 1-4 and 9-16 the datamine names itself ("Remove buffs to ATK …", "… resistance"),
     5 is "Reductions to ATK" on the wiki, 17-24 "Reductions to fire resistance" …, 25 "Cover", 35 "Mirage" (Fang).
     36 (two abilities) is named nowhere: it reads as one effect the game data doesn't name.
   - "LB modifier of skill effect type 22": the number is the damage effect's own type; each name below is what the
     datamine writes for effects of that type ("Physical damage (1x, 2.1x to Avian monsters, ATK)" is type 22). */
const ELS = ['Fire', 'Ice', 'Lightning', 'Water', 'Wind', 'Earth', 'Light', 'Dark'], ST = ['ATK', 'DEF', 'MAG', 'SPR'];
const and = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const RM = [
  [1, ST, n => `buffs to ${and(n)}`],
  [5, ST, n => `reductions to ${and(n)}`],
  [9, ELS, n => (n.length === 8 ? 'buffs to all element resistances' : `buffs to ${and(n)} resistance`)],
  [17, ELS, n => (n.length === 8 ? 'reductions to all element resistances' : `reductions to ${and(n)} resistance`)],
  [25, ['cover'], () => 'cover effects'],
  [27, ELS, n => (n.length === 8 ? 'every element added to physical attacks' : `the ${and(n)} element${n.length > 1 ? 's' : ''} added to physical attacks`)],
  [35, ['Mirage'], () => 'Mirage'],
];
export const removeNames = codes => {
  const parts = [], left = new Set(codes);
  for (const [first, names, say] of RM) {
    const got = names.filter((_, i) => left.delete(first + i));
    if (got.length) parts.push(say(got));
  }
  if (left.size) parts.push(left.size === 1 ? "one effect the game data doesn't name" : `${left.size} effects the game data doesn't name`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, plus ${parts.at(-1)}` : parts[0];
};
const DMG = { 1: 'physical damage', 15: 'magic damage', 21: 'physical damage that ignores cover', 22: 'physical damage with a monster-type bonus',
  23: 'magic damage with a monster-type bonus', 70: 'magic damage that ignores reflect', 72: 'magic damage that grows with each consecutive use',
  102: 'DEF-based physical damage', 124: 'evoke damage (MAG and SPR)', 1016: 'morale-based damage' };
export const DAMAGE_TYPES = DMG;
const named = s => s
  .replace(/^Remove effects ([\d, ]+?(?: and \d+)?) from (.+)$/, (m, list, who) => { const r = removeNames(list.split(/, | and /).map(Number)); return `Remove ${r}${r.includes(', plus ') ? ',' : ''} from ${who}`; })
  .replace(/skill effect type (\d+)/g, (m, n) => DMG[n] || 'one other kind of damage');

/* what kind of hit an ability or LB is (owner, 2026-12-17: "abilities do not state if they are red, blue, green"):
   atk Physical / Magic / Hybrid only when it deals damage (the game also types revives and buffs, which hit nothing;
   evoke-style damage has no type of its own), school the colour of a spell (White / Black / Green / Blue),
   el the elements it deals (element_inflict) */
const HITS = /\b(?:damage|attacks?) \(|^Fixed\*? damage|\bInstant KO\b|Cast Death/;
// the picture the game gives a skill: "20" for ability_20.png, else the file's own name (global_ability_10101) (2026-12-18)
export const iconOf = r => String(r?.icon || '').replace(/\.png$/, '').replace(/^ability_(?=\d+$)/, '');
export const hitOf = (r, type = r?.attack_type ?? r?.damage_type) => {
  const lines = [...(r?.effects || []), ...(r?.max_level || [])].flat(2).filter(x => typeof x === 'string'), hits = lines.some(x => HITS.test(x));
  const atk = hits && ['Physical', 'Magic', 'Hybrid'].includes(type) ? type : hits && lines.some(x => /EvoMAG/.test(x)) ? 'Evoke' : null;
  const el = Array.isArray(r?.element_inflict) ? r.element_inflict.filter(x => typeof x === 'string') : [];
  return { ...(iconOf(r) ? { ic: iconOf(r) } : {}), ...(atk ? { atk } : {}), ...(r?.magic_type ? { school: r.magic_type } : {}), ...(el.length && atk ? { el } : {}) };
};

// record numbers out; and the datamine's own slips: a missing name or target ("LB modifier of  by 1x"), and 99999 turns
// (an amount in brackets after "barrier" or "damage" is a value, not a record: "HP barrier (10000000)", "Fixed damage (10000)")
export const tidy = s => named(s.replace(/(?<!(?:barrier|damage)\s*)\s*\(\d{5,}\)/g, '').replace(/\n\s*(?:Error: unexpected value|Unknown [^\n]*|Dummy entry)(?=\n|$)/g, '').replace(/ of {2}by /g, ' by ').replace(/ to {2}after /g, ' after ').replace(/ for 99999 turns/g, ' for this fight')
  // the datamine keeps the minus when all the numbers of a line are one ("Reduce ATK, DEF, MAG and SPR by -80%"): said once (2026-12-18)
  .replace(/^(Reduce [^\n]*?) by -(\d+)%/gm, '$1 by $2%').replace(/^Increase Accuracy by -(\d+)%/gm, 'Reduce accuracy by $1%'));

/* "Error: unexpected value": the datamine words effect type 163 ("Increase damage received from swords by 40% to one
   enemy for 3 turns") only when it names one weapon type. learnWords() reads its own one-weapon lines for the weapon and
   target words, then fixRaw() writes the many-weapon ones the same way (Abracadabruff: staffs and rods, as on the wiki).
   Anything it can't word stays out, as before. */
const WEAPON = new Map(), TARGET = new Map();
export function learnWords(...dicts) {
  for (const d of dicts) for (const v of Object.values(d || {})) for (const [texts, raws] of pairsOf(v)) raws.forEach((r, i) => {
    if (!Array.isArray(r) || r[2] !== 163) return;
    const t = [texts[i]].flat(2)[0], m = typeof t === 'string' && /^Increase damage received from (.+?) by \d+% to (.+?) for \w+ turns?$/.exec(t);
    const ids = [r[3]?.[0]].flat();
    if (!m) return;
    TARGET.set(`${r[0]},${r[1]}`, m[2]);
    if (ids.length === 1) WEAPON.set(ids[0], m[1]);
  });
}
function fixRaw(r) {
  if (!Array.isArray(r) || r[2] !== 163) return null;
  const [ids, a, b, , turns] = r[3] || [], who = TARGET.get(`${r[0]},${r[1]}`), w = [ids].flat().map(x => WEAPON.get(x));
  if (!who || !w.length || w.some(x => !x) || !Number.isFinite(a) || !Number.isFinite(turns)) return null;
  return `Increase damage received from ${and(w)} by ${a}%${b && b !== a ? ` to ${b}%` : ''} to ${who} for ${turns === 1 ? 'one turn' : `${turns} turns`}`;
}
// [texts, raws] pairs of a record: an ability's effects; a limit burst's first and top level
function pairsOf(v) {
  if (Array.isArray(v?.effects)) return [[v.effects, v.effects_raw || []]];
  if (Array.isArray(v?.max_level)) return [[v.min_level || [], v.levels?.[0]?.[1] || []], [v.max_level, v.levels?.at(-1)?.[1] || []]];
  return [];
}
const linesOf = (texts, raws = []) => (texts || []).flatMap((t, i) => {
  const s = [t].flat(2).filter(x => typeof x === 'string');
  return /^Error: unexpected value$/.test(s[0] || '') ? [fixRaw(raws[i]) || s[0]] : s;
});
const flat = r => (Array.isArray(r?.effects) ? linesOf(r.effects, r.effects_raw) : []);
// a limit burst's lines at its first ('min') or top ('max') level, tidied like an ability's
export const lbLines = (x, at = 'max') => {
  const [min, max] = pairsOf(x);
  const [texts, raws] = (at === 'min' ? min : max) || [];
  return linesOf(texts, raws).filter(s => !DUD.test(s)).map(tidy);
};

function when(rest) {
  let m;
  if (/^next turn on caster$/.test(rest)) return 'Next turn';
  if ((m = /^after an? (\w+) turn delay on caster$/.exec(rest))) return m[1] === 'one' || m[1] === '1' ? 'After 1 turn' : `After ${m[1]} turns`;
  return /^(?:at the start of|when|on) /.test(rest) ? rest[0].toUpperCase() + rest.slice(1) : null;
}

// rec: a datamine skill record; find(id): the record of the ability it names; passive: a passive's lines always say when
export function skillLines(rec, find, { passive = false, max = 16 } = {}) {
  const out = [];
  for (const line of flat(rec)) {
    if (DUD.test(line)) continue;
    // exactly one ability named (a name can hold brackets of its own: "Avoid (2B -Neo Vision-)")
    const m = (line.match(/\(\d{5,}\)/g) || []).length === 1 ? /^(?:Unlock|Use|Gain|Cast) .*\((\d{5,})\) ([^()]+)$/.exec(line) : null;
    const inner = m && flat(find(m[1])).filter(x => !EMPTY.test(x)).map(tidy);
    if (!inner?.length) { out.push(tidy(line)); continue; }
    const cd = /^on turn (\d+) \[(\w+) turns? CD\]$/.exec(m[2]);
    const at = cd ? null : m[2] === 'once' ? (passive ? 'Once' : '') : when(m[2]);
    if (cd) out.push(`Usable from turn ${cd[1]}, ${cd[2] === 'one' ? 1 : cd[2]}-turn cooldown`, ...inner.map(x => (passive ? `When used: ${x[0].toLowerCase() + x.slice(1)}` : x)));
    else if (at === '') out.push(...inner);
    else if (at) {
      const uses = inner.filter(x => USES.test(x)).map(x => ` (${x.slice(1, -1)})`).join('');
      out.push(...inner.filter(x => !USES.test(x)).map(x => `${at}${uses}: ${x[0].toLowerCase() + x.slice(1)}`));
    } else out.push(tidy(line));
  }
  return [...new Set(out)].slice(0, max);
}
