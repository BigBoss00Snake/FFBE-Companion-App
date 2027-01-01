// handbook.js: the Handbook (#/handbook, #/handbook/<id>; owner, 2026-12-17): guides to the game's systems, with a search,
// what you read last, recommended guides and category tabs. Data: data/handbook.json (index) and data/handbook/<id>.json,
// written by tools/ffbe-handbook.mjs from the reviewed guides in tools/handbook/.
import { load, h, fmt, store, onInput } from './core.js';
import { respell } from './search-index.js';
import { LANG } from './i18n.js';
import { why, pill, jumpBar, sourcesBlock, notFound } from './views.js';

const LEVEL_TONE = { Beginner: 'green', Intermediate: 'blue', Advanced: 'violet' };
const minutes = w => Math.max(1, Math.round(w / 200));
const RECENT = 'handbook.recent';
const recent = () => store.get(RECENT, []).filter(x => x && x.id);
const remember = id => store.set(RECENT, [{ id, t: Date.now() }, ...recent().filter(x => x.id !== id)].slice(0, 8));

// **bold** in guide text
const rich = s => String(s).split(/(\*\*[^*]+\*\*)/).map(part => (/^\*\*[^*]+\*\*$/.test(part) ? h('b', part.slice(2, -2)) : part));

const card = (g, o = {}) => h('a.hb-card', { href: `#/handbook/${g.id}` },
  h('span.hb-c-top', h('span.hb-cat', g.cat), pill(g.level, LEVEL_TONE[g.level] || 'steel'), h('span.hb-min', `${minutes(g.words)} min`)),
  h('span.hb-t', g.title), h('span.hb-s', o.snippet ? o.snippet : g.summary));

// even columns when every cell is short; a table of many columns, or of long text in four or more, scrolls on a phone
const tblKind = t => { const n = t.head.length, long = t.rows.some(r => r.some(c => String(c).length > 30)); return [long || n > 6 ? null : 'even', n > 6 ? 'many' : n > 3 && long ? 'wide' : null].filter(Boolean).join(' ') || null; };

