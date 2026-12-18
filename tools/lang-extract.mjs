// lang-extract.mjs: every piece of the app's own text, for translation (data in site/lang/). Reads the code as a program
// (acorn) rather than as text: string and template literals that are shown, with {0} {1} where a value goes in.
// h('p', 'On ', h('b', n), '.') is one sentence, "On <0>."; `${n} unit${n === 1 ? '' : 's'}` is two, "{0} unit" and "{0} units".
//   node tools/lang-extract.mjs            writes tools/cache/lang-en.json: { key: where it is used }
// Needs acorn and acorn-walk in tools/cache/node (npm i acorn acorn-walk there); only for making the list, never at run time.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..'), APP = path.join(ROOT, 'site', 'app'), req = createRequire(path.join(ROOT, 'tools', 'cache', 'node', 'x.js'));
const { parse } = req('acorn'), walk = req('acorn-walk');
const out = new Map(); // key -> Set of file:line
// not text: paths, class names, selectors, keys, formats
const WORDY = /\p{L}{2}/u, CODE = /^(?:[.#][\w-]|https?:|assets\/|data\/|app\/|#\/|[a-z0-9_-]+(?:[./:_-][a-z0-9_-]+)+$|[a-z][a-zA-Z0-9]*$|--|\[|M\d|\d+px|[\w-]+=)|[{};]|^\s*(?:and|or)\s*$^/;
const shown = s => WORDY.test(s) && !CODE.test(s.trim()) && !/^[A-Z][A-Z0-9_]+$/.test(s.trim().replace(/^(HP|MP|ATK|DEF|MAG|SPR)$/, '_x'));
const ATTR = new Set(['title', 'placeholder', 'aria-label', 'alt', 'label', 'text', 'yes', 'no', 'say', 'hint', 'noun', 'name', 't', 'd', 'why', 'tag', 'meta', 'note']);
// what an expression can be as text: a list of ways, each [pieces]: a string, {v: 1} a value, {n: 1} an element, or nothing
const NODEY = /^(h|img|pill|quick|typePill|mtag|rich|itemIcon|resChip|famIcon|pips|bannerImg|serverPill|srvPill|button|btn|b|icon|glyph|stamp|favButton|itemLink|uIcon|rarityChip|tile|section|sourcesBlock)$/;
function ways(n, deep = 0) {
  if (!n) return [[]];
  if (n.type === 'Literal') return typeof n.value === 'string' ? [[n.value]] : n.value === null || typeof n.value === 'boolean' ? [[]] : [[String(n.value)]];
  if (n.type === 'TemplateLiteral') { let out = [[]]; n.quasis.forEach((q, i) => { out = out.map(w => [...w, q.value.cooked]); if (i < n.expressions.length) { const e = n.expressions[i], x = deep < 3 && /Conditional|Logical|Literal/.test(e.type) ? ways(e, deep + 1) : [[{ v: 1 }]]; out = out.flatMap(w => x.map(y => [...w, ...(y.length ? y : [''])])).slice(0, 12); } }); return out; }
  if (n.type === 'ConditionalExpression') return [...ways(n.consequent, deep + 1), ...ways(n.alternate, deep + 1)].slice(0, 8);
  if (n.type === 'LogicalExpression') return n.operator === '&&' ? [...ways(n.right, deep + 1), [[]].flat()] : [[{ v: 1 }], ...ways(n.right, deep + 1)];
  if (n.type === 'BinaryExpression' && n.operator === '+') return ways(n.left, deep + 1).flatMap(x => ways(n.right, deep + 1).map(y => [...x, ...y])).slice(0, 8);
  if (n.type === 'CallExpression') { const c = n.callee, name = c.type === 'Identifier' ? c.name : c.property?.name; return [[NODEY.test(name) ? { n: 1 } : { v: 1 }]]; }
  if (n.type === 'ArrayExpression') return ways2(n.elements, deep + 1);
  return [[{ v: 1 }]];
}
const ways2 = (l, deep) => l.reduce((out, e) => out.flatMap(w => ways(e, deep).map(y => [...w, ...y])).slice(0, 12), [[]]);
const keyOf = w => { let v = 0, n = 0; return w.map(p => (typeof p === 'string' ? p : p.n ? `<${n++}>` : `{${v++}}`)).join(''); };
const inSentence = new Set(); // literals that are part of a whole sentence: not listed on their own
function note(key, file, line) {
  const bare = key.replace(/\{\d+\}|<\d+>/g, '').trim(); key = key.trim();
  if (!WORDY.test(bare) || /^[·›,.:;()\s\d%+×x-]*$/.test(bare)) return;
  const plain = key === bare; if (plain && !shown(bare)) return;
  if (!plain && (/[/#=]|--|\bpx\b|assets|^[a-z]+-\{|^\{\d+\}[-.][a-z]/.test(bare) && !/ /.test(bare) || /^[a-z]+[-_.]?$/.test(bare) && !/^\{\d+\} /.test(key))) return;
  (out.get(key) || out.set(key, new Set()).get(key)).add(`${file}:${line}`);
}
function add(node, file, line) { if (inSentence.has(node)) return; for (const w of ways(node)) note(keyOf(w), file, line); }
function sentence(n, f) { // h(...) and put(...) with text beside elements or values
  const name = n.callee.type === 'Identifier' ? n.callee.name : ''; if (!/^(h|put|why)$/.test(name)) return;
  let kids = n.arguments.slice(1); if (name === 'h' && kids[0] && (kids[0].type === 'ObjectExpression' || (kids[0].type === 'Literal' && kids[0].value === null))) kids = kids.slice(1); if (name === 'why') kids = n.arguments;
  const flat = kids.flatMap(k => (k.type === 'ArrayExpression' ? k.elements : [k])).filter(Boolean), texty = k => /^(Literal|TemplateLiteral|BinaryExpression)$/.test(k.type) ? (k.type !== 'Literal' || typeof k.value === 'string') : k.type === 'ConditionalExpression' ? texty(k.consequent) || texty(k.alternate) : k.type === 'LogicalExpression' ? texty(k.right) : false;
  if (flat.length < 2 || !flat.some(texty)) return;
  const all = ways2(flat, 0); if (all.length > 11) return; // too many shapes: its parts are listed instead
  for (const w of all) if (w.length) note(keyOf(w), f, n.loc.start.line);
  const mark = k => { if (!k) return; if (k.type === 'Literal' || k.type === 'TemplateLiteral') inSentence.add(k); for (const x of [k.consequent, k.alternate, k.left, k.right]) if (x) mark(x); }; flat.forEach(mark);
}
for (const f of fs.readdirSync(APP).filter(f => f.endsWith('.js')).sort()) {
  const src = fs.readFileSync(path.join(APP, f), 'utf8'), ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  walk.simple(ast, { CallExpression: n => sentence(n, f) });
  walk.ancestor(ast, {
    Literal: (n, _, anc) => look(n, anc, f), TemplateLiteral: (n, _, anc) => look(n, anc, f),
  });
}
function look(n, anc, f) {
  const p = anc[anc.length - 2]; if (!p) return;
  if (anc.slice(0, -1).some(x => x.type === 'TemplateLiteral' && x !== n) && !anc.some((x, i) => x.type === 'CallExpression' && anc.slice(0, i).some(y => y.type === 'TemplateLiteral'))) return;
  if (p.type === 'ImportDeclaration' || p.type === 'ImportExpression' || p.type === 'ExportNamedDeclaration') return;
  if (p.type === 'Property' && p.key === n) return;
  if (p.type === 'MemberExpression' || p.type === 'SwitchCase' || p.type === 'TaggedTemplateExpression') return;
  if (p.type === 'BinaryExpression' && /^(===?|!==?|in)$/.test(p.operator)) return;
  if (p.type === 'CallExpression') {
    const c = p.callee, name = c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' ? c.property.name : '';
    if (/^(load|fetch|querySelector|querySelectorAll|closest|matches|getElementById|createElement|createElementNS|setAttribute|getAttribute|removeAttribute|toggleAttribute|addEventListener|removeEventListener|includes|startsWith|endsWith|indexOf|split|replace|replaceAll|test|match|get|set|has|getItem|setItem|removeItem|scoped|Error|log|error|warn|matchMedia|getPropertyValue|setProperty|toggle|add|remove|contains|padStart|URL|RegExp|localeCompare|execCommand|img|dispatchEvent|CustomEvent|localeCompare|join)$/.test(name) && !(name === 'img' && p.arguments.indexOf(n) === 1)) return;
    if (name === 'h' && p.arguments[0] === n) return;
    if (name === 'section' && p.arguments.indexOf(n) === 0 || name === 'section' && p.arguments.indexOf(n) === 2) return;
    if (name === 'pill' && p.arguments.indexOf(n) > 0) return;
  }
  if (p.type === 'NewExpression') return;
  if (p.type === 'Property') { const k = p.key.name ?? p.key.value; if (/^(class|id|type|role|href|src|for|tone|style|rel|target|autocomplete|enterkeyhint|inputmode|loading|decoding|cls|key|kind|route|data-.*|file|path|icon|art|method|name_|field|fields|value|scope|aria-live|aria-controls|aria-haspopup|aria-labelledby|aria-hidden|k|w)$/.test(String(k))) return; }
  add(n, f, n.loc.start.line);
}
const G = JSON.parse(fs.readFileSync(path.join(ROOT, 'site', 'games', 'ffbe', 'game.json'), 'utf8'));
const words = (o, k, at) => { if (typeof o === 'string') { if ((ATTR.has(k) || k === 'gap' || k === 'headline' || k === 'short' || k === 'notice' || /^\d+$/.test(k)) && shown(o)) (out.get(o.trim()) || out.set(o.trim(), new Set()).get(o.trim())).add(`game.json:${at}`); } else if (o && typeof o === 'object') for (const [x, v] of Object.entries(o)) if (!String(x).startsWith('_')) words(v, x, at ? `${at}.${x}` : x); };
words(G, '', '');
const dir = path.join(ROOT, 'site', 'lang'); fs.mkdirSync(dir, { recursive: true });
const list = Object.fromEntries([...out].sort((a, b) => [...a[1]][0].localeCompare([...b[1]][0], 'en', { numeric: true })).map(([k, v]) => [k, [...v].slice(0, 3).join(' ')]));
fs.writeFileSync(path.join(ROOT, 'tools', 'cache', 'lang-en.json'), JSON.stringify(list, null, 1));
const chars = Object.keys(list).reduce((n, k) => n + k.length, 0);
console.log(`app text: ${Object.keys(list).length} strings, ${chars} characters (about ${Math.round(chars / 5.2)} words)`);
