// i18n.js: the site in other languages (owner, 2026-12-18): English (the source), Japanese, Bahasa Indonesia, Spanish.
// The code keeps its English; text is translated where it goes onto the page (core.js h() and put()), so a sentence is
// translated whole, with its numbers, names and inner elements in place:
//   site/lang/<l>.json                  the app's own words: { "Show all {0} units": "…{0}…", "On <0>." : "…<0>…" }
//                                       {0} a value, <0> an element inside the sentence; both may move in the translation
//   data/lang/<l>/names.json            names from the game itself, official (tools/ffbe-lang.mjs)
//   site/app/fx-lang.js, fx-lines.js     effect lines ("Increase ATK by 20%"), by rule
// What has no translation stays in English. trMisses() lists those seen, for tools/lang-crawl.py.
export const LANGS = [['en', 'English', 'EN'], ['ja', '日本語', 'JA'], ['id', 'Bahasa Indonesia', 'ID'], ['es', 'Español', 'ES']];
export let LANG = 'en';
const KEY = 'lang';
try { const q = new URLSearchParams(location.search).get('lang'), v = q || localStorage.getItem(KEY); if (LANGS.some(l => l[0] === v)) LANG = v; } catch { /* private mode */ }
export const setLang = l => { try { localStorage.setItem(KEY, l); } catch { /* private mode */ } const u = new URL(location.href); u.searchParams.delete('lang'); history.replaceState(history.state, '', u); location.reload(); };

