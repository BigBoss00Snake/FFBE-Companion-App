// espers.js: every esper with its art per rank, stats, evocation, full skill board and where to fight it.
// Data: data/espers.json + data/espers/<id>.json (built by tools/ffbe-extras.mjs).
import { G, load, rows, h, img, rich, fmt, store, STATS, swapStage, lightUp } from './core.js';
import { esperBoard, savedEsper, nodesOn, boardGives, esperStat, esperBoost } from './esperboard.js';
import { section, why, pill, quick, jumpBar, sourcesBlock, archiveNote, notFound, remember, getCard, plateArt, getGroup, sideCol } from './views.js';
import { nm } from './i18n.js';

const cfg = () => G.cfg;
const stars = n => '★'.repeat(n);
const magicitePill = m => { const c = Object.keys(m || {})[0]; return c ? pill(`${c} magicite ×${m[c]}`, ({ Blue: 'blue', Red: 'red', Green: 'green', Yellow: 'gold', Orange: 'gold', Purple: 'violet', White: 'steel', Black: 'steel' })[c] || 'steel') : null; };

/* =========================================================
   Browser
   ========================================================= */
export async function espersView() {
  const list = rows(await load('data/espers.json'));
  return h('div.page',
    h('h1.page-title', 'Espers'),
    why('Every esper, in the order the game added them. Open one for its stats at each rank, its evocation, the whole skill board and where to fight it.'),
    h('div.esgrid', list.map(e => h('a.estile', { href: `#/esper/${e.id}` },
      h('span.es-art', e.art ? img(e.art, '', { w: 260, h: 260, cls: 'es-big' }) : e.thumb ? img(e.thumb, '', { w: 120, h: 120 }) : h('span.ph-ic', { 'data-tone': 'violet', style: { width: '72px', height: '72px' }, 'aria-hidden': 'true' })),
      h('span.es-b',
        h('span.es-n', e.thumb ? img(e.thumb, '', { w: 32, h: 32, cls: 'es-th' }) : null, h('span', nm(e.name)), e.server === 'JP' ? h('b.jp', ' JP') : null),
        h('span.ecard-m', [stars(e.ranks), e.role, e.location].filter(Boolean).join(' · ')),
        h('span.ecard-p', e.learns ? pill(`${e.learns} skills on the board`, 'gold') : null, e.magicite ? pill(`${e.magicite} magicite`, 'steel') : null))))),
    h('p.fine', 'Stats, boards and evocations from the aEnigmatic datamines; art, locations and roles from the FFBE Wiki.'));
}

// The way to an esper, step by step (tools/esper-guides.json), each map under the step that needs it
function guideOf(d) {
  const map = m => {
    const pic = img(m.img, m.note, {});
    const b = h('button.gd-map', { type: 'button', 'aria-expanded': 'false', title: 'Tap to enlarge', onclick() { const big = b.classList.toggle('big'); b.setAttribute('aria-expanded', String(big)); } }, pic);
    return h('figure.gd-fig', b, h('figcaption', m.note));
  };
  const unlock = d.guide.steps.length > 1;
  // closed at first, so the board and the stats are near (owner, 2026-12-12)
  const fold = (title, sub, ...kids) => h('details.gd-box', h('summary', h('span.gd-t', title), h('span.gd-s', sub), h('span.gd-c', { 'aria-hidden': 'true' }, '▾')), h('div.gd-in', kids));
  return [
    fold(unlock ? `How to unlock ${d.location}` : `How to get ${d.name}`, unlock ? `${d.guide.steps.length} steps${d.guide.steps.some(s => s.map) ? ', with maps' : ''}` : 'Opens with the story',
      h(unlock ? 'ol.gd' : 'ul.gd.one', d.guide.steps.map(s => h('li', h('p', s.t), s.map ? map(s.map) : null))),
      h('h3.sub.htg-h', `Win ${d.name}`), h('p.gd-win', d.guide.win, ` ${d.name} joins you at 1★.`)),
    fold(`How to raise ${d.name}'s stars`, '2★ at level 30, 3★ at level 40',
      h('ul.gd-up', d.guide.up.map(([lv, trial, where, note], i) => h('li',
        h('b.gd-star', stars(i + 2)),
        h('div', h('p', `Raise ${d.name} to level ${lv}, the most it can have at ${i + 1}★. A new fight, `, h('b', trial), `, appears in ${where}.`),
          note ? h('p.dim.small', note) : null,
          h('p', `Win it, and ${d.name} becomes ${i + 2}★.`)))))),
    h('p.fine.gd-src', 'Steps and maps from the FFBE Wiki (CC BY-SA), reworded. On the maps, the small yellow figures are townspeople and the signs are shops.')];
}

