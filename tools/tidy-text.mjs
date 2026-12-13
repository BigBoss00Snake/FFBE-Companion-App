// tidy-text.mjs: takes wiki and game markup out of the texts readers see, in every data file (owner, 2026-12-12: "check ... other
// pages that may have the same issue"). Runs after the builds, before release-dates and search; a second run changes nothing.
//   node tools/tidy-text.mjs [dry]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), DATA = path.join(ROOT, 'site', 'games', 'ffbe', 'data');
const dry = process.argv[2] === 'dry', SKIP = /^(url|wiki|key|id|img|icon|banner|art|src|_about|about|sprite|page)$/;
const num = n => (/^\d{4,}$/.test(n) ? (+n).toLocaleString('en-US') : n);
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', apos: "'" };
export function tidy(s) {
  let t = s;
  if (/&(?:\w+|#\w+);/.test(t)) t = t.replace(/&#x([0-9a-f]+);/gi, (m, x) => String.fromCodePoint(parseInt(x, 16))).replace(/&#(\d+);/g, (m, x) => String.fromCodePoint(+x)).replace(/&(amp|lt|gt|quot|nbsp|apos);/g, (m, x) => ENT[x]);
  if (/<\/?[a-z][^>]*>/i.test(t)) t = t.replace(/<br\s*\/?>\s*(?=New missions)/gi, '. ').replace(/\s*<br\s*\/?>\s*/gi, '\n').replace(/<\/?(?:p|small|center|div|span|b|i|u|nowiki|ref)\b[^>]*>/gi, '');
  if (t.includes('{{')) t = t
    .replace(/\{\{Lapis\|([\d,]+)\}\}/gi, (m, n) => `${num(n)} Lapis`).replace(/\{\{Gil\|([\d,]+)\}\}/gi, (m, n) => `${num(n)} Gil`)
    .replace(/\{\{(?:Currency|Item|Ability)\|([^|}]+)\|([\d,]+)[^}]*\}\}/gi, (m, a, n) => `${a} ×${num(n)}`).replace(/\{\{(?:Currency|Item|Ability)\|([^|}]+)\}\}/gi, '$1')
    .replace(/\{\{Rarity\|([^|}]+)(?:\}\}|$)/gi, (m, r) => (/\d$/.test(r) ? `${r}★` : r))
    .replace(/\s*·?\s*\{\{(?:#invoke|Battle Infobox|#)[\s\S]*$/i, ''); // a template's inside, cut off by the table it stood in: nothing to read
  if (/\[\[/.test(t)) t = t.replace(/\[+:?(?:Category:)?[^\]|[]*\|([^\]]*)\]+/g, '[$1]').replace(/\[\[([^\][|]+)\]\]/g, '$1');
  if (t.includes('[ skills [')) t = t.replace(/ \[ skills \[([^\]]+)\]((?: \/ [^\]/]+\])+)\]?/g, (m, a, b) => ` [${a}${b.replace(/\]/g, '')}]`); // "Infinity Nova [ skills [Light] / Earth] / Water]]"
  if (/^# of /.test(t)) t = t.replace(/^# of /, 'Number of '); else if (/^#\s+/.test(t)) t = t.replace(/^#\s+/, '');
  return t === s ? s : t.replace(/[ \t]{2,}/g, ' ').trim();
}
let files = 0, texts = 0;
const kinds = {};
function walk(v, k) {
  if (typeof v === 'string') { if (SKIP.test(k) || v.length < 3) return v; const t = tidy(v); if (t !== v) texts++; return t; }
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = walk(v[i], k); return v; }
  if (v && typeof v === 'object') for (const q in v) v[q] = walk(v[q], q);
  return v;
}
(function dir(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'release') dir(p); continue; }
    if (!p.endsWith('.json') || e.name === 'search.json') continue;
    const raw = fs.readFileSync(p, 'utf8');
    if (!/\{\{|\[\[|&(?:\w+|#\w+);|<\/?[a-z]|"# |\[ skills \[/i.test(raw)) continue;
    const before = texts, j = walk(JSON.parse(raw), '');
    if (texts === before) continue;
    files++; const top = path.relative(DATA, p).split(path.sep).slice(0, -1).join('/') || e.name; kinds[top] = (kinds[top] || 0) + texts - before;
    // written as it was: indented files stay indented
    if (!dry) fs.writeFileSync(p, JSON.stringify(j, null, /^[[{]\r?\n( +)/.test(raw) ? raw.match(/^[[{]\r?\n( +)/)[1].length : 0) + (raw.endsWith('\n') ? '\n' : ''));
  }
})(DATA);
console.log(`${dry ? 'would tidy' : 'tidied'} ${texts} texts in ${files} files`, kinds);