let ui = new Map(), names = {}, fx = null;
const heads = new Map(), tails = new Map(), loose = []; // sentences with values in them, found by how they start or end
const memo = new Map(), missed = new Map();
export const trMisses = () => [...missed].sort((a, b) => b[1] - a[1]);

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function pattern(key, to) {
  const parts = key.split(/(\{\d+\}|<\d+>)/), order = []; let src = '^', solid = 0;
  for (const p of parts) { const v = /^\{(\d+)\}$/.exec(p); if (v) { order.push(v[1]); src += '([\\s\\S]+?)'; } else { src += esc(p); solid += p.replace(/<\d+>/g, '').length; } }
  const P = { re: new RegExp(`${src}$`), order, to, solid, n: order.length, quoted: new Set([...key.matchAll(/"\{(\d+)\}"/g)].map(m => m[1])), weak: (key.replace(/\{\d+\}|<\d+>/g, '').match(/\p{L}/gu) || []).length < 9 }, head = parts[0], tail = parts.at(-1);
  if (head.length >= 3) (heads.get(head.slice(0, 3)) || heads.set(head.slice(0, 3), []).get(head.slice(0, 3))).push(P);
  else if (tail.length >= 3) (tails.get(tail.slice(-3)) || tails.set(tail.slice(-3), []).get(tail.slice(-3))).push(P);
  else loose.push(P);
}
export async function initLang(base) {
  if (LANG === 'en') return;
  document.documentElement.lang = LANG;
  const get = p => fetch(p, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  const [u, n, f] = await Promise.all([get(`lang/${LANG}.json`), get(`${base}data/lang/${LANG}/names.json`), import('./fx-lang.js').catch(() => null)]);
  useWords(u, n, f?.default);
  watch();
  if (new URLSearchParams(location.search).has('trlog')) window.trMisses = trMisses; // tools/lang-crawl.py
}
// (apart, so tools can load the words without a page)
export function useWords(u, n, f, l) {
  if (l) LANG = l;
  ui = new Map(); names = n || {}; fx = f ? f(LANG, x => (Object.hasOwn(names, x) ? names[x] : x)) : null; memo.clear(); heads.clear(); tails.clear(); loose.length = 0;
  for (const [k, v] of Object.entries(u || {})) { if (!v) continue; if (/\{\d+\}/.test(k)) pattern(k, v); else ui.set(k, v); }
  const by = (a, b) => b.solid - a.solid || a.n - b.n; // the sentence that says most itself wins
  for (const l of [...heads.values(), ...tails.values(), loose]) l.sort(by);
}

const LETTERS = /\p{L}/u, LATIN = /[A-Za-z]{2}/;
// a name as the game has it, before any word of the app's that happens to be the same ("Fire" the spell, not the element)
export function nm(s) {
  if (LANG === 'en' || typeof s !== 'string') return s;
  const x = Object.hasOwn(names, s) ? names[s] : ui.has(s) ? `${s}\u2060` : tr(s); // a name without an official form that is also a word of the app's ("Attack")
  if (x !== s) said.add(x); return x; // stays as it is: an invisible mark keeps it apart from the word, which is translated
}
// a text shown as it is, in any language (the English name under the Japanese one)
export const asIs = s => { const n = document.createTextNode(s); done.add(n); return n; };
// what a search looks through: the names as the data has them and as they are shown
export const both = (...l) => l.map(s => (LANG === 'en' || !s ? s || '' : `${s} ${nm(s)}`)).join(' ').toLowerCase();
const said = new Set(); // texts already in the reader's language: not looked up again when they are put on the page
export function tr(s) {
  if (LANG === 'en' || typeof s !== 'string' || !LATIN.test(s) || said.has(s)) return s;
  let out = memo.get(s); if (out !== undefined) return out;
  const t = s.trim(), got = find(t, 0);
  if (got == null && t.length < 400) missed.set(t, (missed.get(t) || 0) + 1);
  out = got == null ? s : (LANG === 'ja' && got[0] === '・' ? '' : s.slice(0, s.indexOf(t))) + got + s.slice(s.indexOf(t) + t.length);
  if (memo.size > 20000) { memo.clear(); said.clear(); }
  if (out !== s) { said.add(out); said.add(out.trim()); }
  memo.set(s, out); return out;
}
// what a short pattern ("{0} of {1}", "for {0}") may take as its value: a number, a tag, or a text with a translation, so that it
// never cuts a name in two ("Tower of Flames")
const value = v => !LATIN.test(v) || /^\d{1,2} (?:de )?\p{L}+ (?:de )?\d{4}$/u.test(v) || /^[+\-×]?\d[\d.,/–-]*[%x★]?$/.test(v) || /^(?:<\d+>\s*)+$/.test(v) || find(v.trim(), 4) != null;
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const STAT = { ja: { ATK: '攻撃', DEF: '防御', MAG: '魔力', SPR: '精神' }, id: {}, es: { HP: 'VIT', MP: 'PM', ATK: 'ATQ', SPR: 'ESP' } };
const KIND = { ja: { Event: 'イベント', Quest: 'クエスト', Challenge: 'チャレンジ', Trial: '試練', Colosseum: 'コロシアム', Expedition: '遠征', 'Silver Chest': '銀の宝箱', Item: 'アイテム' }, id: { Event: 'Event', Quest: 'Quest', Challenge: 'Tantangan', Trial: 'Trial', Colosseum: 'Colosseum', Expedition: 'Ekspedisi', 'Silver Chest': 'Peti perak', Item: 'Item' }, es: { Event: 'Evento', Quest: 'Misión', Challenge: 'Desafío', Trial: 'Prueba', Colosseum: 'Coliseo', Expedition: 'Expedición', 'Silver Chest': 'Cofre de plata', Item: 'Objeto' } };
// texts put together by a rule: dates, stat lists, amounts, a name with a number or a date behind it
function made(t, deep) {
  let m, x;
  if ((m = /^([A-Z][a-z]+) (\d{1,2}), (\d{4})$/.exec(t)) && MON.includes(m[1])) return LANG === 'ja' ? `${m[3]}年${MON.indexOf(m[1]) + 1}月${m[2]}日` : LANG === 'es' ? `${m[2]} de ${MESES[MON.indexOf(m[1])]} de ${m[3]}` : `${m[2]} ${BULAN[MON.indexOf(m[1])]} ${m[3]}`;
  if ((m = /^(\d{4}) ([A-Z][a-z]{2})$/.exec(t)) && (x = MON.findIndex(n => n.startsWith(m[2]))) >= 0) return LANG === 'ja' ? `${m[1]}年${x + 1}月` : LANG === 'es' ? `${MESES[x].slice(0, 3)} ${m[1]}` : `${BULAN[x].slice(0, 3)} ${m[1]}`;
  if (/^(?:[A-Z][A-Za-z ]*? ?[+-]\d[\d,.]*%?(?:, | |$))+$/.test(t)) { // "ATK+130 MAG+130", "Fire +20%"
    let bad = false; const y = t.replace(/([A-Z][A-Za-z ]*?)( ?[+-]\d[\d,.]*%?)/g, (_, n, v) => { const w = STAT[LANG]?.[n] ?? (/^[A-Z]{2,3}$/.test(n) ? n : find(n, 4)); if (w == null) bad = true; return w + (LANG === 'ja' ? v.trim() : v); }); if (!bad) return y;
  }
  if ((m = /^([\p{Lu}\d].*) (shop|sprite|per pull)$/u.exec(t))) { const n = find(m[1], 4) ?? m[1]; return LANG === 'ja' ? n + { shop: 'のショップ', sprite: 'のスプライト', 'per pull': '（1回あたり）' }[m[2]] : LANG === 'es' ? { shop: `Tienda de ${n}`, sprite: `Sprite de ${n}`, 'per pull': `${n} por tirada` }[m[2]] : { shop: `Toko ${n}`, sprite: `Sprite ${n}`, 'per pull': `${n} per pull` }[m[2]]; }
  if (deep > 3) return null;
  if ((m = /^\((Event|Quest|Challenge|Trial|Colosseum|Expedition|Silver Chest|Item)\) (.+)$/.exec(t))) return `${LANG === 'ja' ? `（${KIND.ja[m[1]]}）` : `(${KIND[LANG][m[1]]}) `}${find(m[2], deep + 1) ?? m[2]}`; // where a thing comes from; the name stays when it has no official form
  if ((m = /^(.+) \(([^()]+)\)$/.exec(t))) { const a = find(m[1], deep + 1), b = find(m[2], deep + 1); if (a != null && b != null) return LANG === 'ja' ? `${a}（${b}）` : `${a} (${b})`; } // "Metal Pipe (ATK +60%)": a source and its skill
  if ((m = /^(.+) \((\d+) total\)$/.exec(t))) return `${find(m[1], deep + 1) ?? m[1]}${LANG === 'ja' ? `（全${m[2]}）` : LANG === 'es' ? ` (${m[2]} en total)` : ` (total ${m[2]})`}`;
  if ((m = /^([+×]?\d[\d,.]*(?: [×x])?) (.+)$/.exec(t)) && !/, | and | [·›] /.test(m[2]) && (x = find(m[2], deep + 1)) != null) return `${m[1]} ${x}`;
  if ((m = /^(.+?)((?: \(\d[\d,]*\)| \[[\d/]+\]| \(\d+\/\d+(?:\/\d+)?\)| \d+\/\d+(?:\/\d+)?| Lv\. ?\d+| - \d+F| ×?\d+)+)$/.exec(t)) && !/ [·›] /.test(m[1]) && (x = find(m[1], deep + 1)) != null) return x + m[2].replace('Lv. ', 'Lv');
  return null;
}
const andList = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${/^h?[ií](?!e)/i.test(l.at(-1)) ? 'e' : 'y'} ${l.at(-1)}`);
// (a value in quotes is what the reader typed: it stays as typed)
function find(t, deep) {
  const u = ui.get(t); if (u !== undefined) return u;
  if (Object.hasOwn(names, t)) return names[t];
  const f = fx?.(t, part); if (f != null) return f;
  for (const l of [heads.get(t.slice(0, 3)), tails.get(t.slice(-3)), loose]) if (l) for (const p of l) { const m = p.re.exec(t); if (m && !(p.weak && !m.slice(1).every((v, i) => p.quoted.has(p.order[i]) || value(v))) && !m.slice(1).some(v => / [·›] /.test(v))) { const v = {}; p.order.forEach((k, i) => { v[k] = p.quoted.has(k) ? m[i + 1] : part(m[i + 1]); }); return p.to.replace(/\{(\d+)\}/g, (_, k) => v[k] ?? ''); } }
  const y = made(t, deep); if (y != null) return y;
  if (deep > 3) return null;
  // a row of facts: "7★ · Lv 30 · Brave Shift", "Vortex › Season 5"
  for (const sep of [' · ', ' › ', '\n']) if (t.includes(sep)) { const l = t.split(sep), x = l.map((p, i) => (LATIN.test(p) ? find(p.trim(), deep + 1) ?? (i && sep === ' · ' ? find(`· ${p.trim()}`, 4)?.replace(/^[·・] ?/, '') : null) ?? null : p)); if (x.some(v => v != null)) return x.map((v, i) => v ?? l[i]).join(LANG === 'ja' && sep === ' · ' ? '・' : sep); }
  if (/^– /.test(t)) { const x = find(t.slice(2), deep + 1); if (x != null) return `– ${x}`; }
  if (/^[·›] /.test(t)) { const x = find(t.slice(2), deep + 1); if (x != null) return (LANG === 'ja' && t[0] === '·' ? '・' : t.slice(0, 2)) + x; }
  if (/^[:.] /.test(t)) { const x = find(t.slice(2), deep + 1); if (x != null) return (LANG === 'ja' ? { ':': '：', '.': '。' }[t[0]] : t.slice(0, 2)) + x; }
  if (t.includes(' and ') && t.length < 160) { const l = t.split(/, | and /), x = l.map(p => (LATIN.test(p) ? find(p, 4) : p)); if (x.every(v => v != null)) return LANG === 'ja' ? x.join('、') : LANG === 'es' ? andList(x) : x.length > 2 ? `${x.slice(0, -1).join(', ')}, dan ${x.at(-1)}` : x.join(' dan '); }
  if (t.includes(' & ')) { const l = t.split(' & '), x = l.map(p => (LATIN.test(p) ? find(p, deep + 1) : p)); if (x.some(v => v != null)) return x.map((v, i) => v ?? l[i]).join(LANG === 'ja' ? '＆' : ' & '); } // a banner's units
  if (t.includes(', ')) { const l = t.split(', '), x = l.map(p => (LATIN.test(p) ? find(p, deep + 1) : p)); if (x.every(v => v != null)) return x.join(LANG === 'ja' ? '、' : ', '); }
  return null;
}
// a value inside a sentence: what the reader typed stays as typed (it stands in quotes)
const part = v => (LATIN.test(v) ? tr(v) : (LANG === 'id' || LANG === 'es') && /^[+-]?\d{1,3}(?:,\d{3})+$/.test(v) ? v.replace(/,/g, '.') : v); // 2,000 is 2.000 in Indonesian and Spanish

/* ---------- a sentence with elements in it ---------- */
// kids: strings and nodes, in order -> the same, translated as one sentence and in the language's order
export function trKids(kids) {
  if (LANG === 'en') return kids;
  const flat = []; for (const k of kids) { if (typeof k === 'string' || typeof k === 'number') { if (typeof flat.at(-1) === 'string') flat[flat.length - 1] += k; else flat.push(String(k)); } else flat.push(k); }
  if (!flat.some(k => typeof k === 'string' && LATIN.test(k))) return flat;
  if (flat.length === 1) return [tr(flat[0])];
  const nodes = [], key = flat.map(k => (typeof k === 'string' ? k : `<${nodes.push(k) - 1}>`)).join(''), t = key.trim();
  const got = mixMemo.has(t) ? mixMemo.get(t) : find(t, 4); mixMemo.set(t, got);
  if (got == null) { // piece by piece; one text between elements is no sentence of its own
    if (flat.filter(k => typeof k === 'string' && LATIN.test(k) && find(k.trim(), 0) == null).length > 1) missed.set(t, (missed.get(t) || 0) + 1);
    return flat.map(k => (typeof k === 'string' ? tr(k) : k)); }
  const used = new Set(), out = [];
  for (const p of got.split(/(<\d+>)/)) { const m = /^<(\d+)>$/.exec(p); if (m) { if (nodes[m[1]] && !used.has(m[1])) { used.add(m[1]); out.push(nodes[m[1]]); } } else if (p) out.push(p); }
  nodes.forEach((n, i) => { if (!used.has(String(i))) out.push(n); }); // never lose an element
  return out;
}
const mixMemo = new Map();
export const ATTRS = new Set(['title', 'placeholder', 'aria-label', 'alt']);

/* ---------- text set another way (textContent, append): caught before it is painted ---------- */
export const done = new WeakSet(); // text nodes core.js made: already translated
function watch() {
  const text = n => { if (done.has(n) || !LATIN.test(n.data)) return; const p = n.parentElement; if (!p || p.closest('script, style, textarea, [data-notr]')) return; done.add(n); const x = tr(n.data); if (x !== n.data) n.data = x; };
  const walk = n => { if (n.nodeType === 3) text(n); else if (n.nodeType === 1) { const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); while (w.nextNode()) text(w.currentNode); } };
  new MutationObserver(l => { for (const m of l) { if (m.type === 'characterData') { const x = tr(m.target.data); if (x !== m.target.data) m.target.data = x; } else m.addedNodes.forEach(walk); } }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
}