/* =========================================================
   Esper page
   ========================================================= */
export async function esperView(id) {
  const d = await load(`data/espers/${id}.json`);
  if (!d) return notFound('esper');
  if (!d.ranks.length) return h('div.page', h('h1.page-title', nm(d.name)), h('p.dim', 'Its ranks and stats are not in the data yet.'), h('p', h('a.btn', { href: '#/espers' }, 'All espers')));
  remember(`esper:${id}`);
  let rank = Math.min(store.get('esper.rank', d.ranks.length), d.ranks.length) || d.ranks.length;
  const R = () => d.ranks[rank - 1];

  /* hero with a rank switch: art, stats and evocation follow it */
  const art = h('div.es-stage', h('div.hero-glow', { 'aria-hidden': 'true' })), setArt = swapStage(art);
  const rankChips = h('div.chips.static', { role: 'group', 'aria-label': 'Rank' });
  const statList = h('ul.meters'), evo = h('div'), resist = h('div.res');
  const maxOf = Object.fromEntries(STATS.map(k => [k, Math.max(...d.ranks.map(r => r.stats[k][1]))]));
  const drawRank = () => {
    const r = R();
    rankChips.replaceChildren(...d.ranks.map(x => h('button.chip', { type: 'button', 'aria-pressed': String(x.rank === rank), onclick() { setRank(x.rank); } }, stars(x.rank))));
    evo.replaceChildren(r.evocation ? h('div.lb', h('span.gem', { 'aria-hidden': 'true' }), h('div',
      h('p.ab-h', h('span.ab-n', r.evocation.name || 'Evocation'), pill(stars(rank), 'gold'), r.evocation.hits ? h('span.dim', ` ${r.evocation.hits} hit${r.evocation.hits > 1 ? 's' : ''}`) : null),
      r.evocation.desc ? h('p.dim', r.evocation.desc) : null,
      h('ul.effects', r.evocation.effects.map(e => h('li', rich(e)))))) : h('p.dim', 'No evocation recorded for this rank.'));
  };
  // stats and resistances with what the board adds: they follow every node learned or taken off (esperBoard's onLearn)
  const full = boardGives(nodesOn(d, true)).stats, barMax = Object.fromEntries(STATS.map(k => [k, maxOf[k] + (full[k] || 0)]));
  const meter = Object.fromEntries(STATS.map(k => { // built once, so the bars move instead of being drawn anew
    const base = h('span.m-fill'), add = h('span.m-fill.m-add'), v = h('span.m-v'), el = h('li.mrow', h('span.m-k', k), h('span.m-bar.m-two', base, add), v);
    return [k, { base, add, v, el }];
  }));
  statList.append(...STATS.map(k => meter[k].el));
  const statNow = h('p.es-now', { role: 'status' }), statMore = h('div');
  const signed = v => `${v > 0 ? '+' : ''}${v}`;
  const drawLearned = ({ mode, nodes, gives, count, level }) => {
    const r = R();
    statNow.replaceChildren(h('b', `${stars(rank)} Lv ${level}`), ` · ${count ? `${count} node${count > 1 ? 's' : ''} ${mode === 'plan' ? 'in your plan' : 'learned in your save'}` : mode === 'plan' ? 'no nodes in your plan' : 'no nodes learned'}`);
    for (const k of STATS) {
      const own = esperStat(r, k, level), plus = gives.stats[k] || 0, m = meter[k];
      m.base.style.width = `${(own / barMax[k]) * 100}%`; m.add.style.width = `${(plus / barMax[k]) * 100}%`;
      m.v.replaceChildren(fmt.num(own + plus), plus ? h('small.up', ` +${fmt.num(plus)} board`) : h('small', ` from ${fmt.num(r.stats[k][0])}`));
      m.el.title = `${k}: ${fmt.num(r.stats[k][0])} at level 1, ${fmt.num(own)} at level ${level}${plus ? `, +${fmt.num(plus)} from the board` : ''}`;
    }
    const els = [...cfg().elements, ...cfg().ailments], raised = Object.fromEntries(Object.entries(gives.resist).map(([el, v]) => [el.toLowerCase(), v])); // 'Ice' on the board, 'ice' here
    resist.replaceChildren(...els.map(e => {
      const own = r.resist.element[e.id] ?? r.resist.status[e.id] ?? 0, plus = raised[e.id] || 0, v = own + plus;
      return h('div.res-c', { class: [v ? (v < 0 ? 'neg' : '') : 'zero', plus ? 'up' : ''].filter(Boolean).join(' ') || null, title: `${e.label} ${signed(v)}%${plus ? ` (${signed(own)}% its own, +${plus}% from the board)` : ''}` }, img(e.icon, e.label, { w: 24, h: 24 }), h('span', v ? signed(v) : '–'));
    }));
    // the passives learned: they work for the unit that has the esper. The same line twice is one line with ×2
    const lines = new Map();
    for (const n of nodes) if (n.kind === 'passive') for (const t of n.skill?.effects || []) if (!esperBoost(t)) lines.set(t, (lines.get(t) || 0) + 1);
    const open = statMore.querySelector('details')?.open;
    statMore.replaceChildren(...[
      gives.boost ? h('div.pills', pill(`A unit gets +${gives.boost}% stats from its esper`, 'gold')) : null,
      lines.size ? h('details.tbl-wrap', { open: open || null }, h('summary', `Passives learned (${lines.size})`), h('ul.effects', [...lines].map(([t, n]) => h('li', rich(t), n > 1 ? h('b', ` ×${n}`) : null)))) : null].filter(Boolean));
  };
  // one star rank for the whole page: the art, stats, evocation and the skill board
  let board = null;
  const artOf = () => { const r = R(); return r.art ? img(r.art, `${d.name} at ${stars(rank)}`, { w: 360, h: 360, cls: 'es-hero', eager: true }) : d.thumb ? img(d.thumb, '', { w: 164, h: 164, eager: true }) : h('span'); };
  const setRank = n => { rank = n; store.set('esper.rank', n); setArt(R().art || d.thumb || '-', artOf, () => { drawRank(); board?.setRank(n); }); };
  lightUp(rankChips);
  // an esper of your save opens at the star rank you have it at
  const mine = savedEsper(id); if (mine?.rank) rank = Math.min(d.ranks.length, mine.rank);
  setArt(R().art || d.thumb || '-', artOf, drawRank);
  board = esperBoard(d, { rank, onRank: setRank, onLearn: drawLearned });

  const top = d.ranks[d.ranks.length - 1];
  const hero = h('header.hero.es-hero-w', { style: { '--el': 'var(--el-light)' } },
    art,
    h('div.hero-info',
      h('p.eyebrow', ['Esper', d.role].filter(Boolean).join(' · ')),
      h('h1.name', nm(d.name)),
      d.nameJp ? h('p.dim', { lang: 'ja' }, d.nameJp) : null,
      rankChips,
      h('div.chips.static', magicitePill(d.magicite), d.primary ? pill(`Main stats ${d.primary}`, 'steel') : null, d.server === 'JP' ? pill('Japan only', 'red') : null),
      d.lore ? h('p.summary', d.lore) : null));

  const learn = d.board.filter(n => ['ability', 'magic', 'passive'].includes(n.kind));
  const answers = h('div.answers', { role: 'list' },
    quick('Where to fight it', d.location || 'Not recorded', d.guide ? `${d.guide.steps.length > 1 ? `Unlock it in ${d.guide.steps.length} steps` : 'Opens with the story'}: see How to get` : d.how[0] || null),
    quick('Ranks', h('b.big', stars(d.ranks.length)), `${top.levels} levels at the top rank`),
    quick('SP from levels', h('b.big', fmt.num(d.ranks.reduce((n, r) => n + r.sp, 0))), `board costs ${fmt.num(d.boardSp)} SP in all`),
    quick('Skills on the board', h('b.big', String(learn.length)), `${learn.filter(n => n.kind === 'magic').length} spells`));

  const statsSec = section('stats', 'Stats', 'steel',
    why('The esper\'s own stats with the nodes learned on its board. A unit gets 1% of them.'),
    statNow, statList, statMore,
    h('details.tbl-wrap', h('summary', 'Every rank as a table'), h('table.tbl', h('caption.sr', 'Stats by rank'),
      h('thead', h('tr', h('th', { scope: 'col' }, 'Stat'), d.ranks.map(r => h('th', { scope: 'col' }, `${stars(r.rank)} max`)))),
      h('tbody', STATS.map(k => h('tr', h('th', { scope: 'row' }, k), d.ranks.map(r => h('td', { class: r.stats[k][1] === maxOf[k] ? 'best' : '' }, fmt.num(r.stats[k][1])))))))));
  const evoSec = section('evocation', 'Evocation', 'gold', why('The attack when the esper is summoned in battle, at the rank picked above.'), evo);
  const resSec = section('resist', 'Resistances', 'steel', why('At this rank, with the nodes learned on its board.'), resist);

  const boardSec = section('board', 'Skill board', 'violet',
    why('The board as the game has it at each star rank. Plan what to learn, or look at what your own esper has learned in your save.'), board.el);

  // How to get, as on the other pages: where you fight it (a card with its picture), then the wiki's notes
  const howSec = section('get', 'How to get', 'nv',
    why('Espers join you when you beat them in their own dungeon. Most dungeons have to be unlocked first; the steps below say how.'),
    d.location ? getGroup(null, [getCard({ tag: 'Dungeon', tone: 'nv', title: d.location, art: plateArt(d.thumb ? img(d.thumb, '', { w: 64, h: 64, cls: 'ic' }) : null, d.location),
      meta: `Beat ${d.name} here to get it`, badges: [d.server ? pill(d.server === 'JP' ? 'Japan' : 'Global', d.server === 'JP' ? 'red' : 'blue') : null] })]) : null,
    d.guide ? guideOf(d) : d.how.length ? h('div.htg-grp', h('h3.sub.htg-h', 'Wiki notes'), h('ul.wl', d.how.map(l => h('li', l)))) : h('p.dim', 'The wiki has no "How to obtain" notes for this esper.'));

  const nav = [['get', 'How to get'], ['board', 'Board'], ['evocation', 'Evocation'], ['stats', 'Stats'], ['resist', 'Resist'], ['sources', 'Sources']];
  return h('div.page.entity',
    archiveNote(), hero, answers, jumpBar(nav),
    h('div.cols', h('div.col-main', howSec, boardSec), sideCol(evoSec, statsSec, resSec)),
    h('div.cols-end', sourcesBlock(d.sources, 'Stats, ranks, evocations and the board come from the game data; art, location and notes from the wiki.')));
}
