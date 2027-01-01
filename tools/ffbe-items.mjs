// ffbe-items.mjs: builds the FFBE item, equipment and materia database for the companion.
//
//   node tools/ffbe-items.mjs fetch    download the Global + Japan datamines (aEnigmatic/ffbe, MIT)
//   node tools/ffbe-items.mjs wiki     download wiki "How to obtain" pages + event pages (MediaWiki API)
//   node tools/ffbe-items.mjs build    write site/games/ffbe/data/items.json + data/items/<key>.json
//   node tools/ffbe-items.mjs events   download Japan-only event pages + the Update Schedule
//   node tools/ffbe-items.mjs banners  download event banner art into site/games/ffbe/assets/banners/
//   node tools/ffbe-items.mjs icons    download item icons into site/games/ffbe/assets/icons/
//
// Run it in Docker (see README): everything it downloads is cached under tools/cache/,
// so re-running "build" after a code change needs no network.
import { offlineIds } from './eo-ids.mjs';
import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fixDays } from './schedule-years.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE = path.join(ROOT, 'tools', 'cache');
const GAME = path.join(ROOT, 'site', 'games', 'ffbe');
const DATA = path.join(GAME, 'data');
const UA = 'ffbe-companion-data-build/1.0 (fan reference site; low request rate)';
const WIKI = 'https://exvius.fandom.com/api.php';
const DM = {
  gl: 'https://raw.githubusercontent.com/aEnigmatic/ffbe/master',
  jp: 'https://raw.githubusercontent.com/aEnigmatic/ffbe-jp/master',
};
const DM_FILES = ['items', 'equipment', 'materia', 'currency_exchange', 'missions', 'dungeons', 'worlds', 'recipes', 'units', 'vision_cards',
  'skills_ability', 'skills_magic', 'skills_passive', 'limitbursts', 'leader_skills', 'summons', 'summons_boards', 'vision_cards_stat_patterns', 'unit_selection'];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const exists = p => fs.access(p).then(() => true, () => false);
const readJson = async p => JSON.parse(await fs.readFile(p, 'utf8'));
const writeJson = (p, o) => fs.writeFile(p, JSON.stringify(o));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function get(url, { json = true, tries = 4 } = {}) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return json ? await r.json() : Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await sleep(1500 * i);
    }
  }
}

/* ============================== fetch ============================== */
async function cmdFetch() {
  for (const server of ['gl', 'jp']) {
    const dir = path.join(CACHE, 'datamine', server);
    await fs.mkdir(dir, { recursive: true });
    for (const f of DM_FILES) {
      const out = path.join(dir, `${f}.json`);
      if (await exists(out)) { log('cached', server, f); continue; }
      const buf = await get(`${DM[server]}/${f}.json`, { json: false });
      JSON.parse(buf.toString('utf8')); // refuse to cache anything that isn't valid JSON
      await fs.writeFile(out, buf);
      log('saved', server, f, `${(buf.length / 1e6).toFixed(1)} MB`);
    }
  }
}

/* ============================== wiki ============================== */
const CJK = /[぀-ヿ㐀-鿿＀-￯]/;
const badTitle = t => !t || /[[\]{}|#<>]/.test(t) || CJK.test(t) || t.length > 200;

// the wiki title of an item: it writes the game's [ ] as ( ) (its titles can't hold brackets), and keeps one page for a numbered or
// dated family of tickets and coins. "Step-Up" tickets came from their own summon, not from the family's bundles (2026-12-31)
const FAMILY = [[/^(Monthly Fortune Hunt (?:Key|Coin)) [IVX]+$/, '$1'], [/^\d+th Anniversary (Player's Voice Ticket \(Part \d\))$/, '$1'],
  [/^(NV Fragment Select Ticket|NV Exchange Ticket|Exchange Coin|Summon Coin|5★ Exchange Ticket|Premium 10\+1 Summon Ticket|5★ Guaranteed 10\+1 Summon Ticket|5★ Guaranteed \(30% Featured\) Ticket|Comeback 10\+1 Summon Ticket) [[(](?!.*Step-Up).*[\])]$/, '$1']];
const wikiTitles = name => { const n = String(name), p = n.replace(/\[/g, '(').replace(/\]/g, ')'), f = FAMILY.find(([re]) => re.test(n)); return [...new Set([n, p, ...(f ? [n.replace(...f)] : [])])]; };

async function wikiPages(titles, label) {
  const out = {};
  const redirect = {};
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const q = new URLSearchParams({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', format: 'json', titles: batch.join('|') });
    const j = await get(`${WIKI}?${q}`);
    for (const n of j.query?.normalized || []) redirect[n.from] = n.to;
    for (const r of j.query?.redirects || []) redirect[r.from] = r.to;
    for (const p of Object.values(j.query?.pages || {})) {
      if (p.revisions) out[p.title] = p.revisions[0].slots.main['*'];
    }
    if ((i / 50) % 10 === 0) log(label, `${Math.min(i + 50, titles.length)}/${titles.length}`);
    await sleep(350);
  }
  // let callers look pages up by the title they asked for
  for (const t of titles) {
    let r = t, hops = 0;
    while (redirect[r] && hops++ < 3) r = redirect[r];
    if (r !== t && out[r] && !out[t]) out[t] = out[r];
  }
  return out;
}

async function categoryMembers(cat) {
  const titles = [];
  let cont = {};
  do {
    const q = new URLSearchParams({ action: 'query', list: 'categorymembers', cmtitle: `Category:${cat}`, cmlimit: '500', cmtype: 'page', format: 'json', ...cont });
    const j = await get(`${WIKI}?${q}`);
    titles.push(...j.query.categorymembers.map(m => m.title));
    cont = j.continue || null;
    await sleep(350);
  } while (cont);
  return titles;
}

async function cmdWiki() {
  const dir = path.join(CACHE, 'wiki');
  await fs.mkdir(dir, { recursive: true });
  const gl = p => readJson(path.join(CACHE, 'datamine', 'gl', `${p}.json`));
  const names = new Set();
  for (const f of ['items', 'equipment', 'materia']) for (const v of Object.values(await gl(f))) for (const t of wikiTitles(v.name)) if (!badTitle(t)) names.add(t);
  const pagesOut = path.join(dir, 'pages.json');
  if (!(await exists(pagesOut))) {
    log('wiki: entity pages', names.size);
    await writeJson(pagesOut, await wikiPages([...names], 'pages'));
  } else log('cached wiki pages');
  const evOut = path.join(dir, 'events.json');
  if (!(await exists(evOut))) {
    const titles = [...new Set([...(await categoryMembers('Events')), ...(await categoryMembers('Clash of Wills'))])];
    log('wiki: event pages', titles.length);
    await writeJson(evOut, await wikiPages(titles, 'events'));
  } else log('cached wiki events');
}

/* ======================= wikitext helpers ======================= */
function clean(s) {
  return String(s)
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\{\{Rarity\|([^}|]+)(?:\|([^}]*))?\}\}/gi, (_, r, l) => (/^\d$/.test(r) ? `${r}★` : r) + (l ? ` ${l}` : ''))
    .replace(/\{\{(?:Item|Ability|Equip|Materia|Unit)\|([^}|]+)\|([^}|]+)[^}]*\}\}/gi, '$1 ×$2')
    .replace(/\{\{(?:Item|Ability|Equip|Materia|Unit)\|([^}|]+)\}\}/gi, '$1')
    .replace(/\{\{(?:Lapis|Gil)\|([^}|]+)\}\}/gi, (m, n) => `${n} ${/lapis/i.test(m) ? 'Lapis' : 'Gil'}`)
    .replace(/\{\{Currency\|([^}|]+)\|([^}|]+)\}\}/gi, '$2 $1')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, '')
    .replace(/\[\[:?(?:Category:)?([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[:?(?:Category:)?([^\]]+)\]\]/g, '$1')
    .replace(/\[https?:\/\/\S+\s([^\]]+)\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s·]+|[\s·]+$/g, '')
    .trim();
}

function tableRows(block) {
  // a wikitable as rows of cleaned cells
  const rows = [];
  let head = null;
  for (const raw of block.split(/\n\|-[^\n]*/)) {
    const lines = raw.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('{|') && !l.startsWith('|}') && !l.startsWith('|+'));
    if (!lines.length) continue;
    const isHead = lines.every(l => l.startsWith('!'));
    const cells = lines.map(l => l.replace(/^[|!]/, '')).join('||').split(/\|\||!!/)
      .map(c => c.replace(/^\s*(?:colspan|rowspan|style|class|align|width)[^|]*\|(?!\|)/i, ''));
    if (isHead) head = cells.map(clean); else rows.push(cells);
  }
  return { head, rows };
}

