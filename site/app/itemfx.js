// itemfx.js: searching and filtering items by what they do (owner, 2026-12-18). Plain functions over data/item-tags.json
// (tools/ffbe-itemtags.mjs): no page, so tools/check-search.mjs can test them.
import { KNOWN_TYPES } from './fx.js';
import { tr, LANG } from './i18n.js';

export const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}%+]+/gu, ' ').trim();

export function readTags(T) {
  const tags = T.tags.map(([g, label, unit, also], id) => ({ id, g, label, unit, words: norm(`${label} ${tr(label)}`).split(' '), count: 0 }));
  const by = new Map(), phrases = new Map();
  for (const [key, r] of Object.entries(T.rows)) {
    const m = new Map();
    for (const x of r.split(' ')) { const [id, v] = x.split(':'); const c = x.endsWith('*') ? '*' : x.endsWith('!') ? '!' : ''; m.set(parseInt(id, 10), [parseFloat(v) || 0, c]); tags[parseInt(id, 10)].count++; }
    by.set(key, m);
  }
  // every name a tag answers to -> the tags ("evade" is both physical and magic evasion: any of them)
  T.tags.forEach(([, label, , also], id) => { if (!tags[id].count) return; for (const p of [label, tr(label), ...(also ? also.split('|') : [])]) { const k = norm(p); if (k) (phrases.get(k) || phrases.set(k, new Set()).get(k)).add(id); } });
  // an equipment type is one phrase too, found in the item's own type: "light shield" isn't a shield with Light resistance
  for (const t of KNOWN_TYPES) if (!phrases.has(t)) phrases.set(t, new Set());
  const list = [...phrases].sort((a, b) => b[0].length - a[0].length), label = new Map(tags.map(t => [`${t.g}|${t.label}`, t]));
  return { tags, by, list, groups: T.groups, names: new Map(Object.entries(T.names).map(([k, n]) => [k, norm(n)])), find: (g, l) => label.get(`${g}|${l}`) };
}

// "light shield fire resistance water res" -> { terms: [{ text, ids }], words: [the rest] }
export function parse(X, q) {
  let s = ` ${norm(q)} `; const terms = [];
  for (const [p, ids] of X.list) { const i = s.indexOf(` ${p} `); if (i < 0) continue; terms.push({ text: p, ids: [...ids] }); s = `${s.slice(0, i)} ${s.slice(i + p.length + 1)}`; }
  return { all: norm(q), terms, words: s.split(' ').filter(Boolean) };
}
// for the words left over: which tags each one could be the start of ("res" -> every resistance)
const cover = (X, words) => X.tags.map(t => words.reduce((b, w, i) => (t.words.some(x => x.startsWith(w)) ? b | (1 << i) : b), 0));

// a test for one search: (key, text: the item's name and type) -> null, or { name: true when its name has the words, ids: tags it was found by }
export function matcher(X, q) {
  const P = parse(X, q), cov = P.words.length ? cover(X, P.words) : null;
  return (key, text) => {
    const own = X.by.get(key), full = `${text} ${X.names.get(key) || ''}`, hit = [];
    for (const t of P.terms) { const id = own ? t.ids.filter(i => own.has(i)) : []; if (id.length) hit.push(...id); else if (!full.includes(t.text)) return null; }
    let rest = 0; P.words.forEach((w, i) => { if (!full.includes(w)) rest |= 1 << i; });
    if (rest) { if (!own) return null; let ok = false; for (const id of own.keys()) if ((cov[id] & rest) === rest) { ok = true; hit.push(id); } if (!ok) return null; }
    return { name: !!P.all && text.includes(P.all), ids: hit };
  };
}
// tags to offer while typing: those the whole search could be the start of, the most common first
export function suggest(X, q, n = 6) {
  const words = norm(q).split(' ').filter(Boolean); if (!words.length || words[0].length < 2) return [];
  return X.tags.filter(t => t.count && words.every(w => t.words.some(x => x.startsWith(w)))).sort((a, b) => b.count - a.count).slice(0, n);
}
// "+50%" beside a tag's name, and when it only counts under a condition or for some units
export const amount = (t, [v, c]) => [v ? `${v > 0 && t.unit !== 'x' ? '+' : ''}${v.toLocaleString(LANG === 'id' ? 'id-ID' : 'en-US')}${t.unit === 'x' && LANG === 'ja' ? '倍' : t.unit}` : '', c === '*' ? '(with a condition)' : c === '!' ? '(some units only)' : ''].filter(Boolean).join(' ');
// the strongest first: what always counts before what needs a condition
export const strength = (X, key, ids) => { const own = X.by.get(key); return own ? ids.reduce((n, id) => { const x = own.get(id); return n + (x ? (x[1] ? x[0] * 0.5 : x[0]) + 0.01 : 0); }, 0) : 0; };
