// Drafts translations with a local model (Hy-MT3 in llama.cpp), so drafting costs nothing. A draft is never final:
// every text is reviewed against the English before it goes into tools/lang/work/<l>-*.json (tools/lang/RULES.md).
//   node tools/lang-draft.mjs <l> <texts.json>      a list of English texts, or an object whose keys are the texts;
//                                                   writes <texts>.<l>.draft.json
//   node tools/lang-draft.mjs <l> bench [kind]      the 60 fixed texts of tools/lang/bench/sample.json, with a score
//                                                   (kind: label, placeholder or sentence). Run it after a change of model,
//                                                   glossary or prompt and compare with the scores in the README.
// The model server: LLM_URL, or http://127.0.0.1:8090. Start it as in the README, "Languages".
// What the model gets with each text: the glossary terms in it, and the five most similar texts already reviewed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), [l, what, kind] = process.argv.slice(2);
const NAMES = { id: 'Indonesian', ja: 'Japanese', es: 'Spanish (Spain), addressing the reader as tú' }, URL_ = process.env.LLM_URL || 'http://127.0.0.1:8090';
if (!l || !what) { console.error('usage: node tools/lang-draft.mjs <l> <texts.json | bench [kind]>'); process.exit(1); }
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const marks = s => (s.match(/\{\d+\}|<\d+>/g) || []).sort().join(' ');
const bench = what === 'bench' ? read(path.join(ROOT, 'tools', 'lang', 'bench', 'sample.json')).filter(x => !kind || x.t === kind) : null;
const input = bench ? null : read(what), texts = bench ? bench.map(x => x.en) : Array.isArray(input) ? input : Object.keys(input);

// the glossary's table, read as it is: "a, b | x, y" pairs up; notes in brackets and after ; are dropped
const terms = [];
for (const row of fs.readFileSync(path.join(ROOT, 'tools', 'lang', `glossary.${l}.md`), 'utf8').split('\n')) {
  const c = row.split('|').map(x => x.trim()); if (c.length < 4 || /^-|^English$/.test(c[1])) continue;
  const a = c[1].replace(/\(.*?\)/g, '').split(/[,;/]/).map(x => x.trim()).filter(Boolean), t = c[2].replace(/\(.*?\)|（.*?）/g, '').split(';')[0].trim();
  const b = /^the same/.test(t) ? a : t.split(/,|、| \/ /).map(x => x.trim()).filter(Boolean);
  if (a.length === b.length) a.forEach((x, i) => terms.push([x, b[i]])); else if (b.length === 1) a.forEach(x => terms.push([x, b[0]]));
}
const termsIn = en => terms.filter(([e]) => e.length > 1 && new RegExp(`(^|[^a-z])${e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?([^a-z]|$)`, 'i').test(en)).slice(0, 12);