function parseObtain(wt) {
  const m = wt.match(/==\s*How to obtain\s*==([\s\S]*?)(?=\n==[^=]|\[\[Category:|$)/i);
  if (!m) return null;
  const groups = [];
  let cur = null;
  const body = m[1];
  const tables = [];
  const noTables = body.replace(/\{\|[\s\S]*?\n\|\}/g, t => { tables.push(t); return `\n@@TABLE${tables.length - 1}@@\n`; });
  for (const line of noTables.split('\n')) {
    const g = line.match(/^:?\s*''([^']+)''\s*:?\s*$/);
    const t = line.match(/@@TABLE(\d+)@@/);
    if (g) { cur = { group: clean(g[1]), lines: [] }; groups.push(cur); continue; }
    if (!cur) { cur = { group: 'Other', lines: [] }; groups.push(cur); }
    if (t) {
      const { head, rows } = tableRows(tables[+t[1]]);
      const r = rows.map(c => c.map(clean)).filter(c => c.some(Boolean)).slice(0, 60);
      if (r.length) cur.table = { head, rows: r };
      continue;
    }
    const depth = (line.match(/^[:*]+/) || [''])[0].length;
    const text = clean(line.replace(/^[:*\s]+/, ''));
    if (text && depth) cur.lines.push(depth > 2 ? `– ${text}` : text);
    else if (text && !depth && cur.lines.length < 40) cur.lines.push(text);
  }
  return groups.filter(g => g.lines.length || g.table);
}

// equipment and materia pages keep their sources as {{#invoke:Data|...}} fields
const DATA_FIELDS = {
  shop: 'Sold in town shops', buy_gil: 'Shop price', quartz: 'Star Quartz shop', drop: 'Dropped by', steal: 'Stolen from',
  explore: 'Found in exploration', chest: 'Chests', reward: 'Reward', trust: 'Trust Master reward of', STMR: 'Super Trust Master reward of',
  obtain: 'Other', recipe: 'Recipe found at', equip: 'Granted by equipment', materia: 'Granted by materia', esper: 'Granted by espers',
  enable: 'Enabled by', learn: 'Units that learn it',
};
function parseDataModule(wt) {
  const start = wt.indexOf('{{#invoke:Data');
  if (start < 0) return null;
  const end = wt.indexOf('</onlyinclude>', start);
  const body = wt.slice(start, end < 0 ? undefined : end).replace(/<!--[\s\S]*?-->/g, '');
  const marks = [...body.matchAll(/\n\|\s*([A-Za-z_0-9]+)\s*=/g)];
  const P = {};
  marks.forEach((m, n) => { P[m[1]] = body.slice(m.index + m[0].length, n + 1 < marks.length ? marks[n + 1].index : body.length).replace(/\}\}\s*$/, '').trim(); });
  const groups = [];
  for (const [k, label] of Object.entries(DATA_FIELDS)) {
    const v = P[k];
    if (!v || !clean(v)) continue;
    if (k === 'buy_gil') { groups.push({ group: label, lines: [`${clean(v)} Gil`] }); continue; }
    if (/^!/.test(v)) { // a small table: "! A !! B" then rows "x $ y"
      const lines = v.split('\n').map(s => s.trim()).filter(Boolean);
      groups.push({ group: label, lines: [], table: { head: lines[0].replace(/^!/, '').split('!!').map(clean), rows: lines.slice(1).map(l => l.split('$').map(clean)).slice(0, 60) } });
      continue;
    }
    let lines = v.includes('\n') ? v.split('\n').map(clean) : /\[\[|\{\{/.test(v) ? [clean(v)] : v.split(',').map(clean);
    lines = lines.filter(Boolean);
    if (k === 'recipe') {
      if (P.buy_rec && clean(P.buy_rec)) lines.push(`Recipe costs ${clean(P.buy_rec)} Gil`);
      if (P.rec_mat && clean(P.rec_mat)) lines.push(`Materials: ${clean(P.rec_mat)}`);
      if (P.rec_gil && clean(P.rec_gil)) lines.push(`Crafting fee: ${clean(P.rec_gil)} Gil`);
    }
    if (lines.length) groups.push({ group: label, lines: lines.slice(0, 40) });
  }
  return groups;
}

// rows like "| 3 || [[Transcension Pearl]] || 0.200%" in event pages
function parseRateTables(title, wt, nameToKey) {
  const out = [];
  let heading = '';
  const parts = wt.split(/(\{\|[\s\S]*?\n\|\})/);
  for (const part of parts) {
    if (!part.startsWith('{|')) {
      const hs = [...part.matchAll(/^=+\s*([^=]+?)\s*=+\s*$/gm)];
      if (hs.length) heading = clean(hs[hs.length - 1][1]);
      continue;
    }
    const { head, rows } = tableRows(part);
    for (const cells of rows) {
      const pctIdx = cells.findIndex(c => /^\s*\d+(?:\.\d+)?\s*%\s*$/.test(clean(c)));
      if (pctIdx < 0) continue;
      for (const c of cells) {
        const link = c.match(/\{\{Item\|([^}|]+)(?:\|(\d[\d,]*))?/i) || c.match(/\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]\s*(?:\((\d[\d,]*)\)|x\s?(\d[\d,]*))?/i);
        if (!link) continue;
        const key = nameToKey.get(link[1].trim().toLowerCase());
        if (!key) continue;
        const ctx = cells.map((x, i) => ({ x: clean(x), i })).filter(o => o.i !== pctIdx && cells[o.i] !== c && o.x).map(o => (head && head[o.i] && /^[d.,]+$/.test(o.x) ? `${head[o.i]} ${o.x}` : o.x)).join(' · ');
        out.push({ key, page: title, section: heading, context: ctx, amount: +(link[2] || link[3] || '1').replace(/,/g, ''), pct: parseFloat(clean(cells[pctIdx])), col: head ? head[pctIdx] : null });
      }
    }
  }
  return out;
}

/* ============================== events (fetch) ============================== */
// Japan-only event pages + the Update Schedule (dates for both servers).
async function cmdEvents() {
  const dir = path.join(CACHE, 'wiki');
  await fs.mkdir(dir, { recursive: true });
  const jpOut = path.join(dir, 'events-jp.json');
  if (!(await exists(jpOut))) {
    const titles = await categoryMembers('Events/JP');
    log('wiki: JP event pages', titles.length);
    await writeJson(jpOut, await wikiPages(titles, 'jp events'));
  } else log('cached JP events');
  const schedOut = path.join(dir, 'update-schedule.json');
  if (!(await exists(schedOut))) {
    await writeJson(schedOut, await wikiPages(['Update Schedule'], 'schedule'));
    log('saved Update Schedule');
  } else log('cached Update Schedule');
}

/* ============================== banners ============================== */
async function cmdBanners() {
  const gl = await readJson(path.join(CACHE, 'wiki', 'events.json'));
  const jp = await readJson(path.join(CACHE, 'wiki', 'events-jp.json')).catch(() => ({}));
  // file title -> every event key whose page shows it. One file can serve several events ("Mean Ghouls" and "Mean Ghouls
  // (Update)", 32 Dark Visions rounds); keeping only the last one left the first event without its banner (2026-12-10).
  const users = new Map();
  for (const [title, wt] of [...Object.entries(gl), ...Object.entries(jp)]) {
    const m = wt.match(/\[\[File:(Banner-[^|\]\n]+?\.(?:png|jpg|gif|webp))/i);
    if (m) { const t = `File:${m[1]}`; if (!users.has(t)) users.set(t, []); users.get(t).push(eventKey(title)); }
  }
  // the generic "Event" placeholder banner is no event's own art
  users.delete('File:Banner-Event.png');
  const map0 = await readJson(path.join(CACHE, 'banners.json')).catch(() => ({}));
  // a file already downloaded for one of its events is given to the others without downloading it again
  for (const keys of users.values()) { const have = keys.map(k => map0[k]).find(Boolean); if (have) for (const k of keys) map0[k] ??= have; }
  await writeJson(path.join(CACHE, 'banners.json'), map0);
  const want = new Map([...users].filter(([, keys]) => keys.some(k => !map0[k])).map(([t, keys]) => [t, keys[0]]));
  const titles = [...want.keys()];
  const url = {};
  for (let i = 0; i < titles.length; i += 50) {
    const q = new URLSearchParams({ action: 'query', prop: 'imageinfo', iiprop: 'url', format: 'json', titles: titles.slice(i, i + 50).join('|') });
    const j = await get(`${WIKI}?${q}`);
    const norm = {};
    for (const n of j.query?.normalized || []) norm[n.to] = n.from;
    for (const p of Object.values(j.query?.pages || {})) if (p.imageinfo) url[norm[p.title] || p.title] = p.imageinfo[0].url;
    await sleep(300);
  }
  const dir = path.join(GAME, 'assets', 'banners');
  await fs.mkdir(dir, { recursive: true });
  const map = await readJson(path.join(CACHE, 'banners.json')).catch(() => ({}));
  const jobs = [...want].filter(([t, k]) => url[t] && !map[k]);
  log('banners to download', jobs.length, 'of', want.size);
  let done = 0, failed = 0;
  const worker = async () => {
    while (jobs.length) {
      const [t, k] = jobs.shift();
      try {
        const buf = await get(url[t], { json: false });
        const ext = buf.slice(0, 4).toString('hex') === '89504e47' ? 'png' : buf.slice(8, 12).toString() === 'WEBP' ? 'webp' : buf.slice(0, 3).toString('hex') === 'ffd8ff' ? 'jpg' : buf.slice(0, 3).toString() === 'GIF' ? 'gif' : null;
        if (!ext) throw new Error('not an image');
        await fs.writeFile(path.join(dir, `${k}.${ext}`), buf);
        map[k] = `${k}.${ext}`;
        done++;
      } catch { failed++; }
      if ((done + failed) % 200 === 0) { log('banners', done, 'ok', failed, 'failed'); await writeJson(path.join(CACHE, 'banners.json'), map); }
      await sleep(150);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  for (const keys of users.values()) { const have = keys.map(k => map[k]).find(Boolean); if (have) for (const k of keys) map[k] ??= have; }
  await writeJson(path.join(CACHE, 'banners.json'), map);
  log('banners done', done, 'failed', failed);
}

/* ============================== event parsing ============================== */
const slug = s => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 90);
function eventKey(title) {
  const jp = /\/JP$/.test(title);
  return slug(title.replace(/\/JP$/, '')) + (jp ? '--jp' : '');
}
const MONTH = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const iso = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y > 2000 && y < 2100 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null);
function parsePeriod(wt) {
  const m = wt.match(/'''Event Period'''\s*:?\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})[^-–\n]*[-–]\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/i);
  if (!m) return {};
  const y = v => (v.length === 2 ? 2000 + +v : +v);
  // a few Japan pages write day/month: swap when the month can't be right
  const md = (a, b) => (+a > 12 && +b <= 12 ? [+b, +a] : [+a, +b]);
  const [m1, d1] = md(m[1], m[2]), [m2, d2] = md(m[4], m[5]);
  return { start: iso(y(m[3]), m1, d1), end: iso(y(m[6]), m2, d2) };
}
const field = (wt, name) => { const m = wt.match(new RegExp(`'''${name}'''\\s*:?\\s*([^\\n]+)`, 'i')); return m ? clean(m[1]) : null; };

function parseSchedule(wt) {
  const L = wt.split('\n');
  const rows = [];
  let server = null;
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    if (/^==\s*Japanese Update History/.test(l)) server = 'JP';
    else if (/^==\s*Global Update History/.test(l)) server = 'GL';
    else if (/^==\s*References/.test(l)) server = null;
    if (!server || !/^\|\s*Event\s*$/.test(l)) continue;
    const dm = (L[i - 1] || '').match(/(\d{1,2})-([A-Za-z]+)-(\d{4})/);
    const desc = L[i + 1] || '';
    if (!dm) continue;
    const date = iso(+dm[3], MONTH[dm[2].slice(0, 3).toLowerCase()] || 1, +dm[1]);
    const kind = clean(desc.replace(/^\|\s*/, '').split(':')[0]).replace(/#\d+/, '').trim();
    for (const lm of desc.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)) rows.push({ server, date, kind, title: lm[1].trim() });
  }
  return rows;
}

const SKIP_SECTION = /abilit|attack pattern|\btips?\b|strateg|reference|video|scoring|bonus unit|gallery|trivia|dialogue|enemy ai/i;
function sectionKind(chain, hasPct) {
  if (hasPct) return 'rates';
  if (/treasure|chest|\bmap\b/i.test(chain)) return 'chest';
  if (/exchange|shop|trade|moogle|purchase/i.test(chain)) return 'shop';
  if (/drop|loot|steal/i.test(chain)) return 'drop';
  return 'reward';
}
// every item an event page mentions, grouped by section
function parseEventItems(wt, nameToKey) {
  const sections = new Map();
  const heads = [];
  let chain = '';
  const add = (name, n, ctx, pct, kind, price) => {
    const key = nameToKey.get(name.trim().toLowerCase());
    if (!key || SKIP_SECTION.test(chain)) return;
    const sec = `${chain || 'Rewards'}##${kind || ''}`;
    if (!sections.has(sec)) sections.set(sec, []);
    const rows = sections.get(sec);
    if (rows.length < 300) rows.push({ key, n: n || 1, ctx: ctx || null, pct: pct ?? null, price: price ? { name: price.name, key: nameToKey.get(price.name.toLowerCase()) || null, n: price.n } : null });
  };
  let missions = {};
  // materia: the wiki writes {{Ability|Seaweed Slayer|79}}, where the number is the icon, not a count. Without this,
  // a materia shop row read the currency in its price cell as the goods (owner, 2026-12-10: "Land Swarming with
  // Omega Spawn Certificate ×21,000" with the materia only in the small print), and materia point / quest rewards were
  // missing. Only names that are materia count, so a unit ability named in a table is not taken for an item.
  const materiaRefs = s => [...s.matchAll(/\{\{Ability\|([^}|]+)[^}]*\}\}/gi)].map(m => m[1].trim().replace(/\s*\((?:ability|materia)\)$/i, '')) // "Spirit (Ability)" is the materia Spirit
    .filter(n => nameToKey.get(n.toLowerCase())?.startsWith('m')).map(n => [n, 1]);
  const refs = s => {
    const out = [...materiaRefs(s)];
    for (const m of s.matchAll(/\{\{(?:Item|Currency)\|([^}|]+)(?:\|(\d[\d,]*))?[^}]*\}\}/gi)) out.push([m[1], m[2]]);
    for (const m of s.matchAll(/\[\[([^\]|#:]+)(?:\|[^\]]*)?\]\]\s*(?:\((?:x|×)?\s?(\d[\d,]*)\)|[x×]\s?(\d[\d,]*))?/gi)) out.push([m[1], m[2] || m[3]]);
    return out.map(([a, b]) => [a, b ? +String(b).replace(/,/g, '') : 1]);
  };
  const parts = wt.replace(/<!--[\s\S]*?-->/g, '').split(/(\{\|[\s\S]*?\n\|\})/);
  for (const part of parts) {
    if (!part.startsWith('{|')) {
      for (const line of part.split('\n')) {
        const hm = line.match(/^(=+)\s*([^=]+?)\s*=+\s*$/);
        if (hm) { heads.length = hm[1].length - 1; heads[hm[1].length - 2] = clean(hm[2]); chain = heads.filter(Boolean).join(' › '); missions = {}; continue; }
        const pm = line.match(/^\|\s*([\w-]+)\s*=\s*(.*)$/); // quest template fields
        if (pm) {
          const [, p, v] = pm;
          const mi = p.match(/^mission-(\d+)$/);
          if (mi) { missions[mi[1]] = clean(v); continue; }
          const ri = p.match(/^reward-(\d+)$/);
          if (ri) { for (const [name, n] of refs(v)) add(name, n, missions[ri[1]] ? `Mission: ${missions[ri[1]]}` : 'Mission reward', null, 'reward'); continue; }
          if (/^(drop|steal|boss|monster)$/.test(p)) { for (const [name, n] of refs(v)) add(name, n, p === 'steal' ? 'Steal' : 'Drop', null, 'drop'); continue; }
          if (/^(clear-bonus|first-clear)$/.test(p)) { for (const [name, n] of refs(v)) add(name, n, 'Clear bonus', null, 'reward'); continue; }
          continue;
        }
        if (/^[:*]/.test(line)) for (const [name, n] of refs(line)) add(name, n, null, null);
      }
      continue;
    }
    const { head, rows } = tableRows(part);
    // the columns this table prices in ("A Destined Duty Certificate" in column 2): a row whose only readable item is
    // that currency, in that column, is a shop line whose goods we can't read (a WOTV bundle, an item from another
    // game), not a reward of the currency, so it is left out rather than listed as the currency
    const priceCols = new Set();
    for (const cells of rows) {
      if (!cells.some(c => itemRefs(c).length || materiaRefs(c).length)) continue;
      cells.forEach((c, i) => priceRefs(c).forEach(([name]) => priceCols.add(`${name}@${i}`)));
    }
    for (const cells of rows) {
      const pctIdx = cells.findIndex(c => /^\s*\d+(?:\.\d+)?\s*%\s*$/.test(clean(c)));
      const pct = pctIdx >= 0 ? parseFloat(clean(cells[pctIdx])) : null;
      const items = [], prices = [];
      cells.forEach((c, i) => {
        itemRefs(c).forEach(r => items.push([...r, i]));
        materiaRefs(c).forEach(r => items.push([...r, i]));
        priceRefs(c).forEach(r => prices.push([...r, i]));
      });
      // a row with goods AND a currency is a shop line (the currency is the price);
      // a row with only a currency is a reward of that currency
      if (!items.length && prices.length && /exchange|shop|trade|moogle|purchase|king mog|recommend/i.test(chain) && priceCols.has(`${prices[0][0]}@${prices[0][2]}`)) continue; // shop tables only: a battle or story table can give an item + currency together
      const goods = items.length ? items : prices.filter(p => p[0] !== 'Lapis' && p[0] !== 'Gil');
      if (!goods.length) continue;
      const price = items.length && prices.length ? { name: prices[0][0], n: prices[0][1] } : null;
      const used = new Set([...goods.map(g => g[2]), ...(price ? [prices[0][2]] : [])]);
      const ctx = cells.map((c, i) => ({ t: clean(c), i }))
        .filter(o => o.t && o.i !== pctIdx && !used.has(o.i) && o.t.length <= 60)
        .map(o => (head && head[o.i] && /^[\d.,]+$/.test(o.t) ? `${head[o.i]} ${o.t}` : o.t)).join(' · ').slice(0, 120);
      for (const [name, n] of goods) add(name, n, ctx, pct, null, price);
    }
  }
  return [...sections].map(([id, rows]) => {
    const [name, kind] = id.split('##');
    return { name, kind: kind || (rows.some(r => r.price) ? 'shop' : sectionKind(name, rows.some(r => r.pct != null))), rows };
  });
}
// item references inside a cell: {{Item|Name|n}} and [[Name]] (n)
function itemRefs(s) {
  const out = [];
  for (const m of s.matchAll(/\{\{Item\|([^}|]+)(?:\|(\d[\d,]*))?[^}]*\}\}/gi)) out.push([m[1], m[2]]);
  for (const m of s.matchAll(/\[\[([^\]|#:]+)(?:\|[^\]]*)?\]\]\s*(?:\((?:x|×)?\s?(\d[\d,]*)\)|[x×]\s?(\d[\d,]*))?/gi)) out.push([m[1], m[2] || m[3]]);
  return out.map(([a, b]) => [a.trim(), b ? +String(b).replace(/,/g, '') : 1]);
}
// prices: {{Currency|Name|n}}, {{Lapis|n}}, {{Gil|n}}, or a currency's own template ({{Phantoma|6000}})
const NOT_CURRENCY = /^(item|ability|equip|materia|unit|rarity|sprite|icon|csstooltip|tooltip|chain|abilityicon|date counter|name|type|unreleased|mixed type|no magic|clr|ms|lv|awk|affinity|resistance infobox|lb)$/i;
function priceRefs(s) {
  const out = [];
  for (const m of s.matchAll(/\{\{Currency\|([^}|]+)\|(\d[\d,]*)[^}]*\}\}/gi)) out.push([m[1].trim(), m[2]]);
  for (const m of s.matchAll(/\{\{([A-Z][\w '&-]*?)\|(\d[\d,]*)\}\}/g)) if (!NOT_CURRENCY.test(m[1]) && m[1] !== 'Currency') out.push([m[1].trim(), m[2]]);
  return out.map(([a, b]) => [a, +String(b).replace(/,/g, '')]);
}

/* ============================== build ============================== */
const KIND_PREFIX = { item: 'i', equip: 'e', materia: 'm', currency: 's' };
const REWARD_KIND = { ITEM: 'item', EQUIP: 'equip', MATERIA: 'materia' };
const MISSION_CAP = 120, AWAKEN_CAP = 80;

function itemCategory(v, isCurrency) {
  const n = v.name || '';
  if (/summon ticket|select ticket|exchange ticket|guaranteed.*ticket|step-up.*ticket|flexible ticket|\bEX Ticket|summon coin/i.test(n)) return 'Summon ticket';
  if (isCurrency || /\b(coin|medal|token|certificate|raid coin)\b/i.test(n)) return 'Coin & token';
  if (/\bkey\b/i.test(n)) return 'Key';
  if (/ticket/i.test(n)) return 'Ticket';
  if (v.type === 'Awakening') return 'Awakening material';
  if (v.type === 'Item') return 'Crafting material';
  if (v.type === 'Consumable') return 'Consumable';
  return 'Other';
}

async function cmdBuild() {
  const dm = async (s, f) => readJson(path.join(CACHE, 'datamine', s, `${f}.json`));
  const D = {};
  for (const s of ['gl', 'jp']) {
    D[s] = {};
    for (const f of DM_FILES) D[s][f] = await dm(s, f).catch(() => ({}));
  }
  const wikiPagesMap = await readJson(path.join(CACHE, 'wiki', 'pages.json')).catch(() => ({}));
  const wikiEvents = await readJson(path.join(CACHE, 'wiki', 'events.json')).catch(() => ({}));
  const iconMap = await readJson(path.join(CACHE, 'icons.json')).catch(() => ({}));

  /* ---------- 1. entities ---------- */
  const E = new Map(); // key -> entity
  const byRaw = { gl: {}, jp: {} }; // server -> kind -> rawId -> key
  for (const s of ['gl', 'jp']) for (const k of ['item', 'equip', 'materia']) byRaw[s][k] = {};
  const file = { item: 'items', equip: 'equipment', materia: 'materia' };
  for (const kind of ['item', 'equip', 'materia']) {
    const gl = D.gl[file[kind]], jp = D.jp[file[kind]];
    for (const [id, v] of Object.entries(gl)) {
      if (!v || !v.name) continue;
      const key = KIND_PREFIX[kind] + id;
      const isGl = !CJK.test(v.name);
      E.set(key, { key, id, kind, name: v.name, server: isGl ? 'GL' : 'JP', raw: v, jpRaw: jp[id] || null });
      byRaw.gl[kind][id] = key;
      byRaw.jp[kind][id] = key;
    }
    for (const [id, v] of Object.entries(jp)) {
      if (!v || !v.name || gl[id]) continue;
      const key = KIND_PREFIX[kind] + id;
      E.set(key, { key, id, kind, name: v.name, server: 'JP', raw: v, jpRaw: v });
      byRaw.jp[kind][id] = key;
    }
  }
  // Japan-only items with only a Japanese name take the English name the Exvius Offline app shows for the same id
  // (its text tables in tools/cache/offline/text, fetched by tools/eo-update.mjs); the original stays as jpName so a
  // rough translation can be spotted (owner, 2026-12-10: "still Japanese with no English")
  const eoText = n => { const m = new Map(); try { for (const l of readFileSync(path.join(CACHE, 'offline', 'text', `${n}.ndjson`), 'utf8').split('\n')) { if (!l.trim()) continue; const r = JSON.parse(l); const id = r.key.slice(r.key.lastIndexOf('_') + 1); if (!m.has(id)) m.set(id, r.v?.[0]); } } catch { /* no tables: names stay */ } return m; };
  const eoNames = { item: eoText('F_TEXT_ITEM_NAME'), equip: eoText('F_TEXT_ITEM_EQUIP_NAME'), materia: eoText('F_TEXT_MATERIA_NAME') };
  // or under a number of the app's own (tools/eo-ids.mjs, 2026-12-21: 459 items, 161 equipment, 150 materia)
  { const A = offlineIds(ROOT); for (const [k, n] of [['i', 'item'], ['e', 'equip'], ['m', 'materia']]) for (const [o, id] of Object.entries(A[k])) if (!eoNames[n].get(id) || CJK.test(eoNames[n].get(id))) eoNames[n].set(id, eoNames[n].get(o)); }
  let named = 0;
  for (const e of E.values()) {
    if (!CJK.test(e.name)) continue;
    const en = eoNames[e.kind]?.get(String(e.id));
    if (en && !CJK.test(en)) { e.jpName = e.name; e.name = en.trim(); named++; }
  }
  log('Japan-only names in English from Exvius Offline', named);
  // and where no source has English: this companion's own translation, shown with the Japanese in brackets
  // (tools/jp-en-unofficial.json; e.g. Japan-only shop currencies such as 「王都決戦」のメモリーフラグメント)
  const own = (() => { try { return JSON.parse(readFileSync(path.join(ROOT, 'tools', 'jp-en-unofficial.json'), 'utf8')); } catch { return {}; } })();
  // A name is read as [昇青石【] base [(series)] [+N] [】]: the base from our own translations, else built from translated
  // pieces (tools/jp-en-phrases.json: "… NV確定召喚チケット2024/7" -> "… Guaranteed NV Summon Ticket 2024/7") when no
  // Japanese is left, else a unit's fragment or Master Crown from the unit's English name (owner, 2026-12-10)
  const phrases = (() => { try { const p = JSON.parse(readFileSync(path.join(ROOT, 'tools', 'jp-en-phrases.json'), 'utf8')); delete p._note; return p; } catch { return {}; } })();
  const pieces = { ...Object.fromEntries(Object.entries(own).filter(([k]) => k.length >= 3)), ...phrases };
  const pieceRe = new RegExp(Object.keys(pieces).sort((x, y) => y.length - x.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  const SERIES = { 'FFBE 幻影戦争': 'FFBE War of the Visions' };
  const unitEn = new Map(); // a unit's Japanese name -> its English name (the Japanese datamine and our unit list share ids)
  try {
    const ju = JSON.parse(readFileSync(path.join(CACHE, 'datamine', 'jp', 'units.json'), 'utf8'));
    const ui = JSON.parse(readFileSync(path.join(DATA, 'units.json'), 'utf8'));
    for (const u of Object.values(ju)) for (const eid of Object.keys(u.entries || {})) { const n = ui.rows?.[eid]?.[0]; if (u.name && n && !CJK.test(n)) { unitEn.set(u.name.trim(), n); break; } }
  } catch { /* no unit list yet: fragments keep their name */ }
  const baseEn = b => {
    if (own[b]) return own[b];
    const u = b.match(/^(.+?)の(欠片|マスタークラウン)$/); const ue = u && unitEn.get(u[1].trim());
    if (ue) return u[2] === '欠片' ? `${ue} Fragment` : `${ue}'s Master Crown`;
    const t = b.replace(pieceRe, m => pieces[m]).replace(/【([A-Za-z0-9 .]+)】/g, '[$1]').replace(/([A-Za-z★])(\d{4}\/)/g, '$1 $2').replace(/\s+/g, ' ').trim();
    return CJK.test(t) ? null : t;
  };
  const ownItem = name => {
    if (own[name]) return own[name];
    let m = name.match(/^(.*?)(\+\d+)?$/); let b = m[1].trim(); const plus = m[2] || '';
    const wrap = b.match(/^昇青石【(.*)】$/); if (wrap) b = wrap[1].trim();
    const sm = b.match(/^(.*?)[(（]([^()（）]+)[)）]$/); let ser = null;
    if (sm && (SERIES[sm[2]] || !CJK.test(sm[2]))) { b = sm[1].trim(); ser = SERIES[sm[2]] || sm[2]; }
    const e = baseEn(b); if (!e) return null;
    return `${wrap ? 'Ascension Bluestone: ' : ''}${e}${ser ? ` (${ser})` : ''}${plus}`;
  };
  let ownN = 0;
  for (const e of E.values()) if (CJK.test(e.name)) { const t = ownItem(e.name.trim()); if (t) { e.jpName = e.name; e.name = `${t} (${e.name})`; ownN++; } }
  log('Japan-only names from our own translations', ownN);
  const nameToKey = new Map();
  for (const e of E.values()) {
    const n = e.name.toLowerCase();
    // items win name clashes; a translated name never takes a name over (the wiki writes the original names)
    if (!nameToKey.has(n) || (e.kind === 'item' && !e.jpName)) nameToKey.set(n, e.key);
  }
  log('entities', E.size);

  const det = new Map(); // key -> detail sources/uses
  const D_ = key => {
    if (!det.has(key)) det.set(key, { exchange: [], missions: [], missionTotal: 0, recipes: [], trust: [], rates: [], exchangesFor: [], craftInto: [], awaken: [], awakenTotal: 0 });
    return det.get(key);
  };
  const keyOf = (s, type, id) => (REWARD_KIND[type] ? byRaw[s][REWARD_KIND[type]][String(id)] : null);

  const unitName = (s, id) => D[s].units[id]?.name || D.gl.units[id]?.name || `Unit ${id}`;

  /* ---------- 2. exchange shops ---------- */
  // wiki icons of key items with no item record (summon tickets, NRG restores), fetched by `ffbe-team.mjs icons`
  const keyIcons = await readJson(path.join(CACHE, 'wiki', 'reward-icons.json')).catch(() => ({}));
  // Japan-only names of the same tickets and restores take the English item's picture (the icon is the same in-game)
  const JP_KEY = { 'レア召喚チケット': 'Rare Summon Ticket (3★/4★/5★/NV)', 'セレクト召喚チケット': '5★ Select Summon Ticket',
    '★4・★5・NV召喚チケット': 'Guaranteed Ticket (4★/5★/NV)', '★5 EX召喚チケット': 'EX Ticket (5★)', '★4・★5 EX召喚チケット': 'EX Ticket (4★/5★)',
    'EX召喚チケット': 'EX Ticket (3★/4★/5★)', '★5確率10%召喚チケット': '10% Summon Ticket (5★/NV)', '体力回復薬50': 'NRG Restore 50', '体力回復薬10': 'NRG Restore 10' };
  for (const [jp, en] of Object.entries(JP_KEY)) if (!keyIcons[jp] && keyIcons[en]) keyIcons[jp] = keyIcons[en];
  for (const s of ['gl', 'jp']) {
    for (const [shopKey, entries] of Object.entries(D[s].currency_exchange)) {
      if (s === 'jp' && D.gl.currency_exchange[shopKey]) continue; // Global copy wins
      let cur = /^\d+$/.test(shopKey) ? byRaw[s].item[shopKey] : nameToKey.get(shopKey.toLowerCase());
      if (!cur) {
        // a currency with no item record: give it its own page
        cur = KIND_PREFIX.currency + (s === 'jp' ? 'j' : '') + Buffer.from(shopKey).toString('base64url').slice(0, 40);
        if (!E.has(cur)) E.set(cur, { key: cur, id: shopKey, kind: 'currency', name: own[shopKey] ? `${own[shopKey]} (${shopKey})` : shopKey, jpName: own[shopKey] ? shopKey : undefined, server: s === 'gl' && !CJK.test(shopKey) ? 'GL' : 'JP', raw: {} });
      }
      const ce = E.get(cur);
      ce.isCurrency = true;
      for (const x of entries) {
        // key items (summon tickets, NRG restores, vouchers) have no id table here: match them to their item by name
        const rk = keyOf(s, x.reward_type, x.reward_id) || (x.reward_type === 'KEYITEM' && x.name ? nameToKey.get(x.name.trim().toLowerCase()) || null : null);
        let name = x.name;
        if (!name) {
          if (rk) name = E.get(rk)?.name;
          else if (x.reward_type === 'UNIT') name = unitName(s, x.reward_id);
          else if (x.reward_type === 'VISIONCARD') name = D[s].vision_cards[x.reward_id]?.name || D.gl.vision_cards[x.reward_id]?.name;
          else if (x.reward_type === 'RECIPE') name = `Recipe: ${D[s].recipes[x.reward_id]?.name || x.reward_id}`;
          else if (x.reward_type === 'LAPIS') name = 'Lapis';
        }
        name = name || `${x.reward_type} ${x.reward_id}`;
        // a recipe has no item page of its own: keep the item it crafts ("Valiant II+1" makes equipment 313012600, which
        // the game also names "Valiant II", so a name lookup can't find it), so the shop shows that item's icon and
        // links to it. Units and vision cards keep their id ("Trust Moogle (10% ALL)" is unit 904000105).
        const extra = {};
        if (x.reward_type === 'RECIPE') {
          const made = String((D[s].recipes[x.reward_id] || D.gl.recipes[x.reward_id])?.item || '').split(':');
          const ck = keyOf(s, { 20: 'ITEM', 21: 'EQUIP', 22: 'MATERIA' }[made[0]], made[1]) || keyOf('gl', { 20: 'ITEM', 21: 'EQUIP', 22: 'MATERIA' }[made[0]], made[1]);
          if (ck) extra.crafts = ck;
        } else if (x.reward_type === 'UNIT' || x.reward_type === 'VISIONCARD') { extra.id = String(x.reward_id); if (keyIcons[name]) extra.icon = keyIcons[name]; }
        else if (x.reward_type === 'KEYITEM' && !rk && keyIcons[name]) extra.icon = keyIcons[name]; // its wiki icon (ffbe-team.mjs icons)
        D_(cur).exchangesFor.push({ type: x.reward_type, key: rk || null, name, price: x.price, amount: x.amount, server: s.toUpperCase(), ...extra });
        if (rk) D_(rk).exchange.push({ shop: cur, shopName: ce.name, price: x.price, amount: x.amount, server: s.toUpperCase() });
      }
    }
  }

  /* ---------- 3. quests (clear + mission rewards) ---------- */
  // Japan-only quests are named in Japanese in the datamine: the offline app's English for the same ids (world, area,
  // dungeon, mission and challenge names), where it has them
  const tWorld = eoText('F_TEXT_WORLD_NAME'), tArea = eoText('F_TEXT_AREA_NAME'), tDung = eoText('F_TEXT_DUNGEON_NAME'), tMis = eoText('F_TEXT_MISSION'), tCh = eoText('F_TEXT_CHALLENGE_NAME');
  const chOff = new Map();
  try { for (const l of readFileSync(path.join(CACHE, 'offline', 'text', 'F_CHALLENGE_MST.ndjson'), 'utf8').split('\n')) { if (!l.trim()) continue; const r = JSON.parse(l); if (!chOff.has(r.qo3PECw6)) chOff.set(r.qo3PECw6, []); chOff.get(r.qo3PECw6).push(r.V36ygRYs); } } catch { /* none */ }
  const eng = (jp, en) => (jp && CJK.test(jp) && en && !CJK.test(en) ? en : jp);
  // the offline app's event archive names every Vortex event in English by its area id (= the datamine's subregion id),
  // including the areas its area-name table lacks ("召喚士の進む道" = A Summoner's Path)
  const archiveName = (() => { try { const pin = JSON.parse(readFileSync(path.join(ROOT, 'tools', 'exvius-offline.json'), 'utf8')); return new Map(JSON.parse(readFileSync(path.join(CACHE, 'offline', pin.commit.slice(0, 12), 'source__server__event_archive.json'), 'utf8')).events.map(e => [String(e.area), e.name])); } catch { return new Map(); } })();
  const areaEn = id => tArea.get(String(id)) || archiveName.get(String(id));
  // challenge wording repeats ("クエストをクリア" = "Complete the quest"): learn each Japanese phrase's English from every
  // mission where both are known, and use it where a mission has no English of its own
  const phrase = new Map();
  for (const sv of ['gl', 'jp']) for (const [mid, m] of Object.entries(D[sv].missions)) (m.challenges || []).forEach((c, i) => {
    if (!c?.string || !CJK.test(c.string)) return;
    const e = tCh.get(String(chOff.get(String(mid))?.[i] || ''));
    if (!e || CJK.test(e)) return;
    const counts = phrase.get(c.string) || new Map(); counts.set(e, (counts.get(e) || 0) + 1); phrase.set(c.string, counts);
  });
  const phraseEn = jp => { const c = phrase.get(jp); return c ? [...c].sort((a, b) => b[1] - a[1])[0][0] : null; };
  for (const s of ['gl', 'jp']) {
    const W = D[s].worlds, DG = D[s].dungeons;
    const place = did => {
      const d = DG[did];
      if (!d) return '';
      const w = W[d.world_id];
      const reg = w?.regions?.[d.region_id];
      const sub = reg?.subregions?.[d.subregion_id];
      const rn = eng(reg?.names?.[0], tArea.get(String(d.region_id)) || tWorld.get(String(d.world_id)));
      const sn = eng(sub?.names?.[0], areaEn(d.subregion_id));
      // a dungeon named like its area takes the area's English name
      const dn = eng(d.names?.[0], tDung.get(String(did)) || (d.names?.[0] === sub?.names?.[0] ? areaEn(d.subregion_id) : null));
      return [rn, sub?.names?.[0] !== reg?.names?.[0] ? sn : null, dn].filter(Boolean).filter((x, i, a) => x !== a[i - 1]).join(' › ');
    };
    for (const [mid, m] of Object.entries(D[s].missions)) {
      if (s === 'jp' && D.gl.missions[mid]) continue;
      const add = (rw, how) => {
        if (!Array.isArray(rw)) return;
        const k = keyOf(s, rw[0], rw[1]);
        if (!k) return;
        const d = D_(k);
        d.missionTotal++;
        // a quest named after its area plus a level ("恐怖の不浄王Lv1") takes the area's English name ("… Lv 1")
        const questEn = () => { const dd = DG[m.dungeon_id], sub = dd && W[dd.world_id]?.regions?.[dd.region_id]?.subregions?.[dd.subregion_id]?.names?.[0];
          const area = sub && areaEn(dd.subregion_id); if (!area || CJK.test(area) || !String(m.name).startsWith(sub)) return null;
          const rest = String(m.name).slice(sub.length).trim().replace(/^Lv\.?\s*/i, 'Lv '); return CJK.test(rest) ? null : `${area}${rest ? ` ${rest}` : ''}`; };
        d.missions.push({ quest: eng(m.name, tMis.get(String(mid)) || questEn()), where: place(m.dungeon_id), how, n: rw[2], cost: m.cost ? `${m.cost} ${m.cost_type === 'NRG' ? 'energy' : m.cost_type}` : null, server: s === 'jp' || CJK.test(m.name || '') ? 'JP' : 'GL' });
      };
      (m.rewards || []).forEach(rw => add(rw, 'Clear reward'));
      (m.challenges || []).forEach((c, i) => add(c.reward, `Mission: ${eng(c.string, tCh.get(String(chOff.get(String(mid))?.[i] || '')) || phraseEn(c.string))}`));
    }
  }

  /* ---------- 4. crafting recipes ---------- */
  const resolveTyped = (s, typed) => {
    const id = String(typed).split(':').pop();
    return byRaw[s].item[id] || byRaw[s].equip[id] || byRaw[s].materia[id] || null;
  };
  for (const s of ['gl', 'jp']) {
    for (const [rid, r] of Object.entries(D[s].recipes)) {
      if (s === 'jp' && D.gl.recipes[rid]) continue;
      const out = resolveTyped(s, r.item);
      if (!out) continue;
      const mats = Object.entries(r.mats || {}).map(([t, n]) => { const k = resolveTyped(s, t); return { key: k, name: k ? E.get(k).name : t, n }; });
      const book = byRaw[s].item[rid];
      D_(out).recipes.push({ book: book || null, bookName: book ? E.get(book).name : `Recipe: ${r.name}`, mats, count: r.count, time: r.time, from: r.source ? clean(r.source) : null, server: s.toUpperCase() });
      for (const m of mats) if (m.key) D_(m.key).craftInto.push({ key: out, name: E.get(out).name, n: m.n });
    }
  }

  /* ---------- 5. units: trust rewards + awakening materials ---------- */
  for (const s of ['gl', 'jp']) {
    for (const [uid, u] of Object.entries(D[s].units)) {
      if (s === 'jp' && D.gl.units[uid]) continue;
      for (const [field, label] of [['TMR', 'Trust Master reward'], ['sTMR', 'Super Trust Master reward']]) {
        const t = u[field];
        if (Array.isArray(t)) { const k = keyOf(s, t[0], t[1]); if (k && !D_(k).trust.some(x => x.unit === u.name && x.kind === label)) D_(k).trust.push({ unit: u.name, uid, kind: label, server: s.toUpperCase() }); }
      }
      for (const ent of Object.values(u.entries || {})) {
        // nv_upgrade is a LIST, one step per EX level (as tools/ffbe-units.mjs reads it). Read as one object it gave no
        // materials, so no fragment or Transcension Pearl page named the units that spend it (320 of 419 unit fragments
        // linked nowhere, 2026-12-17). An NV unit's own awakening (NV → NV+) is its `awakening`.
        const steps = [['awakening', ent.awakening], ...(Array.isArray(ent.nv_upgrade) ? ent.nv_upgrade.map((x, i) => [`EX${i + 1}`, x]) : [['NV+', ent.nv_upgrade]])];
        for (const [stage, block] of steps) {
          const mats = block?.materials;
          if (!mats || typeof mats !== 'object') continue;
          const from = /^EX\d/.test(stage) ? `${stage === 'EX1' ? 'NV' : `EX${+stage.slice(2) - 1}`} → ${stage}` : stage === 'NV+' ? 'NV → NV+' : ent.rarity === 7 ? 'NV → NV+' : `${ent.rarity}★ → ${ent.rarity + 1}★`;
          for (const [iid, n] of Object.entries(mats)) {
            const k = byRaw[s].item[iid];
            if (!k) continue;
            const d = D_(k);
            if (d.awaken.some(x => x.uid === uid && x.from === from)) continue; // one unit's forms share their EX steps
            d.awakenTotal++;
            if (d.awaken.length < AWAKEN_CAP) d.awaken.push({ unit: u.name, uid, from, n });
          }
        }
      }
    }
  }

  /* ---------- 6. wiki: how-to-obtain + real % tables ---------- */
  let wikiHits = 0;
  const ways = await readJson(path.join(ROOT, 'tools', 'item-ways.json')); // by hand: vault keys and items the wiki names only on another page
  for (const e of E.values()) {
    if (e.server !== 'GL') continue;
    const title = wikiTitles(e.name).find(t => wikiPagesMap[t]), wt = wikiPagesMap[title], key = e.name.match(/^(\w+ Key) #?(\d+)$/), at = key && ways.keys[key[1]]?.at[key[2]];
    if (at) { D_(e.key).wiki = [{ group: 'Found at', lines: [at[0]] }, { group: `Opens strongbox ${key[2]} in ${ways.keys[key[1]].vault}`, lines: [at[1]] }]; wikiHits++; continue; }
    if (ways.items[e.name]) { D_(e.key).wiki = ways.items[e.name]; wikiHits++; continue; }
    if (!wt) continue;
    if (title !== e.name) e.wikiPage = title;
    let groups = parseDataModule(wt) || parseObtain(wt);
    // gear pages keep a gift under their data block: "* Event and promotion.", "''Other'' :* Daily Login Reward bonus"
    if (!groups?.length) { const lines = [...(wt.split('</onlyinclude>')[1] || '').split(/\n==/)[0].matchAll(/^:?\*+\s*(.+)$/gm)].map(m => clean(m[1])).filter(t => /event and promotion|login|bundle|gift|purchase/i.test(t)); if (lines.length) groups = [{ group: 'Other', lines }]; }
    if (groups && groups.length) { D_(e.key).wiki = groups; wikiHits++; }
    // "== Usage ==": what a ticket is for ("Can be exchanged for a guaranteed 3★ or above rare summon")
    const us = wt.match(/==\s*Usage\s*==([\s\S]*?)(?=\n==[^=]|\[\[Category:|$)/i);
    if (us) { const lines = us[1].split('\n').map(l => clean(l.replace(/^[:*\s]+/, ''))).filter(t => t && !/^none\.?$/i.test(t)); if (lines.length) D_(e.key).usage = lines.slice(0, 6); }
    const icon = wt.match(/\[\[File:(Icon-[^|\]\n]+?\.(?:png|jpg|gif|webp))/i);
    if (icon) e.wikiIcon = icon[1];
    const desc = wt.match(/\n\|desc\s*=\s*([^\n]{20,})/) || wt.match(/<\/div>\s*\n+([^\n{|=[<][^\n]{20,})/);
    if (desc) e.wikiDesc = clean(desc[1]);
  }
  let rateRows = 0;
  for (const [title, wt] of Object.entries(wikiEvents)) {
    for (const r of parseRateTables(title, wt, nameToKey)) {
      const d = D_(r.key);
      if (d.rates.length < 80) d.rates.push(r);
      rateRows++;
    }
  }
  log('wiki how-to-obtain pages', wikiHits, '· rate-table rows', rateRows);

  /* ---------- 6b. events (Global + Japan) and the items they gave ---------- */
  const evJp = await readJson(path.join(CACHE, 'wiki', 'events-jp.json')).catch(() => ({}));
  const schedWt = (await readJson(path.join(CACHE, 'wiki', 'update-schedule.json')).catch(() => ({})))['Update Schedule'] || '';
  const schedule = parseSchedule(fixDays(schedWt).text);
  const bannerFiles = await readJson(path.join(CACHE, 'banners.json')).catch(() => ({}));
  const EV = new Map();
  for (const [title, wt] of [...Object.entries(wikiEvents), ...Object.entries(evJp)]) {
    const key = eventKey(title);
    if (EV.has(key)) continue;
    const jpPage = /\/JP$/.test(title);
    const base = title.replace(/\/JP$/, '');
    const per = parsePeriod(wt);
    const sched = schedule.filter(s => s.title === title || s.title === base || (!jpPage && s.title === `${base}/JP`));
    const servers = new Set(jpPage ? ['JP'] : ['GL']);
    for (const s of sched) if (!jpPage || s.server === 'JP') servers.add(s.server);
    const glDate = sched.find(s => s.server === 'GL')?.date, jpDate = sched.find(s => s.server === 'JP')?.date;
    const sections = parseEventItems(wt, nameToKey);
    EV.set(key, {
      key, title: base, wikiTitle: title, server: jpPage ? 'JP' : 'GL', servers: [...servers].sort(),
      type: field(wt, 'Type') || sched[0]?.kind || null, origin: field(wt, 'Origin'), related: field(wt, 'Related Event'),
      start: per.start || (jpPage ? jpDate : glDate) || null, end: per.end || null,
      dates: { GL: glDate || null, JP: jpDate || null },
      banner: bannerFiles[key] ? `assets/banners/${bannerFiles[key]}` : null,
      sections, url: `https://exvius.fandom.com/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
    });
  }
  // item -> events, and shop currency -> event
  const shopEvent = {};
  for (const ev of EV.values()) {
    const seen = new Set();
    for (const sec of ev.sections) for (const r of sec.rows) {
      const id = `${r.key}|${sec.kind}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const d = D_(r.key);
      (d.events ??= []).push({ ev: ev.key, title: ev.title, server: ev.server, start: ev.start, banner: ev.banner, kind: sec.kind, n: r.n, pct: r.pct, ctx: r.ctx, sec: sec.name, price: r.price });
    }
  }
  // currency -> [[event, rows priced in it]]
  const priceUse = new Map();
  for (const ev of EV.values()) {
    const cnt = {};
    for (const sec of ev.sections) for (const r of sec.rows) if (r.price?.key) cnt[r.price.key] = (cnt[r.price.key] || 0) + 1;
    for (const [k, c] of Object.entries(cnt)) { if (!priceUse.has(k)) priceUse.set(k, []); priceUse.get(k).push([ev, c]); }
  }
  for (const e of E.values()) {
    if (!e.isCurrency && !priceUse.has(e.key)) continue;
    // the event whose title the currency carries ("<Event> Certificate"), else one that lists it in a shop section
    let best = null;
    for (const ev of EV.values()) if (ev.title.length > 6 && e.name.toLowerCase().includes(ev.title.toLowerCase()) && (!best || ev.title.length > best.title.length)) best = ev;
    // only an event-specific currency (priced in at most 2 events) belongs to an event; Star Quartz etc. don't
    const uses = priceUse.get(e.key) || [];
    if (!best && uses.length && uses.length <= 2) best = uses.sort((a, b) => b[1] - a[1])[0][0];
    if (best) shopEvent[e.key] = best.key;
  }
  log('events', EV.size, '· schedule rows', schedule.length, '· shops linked to events', Object.keys(shopEvent).length);

  /* ---------- 7. curated overlays ---------- */
  const curatedDir = path.join(DATA, 'curated');
  const curated = {};
  if (await exists(curatedDir)) for (const f of await fs.readdir(curatedDir)) {
    const c = await readJson(path.join(curatedDir, f));
    const k = nameToKey.get(c.name.toLowerCase());
    if (k) curated[k] = c;
  }

  /* ---------- 8. write ---------- */
  const outDir = path.join(DATA, 'items');
  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(outDir, { recursive: true });
  const rows = {};
  const iconFor = e => (iconMap[e.key] ? `assets/icons/${iconMap[e.key]}` : null);
  let n = 0;
  // An equipment or materia line says only "Grant 'X' passive": spell out what X does from the skill tables. Effect
  // codes the datamine never worded fall back to the wiki's wording of a skill with that name (its unit pages).
  const { wikiUnitPage } = await import('./ffbe-units.mjs');
  const wikiAbility = new Map();
  const unitPages = { ...((await readJson(path.join(CACHE, 'wiki', 'units.json')).catch(() => ({}))).jp || {}), ...(await readJson(path.join(CACHE, 'wiki', 'unit-pages.json')).catch(() => ({}))) };
  for (const wt of Object.values(unitPages)) if (typeof wt === 'string') for (const [k, v] of wikiUnitPage(wt).abilities) if (!wikiAbility.has(k)) wikiAbility.set(k, v);
  const known = x => typeof x === 'string' && !/^(?:Unknown |Error:|Dummy entry$)/i.test(x);
  const { tidy, hitOf } = await import('./skill-text.mjs');
  const grantStats = { items: 0, skills: 0, wiki: 0, empty: 0 };
  // ability name -> effect lines of the record that does something (not another "Unlock …" line), per server
  const abilityIdx = { gl: null, jp: null };
  const abilityByName = (name, order) => {
    for (const s of order) {
      if (!abilityIdx[s]) {
        abilityIdx[s] = new Map();
        for (const r of Object.values(D[s].skills_ability)) {
          const fx = (r.effects || []).flat().filter(known).map(tidy);
          if (fx.length && !fx.every(x => /^Unlock /.test(x)) && !abilityIdx[s].has(r.name)) abilityIdx[s].set(r.name, fx);
        }
      }
      if (abilityIdx[s].has(name)) return abilityIdx[s].get(name);
    }
    return null;
  };
  // who a granted skill works for (2026-12-18; one piece in six has one, e.g. "only FFXV units"): "u:<unit id>|...", "g:1" / "g:2" a gender,
  // "r:<rule>|..." a rule of the game's table (data/party-rules.json items). The same form as gear.json's
  const reqOf = r => { if (!r) return undefined; const v = [].concat(r[1]).join('|'); return r[0] === 'UNIT_ID' ? `u:${v}` : r[0] === 'SEX' ? `g:${v}` : `r:${v}`; };
  const grantsOf = (v, server) => {
    const order = server === 'JP' ? ['jp', 'gl'] : ['gl', 'jp'];
    const out = [];
    for (const id of v.skills || []) {
      let rec = null, type = null;
      for (const s of order) {
        const t = D[s];
        rec = t.skills_passive[id] || t.skills_ability[id] || t.skills_magic[id] || null;
        if (rec) { type = t.skills_passive[id] ? 'Passive' : t.skills_magic[id] ? 'Magic' : 'Ability'; break; }
      }
      if (!rec) continue;
      let effects = (rec.effects || []).flat().filter(known).map(tidy), from;
      // a cooldown ability's record says only "Unlock X on turn 1 [5 turns CD]": X's own record holds what it does
      const unlock = effects.map(x => x.match(/^Unlock (.+?) on turn \d+/)).find(Boolean);
      if (unlock) {
        const inner = abilityByName(unlock[1], order);
        if (inner) effects = [...effects, ...inner];
      }
      if (!effects.length && wikiAbility.has(rec.name)) { effects = wikiAbility.get(rec.name); from = 'wiki'; grantStats.wiki++; }
      if (!effects.length) grantStats.empty++;
      out.push({ name: rec.name, type, mp: rec.cost?.MP || null, ...hitOf(rec), effects: effects.slice(0, 12), ...(from ? { from } : {}), ...(rec.requirements ? { req: reqOf(rec.requirements) } : {}) });
      grantStats.skills++;
    }
    if (out.length) grantStats.items++;
    return out;
  };
  for (const e of E.values()) {
    const v = e.raw || {};
    const d = det.get(e.key) || D_(e.key);
    let category, type;
    if (e.kind === 'item') { category = itemCategory(v, e.isCurrency); type = v.type === 'Item' ? 'Material' : v.type; }
    else if (e.kind === 'equip') { category = v.slot === 'Weapon' ? 'Weapon' : v.slot === 'Accessory' ? 'Accessory' : 'Armor'; type = v.type; }
    else if (e.kind === 'materia') { category = 'Materia'; type = v.unique ? 'Unique materia' : 'Materia'; }
    else { category = 'Coin & token'; type = 'Exchange currency'; }
    if (e.isCurrency && e.kind === 'item' && category !== 'Summon ticket') category = 'Coin & token';
    const flags = [
      d.exchange.length && 'x', e.isCurrency && 'c', d.rates.length && 'r', d.missionTotal && 'q',
      d.wiki && 'w', d.recipes.length && 'k', d.trust.length && 't', d.events?.length && 'v',
    ].filter(Boolean).join('');
    const icon = iconFor(e);
    rows[e.key] = [e.name, e.kind, category, type || '', icon, e.server, v.rarity || 0, flags];

    const s = v.strings || {};
    const desc = (s.desc_long && s.desc_long[0]) || (s.desc_short && s.desc_short[0]) || e.wikiDesc || null;
    const out = {
      key: e.key, id: e.id, kind: e.kind, name: e.name, jpName: e.jpName || undefined, server: e.server, category, type, icon, desc,
      nameJp: e.jpRaw && e.jpRaw.name !== e.name ? e.jpRaw.name : null,
      // "Unknown skill (0)" is the datamine's placeholder for an empty slot: not an effect
      effects: Array.isArray(v.effects) ? v.effects.flat().filter(x => typeof x === 'string' && !/^Unknown skill/i.test(x)) : null,
      grants: e.kind === 'equip' || e.kind === 'materia' ? grantsOf(v, e.server) : null,
      priceSell: v.price_sell || null,
      stack: v.stack_size || null,
      equip: e.kind === 'equip' ? { slot: v.slot, type: v.type, rarity: v.rarity, twoHanded: v.is_twohanded, stats: v.stats, variance: v.dmg_variance, accuracy: v.accuracy, requirements: v.requirements } : null,
      materia: e.kind === 'materia' ? { unique: v.unique, requirements: v.requirements } : null,
      get: {
        exchange: d.exchange.map(x => ({ ...x, server: x.server === 'JP' || CJK.test(x.shopName) ? 'JP' : 'GL' })),
        missions: [...d.missions].sort((a, b) => (a.server === b.server ? 0 : a.server === 'GL' ? -1 : 1)).slice(0, MISSION_CAP), missionTotal: d.missionTotal,
        missionTotalGl: d.missions.filter(m => m.server === 'GL').length,
        recipes: d.recipes, trust: d.trust,
        rates: d.rates,
        wiki: d.wiki || null,
        events: (d.events || []).sort((a, b) => (b.start || '').localeCompare(a.start || '')).slice(0, 120), eventTotal: (d.events || []).length,
        shopEvent: shopEvent[e.key] || null,
      },
      usage: d.usage || undefined,
      use: { exchangesFor: d.exchangesFor.map(x => ({ ...x, server: x.server === 'JP' || CJK.test(x.name) ? 'JP' : 'GL' })), craftInto: d.craftInto.slice(0, 150), craftTotal: d.craftInto.length, awaken: d.awaken, awakenTotal: d.awakenTotal },
      curated: curated[e.key] || null,
      sources: [
        { label: e.server === 'GL' ? 'aEnigmatic/ffbe (Global datamine, MIT)' : 'aEnigmatic/ffbe-jp (Japan datamine, MIT)', url: e.server === 'GL' ? 'https://github.com/aEnigmatic/ffbe' : 'https://github.com/aEnigmatic/ffbe-jp' },
        ...(d.wiki || d.rates.length ? [{ label: `FFBE Wiki: ${e.wikiPage || (ways.items[e.name] ? 'Actraiser Renaissance Special Quests' : /^\w+ Key #?\d+$/.test(e.name) ? 'Vault' : e.name)}`, url: `https://exvius.fandom.com/wiki/${encodeURIComponent((e.wikiPage || (ways.items[e.name] ? 'Actraiser Renaissance Special Quests' : /^\w+ Key #?\d+$/.test(e.name) ? 'Vault' : e.name)).replace(/ /g, '_'))}` }] : []),
      ],
    };
    await fs.writeFile(path.join(outDir, `${e.key}.json`), JSON.stringify(out));
    if (++n % 2000 === 0) log('written', n);
  }
  log(`granted skills: ${grantStats.skills} on ${grantStats.items} items, ${grantStats.wiki} worded from the wiki, ${grantStats.empty} with no text anywhere`);
  await writeJson(path.join(DATA, 'items.json'), {
    fields: ['name', 'kind', 'category', 'type', 'icon', 'server', 'rarity', 'flags'],
    rows,
  });
  // event pages list what each event gave, from the hand-written overlays
  const evRefs = {};
  for (const [k, c] of Object.entries(curated)) for (const g of c.howToGet || []) {
    if (!g.event) continue;
    (evRefs[g.event] ??= []).push({ key: k, name: E.get(k).name, icon: rows[k][4], event: g.event, method: g.method, amount: g.amount, times: g.times, text: g.text });
  }
  await writeJson(path.join(DATA, 'event-refs.json'), evRefs);

  // events: index + one file per event (rows carry the item's name and icon so the page needs no extra lookups)
  const evDir = path.join(DATA, 'events');
  await fs.rm(evDir, { recursive: true, force: true });
  await fs.mkdir(evDir, { recursive: true });
  const shopsOf = {};
  for (const [cur, ek] of Object.entries(shopEvent)) (shopsOf[ek] ??= []).push(cur);
  const evRows = {};
  for (const ev of EV.values()) {
    const nItems = new Set(ev.sections.flatMap(s => s.rows.map(r => r.key))).size;
    const kinds = [...new Set(ev.sections.map(s => s.kind))].join(',');
    evRows[ev.key] = [ev.title, ev.server, ev.type || '', ev.start || '', ev.end || '', ev.banner, nItems, kinds, ev.servers.join(',')];
    const out = { ...ev, shops: (shopsOf[ev.key] || []).map(k => ({ key: k, name: E.get(k).name, icon: rows[k][4] })),
      sections: ev.sections.map(sec => ({ ...sec, rows: sec.rows.map(r => ({ ...r, name: E.get(r.key).name, icon: rows[r.key][4], server: rows[r.key][5] })) })) };
    await fs.writeFile(path.join(evDir, `${ev.key}.json`), JSON.stringify(out));
  }
  await writeJson(path.join(DATA, 'events-index.json'), { fields: ['title', 'server', 'type', 'start', 'end', 'banner', 'items', 'kinds', 'servers'], rows: evRows });

  // shops: every exchange currency, with its offers count and linked event
  const shopRows = {};
  for (const e of E.values()) {
    if (!e.isCurrency) continue;
    const d = det.get(e.key);
    const offers = d.exchangesFor.length;
    const types = [...new Set(d.exchangesFor.map(x => x.type))].join(',');
    const ev = shopEvent[e.key] ? EV.get(shopEvent[e.key]) : null;
    shopRows[e.key] = [e.name, rows[e.key][4], rows[e.key][5], offers, types, ev ? ev.key : null, ev ? ev.banner : null, ev ? ev.start : null, rows[e.key][2]];
  }
  await writeJson(path.join(DATA, 'shops.json'), { fields: ['name', 'icon', 'server', 'offers', 'types', 'event', 'banner', 'start', 'category'], rows: shopRows });

  // old hand-written event ids (cow-evil-deity, ...) -> wiki event keys
  const curatedEvents = await readJson(path.join(DATA, 'events.json')).catch(() => ({}));
  const alias = {};
  for (const [id, ce] of Object.entries(curatedEvents)) {
    const t = ce.url && decodeURIComponent(ce.url.split('/wiki/')[1] || '').replace(/_/g, ' ');
    const k = t && eventKey(t);
    if (k && EV.has(k)) alias[id] = k;
  }
  await writeJson(path.join(DATA, 'event-alias.json'), alias);
  log('events written', EV.size, '· shops', Object.keys(shopRows).length, '· aliases', Object.keys(alias).length);
  // unit pages link their awakening materials by name -> key
  const unitDir = path.join(DATA, 'units');
  for (const f of await fs.readdir(unitDir).catch(() => [])) {
    const p = path.join(unitDir, f);
    const u = await readJson(p);
    let changed = false;
    for (const step of u.awakening || []) for (const n of step.needs || []) {
      const k = nameToKey.get((n.name || E.get(n.item)?.name || '').toLowerCase());
      if (k && n.item !== k) { n.item = k; delete n.name; delete n.icon; changed = true; }
    }
    if (changed) await fs.writeFile(p, JSON.stringify(u, null, 2) + '\n');
  }
  log('done', n, 'entries');
}

/* ============================== icons ============================== */
async function cmdIcons() {
  const dm = f => readJson(path.join(CACHE, 'datamine', 'gl', `${f}.json`));
  const pages = await readJson(path.join(CACHE, 'wiki', 'pages.json')).catch(() => ({}));
  const want = new Map(); // key -> [candidate file titles]
  for (const [file, kind] of [['items', 'item'], ['equipment', 'equip'], ['materia', 'materia']]) {
    for (const [id, v] of Object.entries(await dm(file))) {
      if (!v?.name || CJK.test(v.name)) continue;
      const c = [];
      const wt = pages[v.name];
      const m = wt && wt.match(/\[\[File:(Icon-[^|\]\n]+?\.(?:png|jpg|gif|webp))/i);
      if (m) c.push(`File:${m[1]}`);
      c.push(`File:Icon-${v.name}.png`);
      if (v.icon) c.push(`File:${v.icon.replace(/_/g, ' ').replace(/^./, x => x.toUpperCase())}`);
      want.set(KIND_PREFIX[kind] + id, c);
    }
  }
  const titles = [...new Set([...want.values()].flat())].filter(t => !/[[\]{}|#<>]/.test(t.slice(5)));
  const url = {};
  for (let i = 0; i < titles.length; i += 50) {
    const q = new URLSearchParams({ action: 'query', prop: 'imageinfo', iiprop: 'url', format: 'json', titles: titles.slice(i, i + 50).join('|') });
    const j = await get(`${WIKI}?${q}`);
    const norm = {};
    for (const n of j.query?.normalized || []) norm[n.to] = n.from;
    for (const p of Object.values(j.query?.pages || {})) if (p.imageinfo) { url[p.title] = p.imageinfo[0].url; if (norm[p.title]) url[norm[p.title]] = p.imageinfo[0].url; }
    if ((i / 50) % 20 === 0) log('icon urls', `${Math.min(i + 50, titles.length)}/${titles.length}`);
    await sleep(300);
  }
  const dir = path.join(GAME, 'assets', 'icons');
  await fs.mkdir(dir, { recursive: true });
  const prev = await readJson(path.join(CACHE, 'icon-files.json')).catch(() => ({})); // url -> saved file name
  const users = new Map(); // url -> [keys]; many entries share one icon
  for (const [key, cands] of want) {
    const u = cands.map(c => url[c]).find(Boolean);
    if (u) users.set(u, [...(users.get(u) || []), key]);
  }
  const jobs = [...users.keys()].filter(u => !prev[u]);
  log('icons to download', jobs.length, 'new of', users.size, 'distinct icons for', want.size, 'entries');
  let done = 0, failed = 0;
  const worker = async () => {
    while (jobs.length) {
      const u = jobs.shift();
      try {
        const buf = await get(u, { json: false });
        // name the file by its real format: Fandom serves WebP or PNG for the same URL
        const ext = buf.slice(0, 4).toString('hex') === '89504e47' ? 'png' : buf.slice(8, 12).toString() === 'WEBP' ? 'webp' : buf.slice(0, 3).toString('hex') === 'ffd8ff' ? 'jpg' : buf.slice(0, 3).toString() === 'GIF' ? 'gif' : null;
        if (!ext) throw new Error('not an image');
        const name = `${users.get(u)[0]}.${ext}`;
        await fs.writeFile(path.join(dir, name), buf);
        prev[u] = name;
        done++;
      } catch { failed++; }
      if ((done + failed) % 500 === 0) { log('icons', done, 'ok', failed, 'failed'); await writeJson(path.join(CACHE, 'icon-files.json'), prev); }
      await sleep(120);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  await writeJson(path.join(CACHE, 'icon-files.json'), prev);
  const map = {};
  for (const [u, keys] of users) if (prev[u]) for (const k of keys) map[k] = prev[u];
  await writeJson(path.join(CACHE, 'icons.json'), map);
  log('icons done', done, 'failed', failed);
}

export { parseEventItems, parseSchedule, parsePeriod, tableRows, clean };
const isMain = Boolean(process.argv[1]) && path.basename(process.argv[1]) === 'ffbe-items.mjs';
const cmd = isMain ? process.argv[2] : null;
const run = { fetch: cmdFetch, wiki: cmdWiki, events: cmdEvents, banners: cmdBanners, build: cmdBuild, icons: cmdIcons }[cmd];
if (isMain && !run) { console.error('usage: node tools/ffbe-items.mjs fetch|wiki|events|banners|icons|build'); process.exit(1); }
if (run) run().catch(e => { console.error(e); process.exit(1); });
