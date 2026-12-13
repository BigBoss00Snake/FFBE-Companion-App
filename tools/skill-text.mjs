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
// record numbers out; and the datamine's own slips: a missing name or target ("LB modifier of  by 1x"), and 99999 turns
export const tidy = s => s.replace(/\s*\(\d{5,}\)/g, '').replace(/ of {2}by /g, ' by ').replace(/ to {2}after /g, ' after ').replace(/ for 99999 turns/g, ' for this fight');
const flat = r => (Array.isArray(r?.effects) ? r.effects.flat(2) : []).filter(x => typeof x === 'string');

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