// reviewed texts as examples: the most alike by shared words, rare words counting more. Only with the same marks, or
// none: a {0} of an example was copied into the draft otherwise (2026-12-18).
const words = t => new Set(t.toLowerCase().match(/[a-z]{2,}/g) || []), key = t => t.toLowerCase().replace(/[^a-z]/g, '');
const held = new Set(bench ? read(path.join(ROOT, 'tools', 'lang', 'bench', 'sample.json')).map(x => key(x.en)) : []);
const memory = Object.entries(read(path.join(ROOT, 'site', 'lang', `${l}.json`))).filter(([e, x]) => typeof x === 'string' && x !== e && e.length < 260 && !held.has(key(e))).map(([e, x]) => [e, x, words(e), marks(e)]);
const df = new Map(); for (const [, , w] of memory) for (const x of w) df.set(x, (df.get(x) || 0) + 1);
const weight = x => Math.log(1 + memory.length / (df.get(x) || 1));
const alike = en => {
  const a = words(en), total = [...a].reduce((s, x) => s + weight(x), 0), m = marks(en);
  return memory.filter(r => !r[3] || r[3] === m).map(([e, x, w]) => { let both = 0, own = 0; for (const y of w) { own += weight(y); if (a.has(y)) both += weight(y); } return [both / (total + own - both || 1), e, x]; })
    .filter(r => r[0] > .12 && (!bench || r[0] < .8)).sort((p, q) => q[0] - p[0]).slice(0, 5).map(r => [r[1], r[2]]);
};
const ask = async (en, pairs) => {
  const prompt = (pairs.length ? `Reference the following translations:\n${pairs.map(([e, x]) => `${e} translates to ${x}`).join('\n')}\n\n` : '')
    + `Translate the following text into ${NAMES[l] || l}. Note that you must ONLY output the translated result without any additional explanation:\n\n${en}`;
  const r = await (await fetch(`${URL_}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: prompt }], temperature: 0, top_k: 1, repeat_penalty: 1.05, max_tokens: 500, seed: 1 }) })).json();
  if (!r.choices) throw new Error(JSON.stringify(r).slice(0, 300));
  return r.choices[0].message.content.trim();
};
const numbers = s => (s.replace(/\{\d+\}|<\d+>/g, '').match(/\d+/g) || []).sort().join();
const fault = (en, x) => (marks(x) !== marks(en) ? 'placeholders' : numbers(x) !== numbers(en) ? 'numbers' : /(.{2,12}?)\1{4,}/.test(x) ? 'repeats itself' : x === en && words(en).size > 2 ? 'left in English' : '');
const out = {}, flagged = []; let again = 0;
const one = async en => {
  let x = await ask(en, [...alike(en), ...termsIn(en)]), f = fault(en, x);
  if (f) { again++; const y = await ask(en, termsIn(en)); if (!fault(en, y)) { x = y; f = ''; } } // the examples misled it: once more without them
  out[en] = x; if (f) flagged.push(`${f}: ${en.slice(0, 90)}\n     => ${x.slice(0, 120)}`);
};
// as many at a time as the server has places for (llama.cpp -np; LLM_JOBS)
{ const wait = [...texts]; await Promise.all(Array.from({ length: +process.env.LLM_JOBS || 1 }, async () => { while (wait.length) await one(wait.shift()); })); }
console.log(`${l}: ${texts.length} drafts, ${again} asked twice, ${flagged.length} to look at first`); flagged.forEach(x => console.log('  ' + x));
if (!bench) { const to = what.replace(/\.json$/, '') + `.${l}.draft.json`; fs.writeFileSync(to, JSON.stringify(out, null, 1)); console.log('written:', to, '(drafts: review every one)'); } else {
  // closeness to the reviewed text: shared runs of 1 to 6 letters, 0 to 100 (as chrF). A direction, not a grade.
  const runs = (s, n) => { const m = new Map(); s = s.replace(/\s/g, ''); for (let i = 0; i + n <= s.length; i++) m.set(s.slice(i, i + n), (m.get(s.slice(i, i + n)) || 0) + 1); return m; };
  const close = (h, r) => { let P = 0, R = 0, k = 0; for (let n = 1; n <= 6; n++) { const a = runs(h, n), b = runs(r, n), sum = m => [...m.values()].reduce((p, q) => p + q, 0), x = sum(a), y = sum(b); if (!y) continue; k++; if (!x) continue; let o = 0; for (const [g, v] of a) o += Math.min(v, b.get(g) || 0); P += o / x; R += o / y; } P /= k || 1; R /= k || 1; return P + R ? 500 * P * R / (4 * P + R) : 0; };
  for (const t of [...new Set(bench.map(x => x.t))]) { const b = bench.filter(x => x.t === t); console.log(`  ${t}: closeness ${(b.reduce((s, x) => s + close(out[x.en], x[l]), 0) / b.length).toFixed(0)}, same as reviewed ${b.filter(x => out[x.en] === x[l]).length}/${b.length}, marks broken ${b.filter(x => marks(out[x.en]) !== marks(x.en)).length}`); }
}