/* search: words matched at word starts; title and tags weigh most, then headings and summary, then the text */
const words = s => String(s).toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
let vocab; // the guides' own words, to put a misspelt one right
function searchGuides(list, q0) {
  const r = findGuides(list, q0); if (r.length || !words(q0).length) return r;
  if (!vocab) { vocab = new Map(); for (const g of list) for (const w of words([g.title, g.tags.join(' '), g.heads.join(' '), g.summary, g.text].join(' '))) vocab.set(w, (vocab.get(w) || 0) + 1); }
  return findGuides(list, respell(q0, vocab));
}
function findGuides(list, q) {
  const qs = words(q);
  if (!qs.length) return [];
  const CJK = /[\u3040-\u30ff\u3400-\u9fff]/, hits = (x, w) => x.startsWith(w) || (CJK.test(w) && x.includes(w)); // Japanese has no spaces between words
  const has = (hay, w) => hay.some(x => hits(x, w));
  return list.map(g => {
    const T = words(g.title), Tg = g.tags.flatMap(words), H = g.heads.flatMap(words), S = words(g.summary), X = words(g.text);
    let score = 0;
    for (const w of qs) {
      const s = (has(T, w) ? 10 : 0) + (has(Tg, w) ? 8 : 0) + (has(H, w) ? 4 : 0) + (has(S, w) ? 3 : 0) + (has(X, w) ? 1 : 0);
      if (!s) return null; // every word must match somewhere
      score += s;
    }
    // the sentence in the text that matches best, as the snippet
    const sents = g.text.split(/(?<=[.!?])\s+|(?<=。)|\n/);
    const best = sents.map(t => [t, qs.filter(w => words(t).some(x => hits(x, w))).length]).sort((a, b) => b[1] - a[1])[0];
    return { g, score, snippet: best && best[1] ? (best[0].length > 180 ? `${best[0].slice(0, 177)}…` : best[0]) : null };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
}

export async function handbookView(id) {
  const ix = (LANG !== 'en' && await load(`data/lang/${LANG}/handbook.json`)) || await load('data/handbook.json');
  if (!ix) return h('div.page', h('div.empty', h('p', 'The Handbook is not built yet (tools/ffbe-handbook.mjs).')));
  return id ? guideView(ix, id) : homeView(ix);
}

function homeView(ix) {
  const byId = new Map(ix.guides.map(g => [g.id, g]));
  const st = Object.assign({ cat: 'all', q: '' }, store.get('handbook.view', {}));
  const save = () => store.set('handbook.view', { cat: st.cat });
  const results = h('div.hb-results', { role: 'region', 'aria-live': 'polite' });
  const browse = h('div');
  const input = h('input.search-in.hb-search', { type: 'search', placeholder: 'Search the Handbook: chaining, pots, crafting, imperil…', 'aria-label': 'Search the Handbook', value: '', enterkeyhint: 'search', autocomplete: 'off' });
  const drawResults = () => {
    const q = input.value.trim();
    if (!q) { results.replaceChildren(); browse.hidden = false; return; }
    const r = searchGuides(ix.guides, q);
    browse.hidden = true;
    results.replaceChildren(h('p.status-line', { role: 'status' }, `${fmt.num(r.length)} guide${r.length === 1 ? '' : 's'} for "${q}"`),
      r.length ? h('div.hb-grid', r.map(x => card(x.g, { snippet: x.snippet }))) : h('div.empty', h('p', 'No guide mentions that yet. Try a shorter word, or browse the categories below.'), h('button.btn.sm', { type: 'button', onclick() { input.value = ''; drawResults(); input.focus(); } }, 'Clear the search')));
  };
  onInput(input, drawResults, 120);

  const tabs = h('div.hb-tabs', { role: 'group', 'aria-label': 'Categories' });
  const list = h('div');
  const drawCat = () => {
    tabs.replaceChildren(...[['all', 'All'], ...ix.cats.map(c => [c.id, c.id])].map(([v, t]) => h('button.chip', { type: 'button', 'aria-pressed': String(st.cat === v), onclick() { st.cat = v; save(); drawCat(); } },
      t, h('span.hb-n', ` ${v === 'all' ? ix.guides.length : ix.guides.filter(g => g.cat === v).length}`))));
    const cats = st.cat === 'all' ? ix.cats : ix.cats.filter(c => c.id === st.cat);
    list.replaceChildren(...cats.map(c => {
      const gs = ix.guides.filter(g => g.cat === c.id);
      return gs.length ? h('section.hb-catsec', h('h2.hb-h2', c.id), h('p.dim.hb-blurb', c.blurb), h('div.hb-grid', gs.map(g => card(g)))) : null;
    }).filter(Boolean));
  };
  drawCat();

  const last = recent().map(x => byId.get(x.id)).filter(Boolean).slice(0, 4);
  const startHere = (ix.start || []).map(id => byId.get(id)).filter(Boolean);
  // recommended: not the ones already shown above it (Continue reading, or Start here when nothing has been read)
  const shownAbove = last.length ? last : startHere;
  const rec = ix.recommended.map(id => byId.get(id)).filter(Boolean).filter(g => !shownAbove.includes(g));
  browse.append(...[
    last.length ? h('section.hb-strip', h('h2.hb-h2', 'Continue reading'), h('div.hb-grid', last.map(g => card(g))),
      h('button.btn.sm.hb-clear', { type: 'button', onclick(e) { store.set(RECENT, []); e.target.closest('.hb-strip').remove(); } }, 'Clear this list')) : null,
    !last.length && startHere.length ? h('section.hb-strip.hb-start', h('h2.hb-h2', 'New here? Start with these'), h('div.hb-grid', startHere.map(g => card(g)))) : null,
    h('section.hb-strip', h('h2.hb-h2', 'Recommended'), h('div.hb-grid', rec.slice(0, 6).map(g => card(g)))),
    h('section.hb-browse', h('h2.hb-h2', 'Browse by category'), tabs, list),
  ].filter(Boolean));

  return h('div.page.hbpage',
    h('h1.page-title', 'Handbook'),
    why(`Guides to how FFBE works, in plain words: ${fmt.num(ix.guides.length)} guides, from the first steps to chaining and damage. Search for a word you don't understand, or browse below.`),
    h('div.hb-searchbar', input), results, browse);
}

async function guideView(ix, id) {
  const g = (LANG !== 'en' && await load(`data/lang/${LANG}/handbook/${id}.json`)) || await load(`data/handbook/${id}.json`);
  if (!g) return notFound('guide');
  remember(id);
  // the body: one section per heading, so the menu can jump to it
  const secs = [];
  let cur = null;
  for (const b of g.body) {
    if (b.h) { cur = { id: `hb-${secs.length + 1}`, title: b.h, blocks: [] }; secs.push(cur); continue; }
    if (!cur) { cur = { id: 'hb-0', title: null, blocks: [] }; secs.push(cur); }
    cur.blocks.push(b);
  }
  const block = b => (b.p ? h('p', rich(b.p)) : b.ul ? h('ul.hb-ul', b.ul.map(x => h('li', rich(x)))) : b.ol ? h('ol.hb-ol', b.ol.map(x => h('li', rich(x))))
    : b.tip ? h('aside.hb-tip', h('b', 'Tip'), ' ', rich(b.tip))
      : b.table ? h('div.tbl-wrap', h('table.tbl.hb-tbl', { class: tblKind(b.table) }, h('thead', h('tr', b.table.head.map(c => h('th', { scope: 'col' }, rich(c))))), h('tbody', b.table.rows.map(r => h('tr', r.map(c => h('td', rich(c)))))))) : null);
  const related = ix.guides.filter(x => x.id !== g.id && (x.cat === g.cat || x.tags.some(t => (g.tags || []).includes(t)))).slice(0, 4);
  const order = ix.guides.filter(x => x.cat === g.cat), at = order.findIndex(x => x.id === g.id);
  const prev = order[at - 1], next = order[at + 1];
  return h('div.page.hbpage.hb-guide',
    h('nav.hb-crumb', { 'aria-label': 'Handbook' }, h('a', { href: '#/handbook' }, 'Handbook'), h('span', ' › '), h('a', { href: '#/handbook', onclick() { store.set('handbook.view', { cat: g.cat }); } }, g.cat), h('span', ' › '), h('span', g.title)),
    h('header.hb-hero',
      h('p.eyebrow', `Handbook · ${g.cat}`),
      h('h1.name.sm', g.title),
      h('div.chips.static', pill(g.level, LEVEL_TONE[g.level] || 'steel'), pill(`${minutes(g.words)} min read`, 'steel')),
      h('p.hb-sum', g.summary)),
    secs.filter(s => s.title).length > 2 ? jumpBar(secs.filter(s => s.title).map(s => [s.id, s.title.length > 44 ? `${s.title.slice(0, 42)}…` : s.title])) : null,
    h('article.hb-article', secs.map(s => h('section.hb-sec', { id: s.id }, s.title ? h('h2.hb-h2', s.title) : null, ...s.blocks.map(block)))),
    g.links?.length ? h('section.hb-links', h('h2.hb-h2', 'On this site'), h('div.hb-linkrow', g.links.map(([label, href]) => h('a.btn.sm', { href }, label)))) : null,
    related.length ? h('section.hb-strip', h('h2.hb-h2', 'Related guides'), h('div.hb-grid', related.map(x => card(x)))) : null,
    prev || next ? h('nav.hb-pn', prev ? h('a.btn.sm', { href: `#/handbook/${prev.id}` }, `← ${prev.title}`) : h('span'), next ? h('a.btn.sm', { href: `#/handbook/${next.id}` }, `${next.title} →`) : null) : null,
    sourcesBlock(g.sources, g.sources.some(s => s.url) ? 'Written from these FFBE Wiki pages, in our own words. Numbers are the wiki\'s; they describe the game as it last worked.' : null));
}
