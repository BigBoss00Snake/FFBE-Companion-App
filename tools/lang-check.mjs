// lang-check.mjs: the format role of the translation flow (owner, 2026-12-18). Checks every translated text against its English:
// placeholders, elements, numbers, names that stay, glossary terms, leftover English, length of labels, punctuation.
//   node tools/lang-check.mjs <ja|id|es> [file.json]     default: site/lang/<l>.json. Prints each fault; exit 1 when a hard one is found.
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), [l, file] = process.argv.slice(2), J = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const T = J(file || path.join(ROOT, 'site', 'lang', `${l}.json`)), en = J(path.join(ROOT, 'tools', 'cache', 'lang-en.json'));
const tok = s => (s.match(/\{\d+\}|<\d+>/g) || []).sort().join(' '), nums = s => (s.replace(/\{\d+\}|<\d+>/g, ' ').replace(/(\d)[.,](?=\d)/g, '$1.').match(/\d+(?:\.\d+)*/g) || []).sort().join(' ');
// English term -> what must be in the translation when the English has it (any of them)
const TERMS = {
  ja: [[/\blimit bursts?\b|\bLBs?\b/i, /リミットバースト|LB/], [/\bespers?\b/i, /幻獣/], [/\bvision cards?\b/i, /ビジョンカード/], [/\bfragments?\b/i, /欠片/], [/\bbrave shift/i, /ブレイブシフト|BS/], [/\blapis\b/i, /ラピス/], [/\bmateria\b/i, /マテリア/], [/\bunits?\b/i, /ユニット|体/], [/\bcooldown/i, /再使用/], [/\bmorale\b/i, /士気/], [/\bvortex\b/i, /次元の狭間|ヴォルテクス/], [/\bpearls?\b/i, /珠/], [/\bchains?\b/i, /チェイン/], [/\bfire resist/i, /火属性耐性/], [/\btrust master/i, /トラストマスター/]],
  id: [[/\blimit bursts?\b|\bLBs?\b/i, /limit burst|LB/i], [/\bespers?\b/i, /esper/i], [/\bvision cards?\b/i, /kartu vision/i], [/\bfragments?\b/i, /fragmen/i], [/\bbrave shift/i, /brave shift|BS/i], [/\blapis\b/i, /lapis/i], [/\bmateria\b/i, /materia/i], [/\bunits?\b/i, /unit/i], [/\bturns?\b(?! (on|off|up|into|it))/i, /giliran/i], [/\bmorale\b/i, /moral/i], [/\bvortex\b/i, /vorteks/i], [/\bpearls?\b/i, /mutiara/i], [/\bevasion|\bdodge/i, /hindar/i], [/\bexpeditions?\b/i, /ekspedisi/i], [/\bequipment\b/i, /perlengkapan|pakai|guna/i]],
  es: [[/\blimit bursts?\b|\bLBs?\b/i, /estallidos? l[ií]mite|\bEL\b|limit burst|\bLB\b/i], [/\bespers?\b/i, /esper/i], [/\bvision cards?\b/i, /cartas? de visi[oó]n|cartas?|\bCV\b|vision card/i], [/\bfragments?\b/i, /fragment/i], [/\bbrave shift/i, /brave shift/i], [/\blapis\b/i, /lapis/i], [/\bmateria\b/i, /materia/i], [/\bteam builder\b/i, /creador de grupos|team builder/i], [/\bmy box\b/i, /mi caja/i], [/\bvortex\b/i, /grieta|v[oó]rtice|vortex/i], [/\btrust\b/i, /fidelidad|fiel|RMF|trust/i], [/\bstep-ups?\b/i, /por pasos|pasos/i]],
}[l];
const KEEP = ['Exvius Offline', 'GitHub', 'Docker', 'FFBE', 'Android', 'Neo Vision', 'EXVIUS', 'Elvlin'], CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
const EN = /\b(the|and|with|your|you|of|for|this|that|from|are|was|not|which|when|every|each)\b/i, ID_BAD = /\b(Anda|anda|gue|elo|di(?:atas|bawah|sini|sana|mana|dalam|luar)|unit-unit)\b/;
const ES_BAD = /\b(usted|ustedes|vos|vosotros|equipo de unidades|creador de equipos)\b/i;
let hard = 0, soft = 0; const say = (h, k, v, why) => { h ? hard++ : soft++; console.log(`${h ? 'FAULT' : 'check'}\t${why}\n\t${JSON.stringify(k)}\n\t${JSON.stringify(v)}`); };
for (const [k, v] of Object.entries(T)) {
  if (v === null) continue; if (typeof v !== 'string' || !v.trim()) { say(1, k, v, 'empty'); continue; }
  if (tok(k) !== tok(v)) say(1, k, v, `placeholders differ: ${tok(k)} / ${tok(v)}`);
  if (nums(k) !== nums(v)) say(0, k, v, `numbers differ: ${nums(k)} / ${nums(v)}`);
  for (const w of KEEP) if (k.includes(w) && !v.includes(w) && !(l === 'es' && w === 'Neo Vision' && /NeoVisi[oó]n/.test(v))) say(1, k, v, `"${w}" must stay`);
  for (const [re, must] of TERMS) if (re.test(k) && !must.test(v)) say(0, k, v, `glossary: ${re.source} needs ${must.source}`);
  const bare = v.replace(/\{\d+\}|<\d+>/g, '');
  if (l === 'ja') { if (!CJK.test(bare) && /[a-z]{4}/.test(bare) && k === v) say(0, k, v, 'left in English'); if (CJK.test(bare)) { if (/あなた/.test(v)) say(0, k, v, 'あなた'); if (/[\u3040-\u9fff] ?[,;!?]|[\u3040-\u9fff]\.(?:\s|$)/.test(v)) say(0, k, v, 'half-width punctuation'); if (/[\u3040-\u30ff\u3400-\u9fff] [\u3040-\u30ff\u3400-\u9fff]/.test(v)) say(0, k, v, 'space inside Japanese'); if (EN.test(bare)) say(0, k, v, 'English words left'); } }
  else { if (l === 'es' ? ES_BAD.test(v) : ID_BAD.test(v)) say(0, k, v, 'form not in the style guide'); if (EN.test(bare) && !/Limited|of the/.test(bare)) say(0, k, v, 'English words left'); if (k === v && /[a-z]{4}.* [a-z]{4}/.test(bare)) say(0, k, v, 'left in English'); if (k.length < 32 && v.length > Math.max(18, k.length * 1.9)) say(0, k, v, 'long for a label'); }
}
if (!file) { const miss = Object.keys(en).filter(k => !(k in T)); if (miss.length) { console.log(`missing ${miss.length}: ${miss.slice(0, 8).map(x => JSON.stringify(x)).join(', ')}`); } const old = Object.keys(T).filter(k => !(k in en)).length; if (old) console.log(`${old} texts come from the data or are no longer used`); }
console.log(`${l}: ${Object.keys(T).length} texts, ${hard} faults, ${soft} to look at`); process.exit(hard ? 1 : 0);
