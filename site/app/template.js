// template.js: what a record of every kind looks like. One place, used twice:
//   - the app: load() passes every record through fill(), so a page always finds every field. A new event, unit or summon
//     that lacks something shows an empty spot at worst, never "This page failed to load"
//   - the tools: tools/check.mjs compares every record with it after a build, and says what a new one still lacks
// (owner, 2026-12-12: "make sure each page has a template so that new events, units, summons are unified and simple to add")
//
// A field: 'type' or 'type|null' (str, num, bool, arr, obj, any; pair = two numbers, at level 1 and at the top), with in front:
//   !  must be there and not empty: the page makes no sense without it (a name)
//   ?  wanted: the page works, but looks unfinished (a picture). check.mjs lists these for new records, with what to do
//   *  only some records have it: never filled in, never reported
// of: what each entry of a list looks like. within: what an object holds ('get', or 'forms.resist' inside a list's entries).
// Adding a field to a page: add it here first.
const named = { id: '!str', name: '!str' };
const PAIRS = { HP: 'pair', MP: 'pair', ATK: 'pair', DEF: 'pair', MAG: 'pair', SPR: 'pair' };
const RES = { element: 'any', status: 'any' };
export const TEMPLATES = {
  unit: {
    label: 'unit', page: r => `unit/${r.id}`, files: /^data\/(?:offline\/)?units\/[^/]+\.json$/,
    fields: { ...named, generated: 'bool', nameJp: 'str|null', server: '?str', rarity: '!str', maxRarity: '!str', roles: '?arr', origin: '?str', job: 'str|null', gender: '?str',
      acquisition: 'str|null', limited: 'bool', chain: 'arr', number: 'num|null', icon: '?str|null', sprite: '?str|null', anim: '?str|null', released: 'obj', stats: '?arr', pots: 'obj', attackHits: 'obj|null',
      resist: 'obj', equip: 'arr', leader: 'obj|null', shiftOf: 'str|null', shift: 'str|null', lb: 'obj|null', skills: '?arr', forms: '!arr', lbs: 'obj', enhancements: 'arr', latent: 'arr', trust: 'arr',
      awaken: 'arr', banners: 'arr', shops: 'arr', related: 'arr', sources: '?arr', wikiRoles: 'arr', roleSources: 'arr', kit: '?obj|null', cats: 'arr', only: '*str', race: '?str', bioFrom: '*str', magicLevels: '*obj', from: '*arr', ways: '*arr' },
    of: {
      ways: { kind: '!str', season: 'num|null', path: 'arr', quest: 'str|null', id: 'str|null', then: 'str|null', event: 'str|null', key: 'str|null', mission: 'str|null', notes: 'arr' },
      forms: { id: '!str', label: '!str', rarity: 'num', still: '?str|null', anim: '?str|null', stillFoot: 'num', animFoot: 'num|null', idle: '?str|null', idleFoot: 'num|null', battle: '?str|null', battleFoot: 'num|null',
        x: '*obj', idleX: '*num', animX: '*num', battleX: '*num', stillX: '*num', stats: '?obj|null', pots: 'obj|null', lbId: 'any|null', lbAlt: '*arr', lbEls: '*arr', leader: 'str|null', slots: 'num|null', hits: 'num|null', resist: 'obj', ex: 'arr', bio: '*str', bioJa: '*str' },
      skills: { name: '!str', type: 'str', rarity: 'any|null', level: 'num|null', mp: 'num|null', atk: '*str', school: '*str', el: '*arr', ic: '*str', effects: 'arr', from: '*str' },
      enhancements: { skill: '!str', steps: 'arr', id: '*str', type: '*str', was: '*arr' },
      awaken: { to: '!str', from: 'str', gil: 'num', needs: 'arr', gives: '*arr', rewards: '*arr' },
      trust: { key: 'str|null', name: '!str', icon: '?str|null', kind: 'str' },
      latent: { name: '!str', ic: '*str', effects: 'arr', ep: 'num|null', gil: 'num|null' },
      banners: { key: '!str', server: 'str', date: 'str', until: 'str|null', others: 'num', nvs: 'any|null' },
      shops: { shop: 'str|null', shopName: 'str', icon: 'str|null', price: 'num', server: 'str' },
      roleSources: { tag: '!str', from: 'str', level: '*num' },
      sources: { label: '!str', url: 'str', read: '*str' },
    },
    within: { released: { GL: 'str|null', JP: 'str|null' }, resist: RES, 'forms.resist': RES, 'forms.stats': PAIRS, lb: { name: 'str', atk: '*str', school: '*str', el: '*arr', min: 'arr', max: 'arr', hits: 'num|null' }, leader: { name: 'str', effects: 'arr', from: '*str' },
      kit: { magic: 'obj', elements: 'arr', imbue: 'arr', imperil: 'arr', killers: 'arr', traits: 'arr' }, attackHits: { count: 'num', frames: 'arr|null' } },
  },
  item: {
    label: 'item', page: r => `item/${r.key}`, files: /^data\/items\/[^/]+\.json$/,
    fields: { key: '!str', id: 'str', kind: '!str', name: '!str', server: 'str', category: '?str', type: 'str', icon: '?str|null', desc: 'str|null', nameJp: 'str|null', effects: 'arr|null', grants: 'arr|null', priceSell: 'num|null',
      stack: 'num|null', equip: 'obj|null', materia: 'obj|null', get: 'obj', use: 'obj', curated: 'obj|null', sources: 'arr', jpName: '*str', usage: '*arr' },
    of: { grants: { name: '!str', type: 'str', mp: 'num|null', atk: '*str', school: '*str', el: '*arr', ic: '*str', effects: 'arr', req: '*str' }, sources: { label: '!str', url: 'str', read: '*str' } },
    within: { get: { exchange: 'arr', missions: 'arr', missionTotal: 'num', missionTotalGl: 'num', recipes: 'arr', trust: 'arr', rates: 'arr', wiki: 'arr|null', events: 'arr', eventTotal: 'num', shopEvent: 'str|null', convert: '*arr', ex: '*arr' }, use: { exchangesFor: 'arr', craftInto: 'arr', craftTotal: 'num', awaken: 'arr', awakenTotal: 'num' } },
  },
  eoItem: {
    label: 'Exvius Offline item', page: r => `item/eo-${r.key.replace(/^eo-/, '')}`, side: 'offline', files: /^data\/offline\/items\/[^/]+\.json$/,
    fields: { key: '!str', id: 'str', kind: '!str', name: '!str', offlineOnly: 'bool', icon: '?str|null', desc: 'str|null', descLong: 'str|null', get: 'obj', use: 'obj' },
    within: { get: { events: 'arr', shops: 'arr', banners: 'arr', units: 'arr' }, use: { shops: 'arr', banners: 'arr' } },
  },
  event: {
    label: 'event', page: r => `event/${r.key}`, files: /^data\/events\/[^/]+\.json$/,
    fields: { key: '!str', title: '!str', wikiTitle: 'str', server: 'str', servers: 'arr', type: 'str|null', origin: 'str|null', related: 'str|null', start: '?str|null', end: 'str|null', dates: 'obj', banner: '?str|null', sections: 'arr', url: 'str', shops: 'arr' },
    of: { sections: { name: 'str', kind: '!str', rows: 'arr' }, shops: { key: '!str', name: '!str', icon: 'str|null' } },
    within: { dates: { GL: 'str|null', JP: 'str|null' } },
  },
  battles: {
    label: 'battle page', files: /^data\/battles\/[^/]+\.json$/, fields: { battles: 'arr', strategy: 'arr', teams: 'arr' },
    of: { battles: { label: 'str', name: 'str|null', tier: 'str|null', level: 'str|null', diff: 'num|null', energy: 'num|null', waves: 'num|null', gil: 'num|null', exp: 'num|null', rank: 'num|null', boss: 'str|null', clear: 'arr', missions: 'arr' } },
  },
  fights: {
    label: 'Official event fights', page: r => `event/${r.key}`, side: 'official', files: /^data\/fights\/[^/]+\.json$/, grouped: true, fields: { key: '!str', battles: '!arr', monsters: '!arr', rewards: 'arr' },
    of: { battles: { id: 'str', name: 'str|null', at: 'num|null', foes: '!arr', loot: 'arr', only: '*bool' } },
  },
  teamEvent: {
    label: 'Team Builder event', page: r => `team?ev=${r.key}`, files: /^data\/team-events\/[^/]+\.json$/,
    fields: { key: '!str', title: '!str', wiki: 'str', groups: 'arr', bonus: 'arr' },
    of: { groups: { label: 'str', bosses: 'arr', needs: 'arr', rule: '*str', solo: '*num' }, bonus: { name: '!str', pct: 'num', ids: 'arr', nv: '*bool' } },
  },
  eoEvent: {
    label: 'Exvius Offline event', page: r => `event/eo-${r.area}`, side: 'offline', files: /^data\/offline\/events\/[^/]+\.json$/,
    fields: { area: '!str', name: '!str', battles: 'arr', raid: 'obj|null', monsters: '*arr', rewards: '*arr' },
    of: { battles: { id: 'str', name: 'str|null', diff: 'num|null', energy: 'num|null', waves: 'num|null', gil: 'num|null', exp: 'num|null', challenges: 'arr', bosses: 'arr', foes: '*arr', loot: '*arr', tips: '*any' } },
  },
  enemy: {
    label: 'Bestiary page', page: r => `enemy/${r.id}`, side: 'offline', files: /^data\/bestiary\/[^/]+\.json$/, grouped: true,
    fields: { ...named, nameJp: 'str|null', also: 'arr', own: '*bool', races: 'arr', desc: 'str|null', boss: 'bool', lv: 'any|null', hp: 'any|null', res: 'obj', resVaries: 'bool', immune: 'arr', pic: 'bool', idle: 'arr|null', drops: 'arr', at: 'arr' },
    of: { drops: { k: '!str', id: 'str|null', name: '!str', icon: 'str|null', how: 'str', n: 'any', pct: 'any', o: 'num', places: 'num' } },
  },
  summon: {
    label: 'summon', page: r => `banner/${r.key}`, files: /^data\/summons\/[^/]+\.json$/,
    fields: { key: '!str', name: '!str', nameInferred: 'bool', server: '!str', date: '!str', until: 'str|null', art: 'str|null', featured: '?arr', alongside: 'arr', curated: 'bool' },
    of: { featured: { uid: 'str|null', name: '!str', rarity: 'str', maxRarity: 'str', role: 'str', icon: 'str|null', sprite: 'str|null', limited: 'bool' }, alongside: { uid: 'str|null', name: '!str', icon: 'str|null' } },
  },
  eoSummon: {
    label: 'Exvius Offline summon', page: r => `banner/eo-${r.id}`, side: 'offline', files: /^data\/offline\/banners\/[^/]+\.json$/,
    fields: { ...named, tab: '!str', groups: 'arr', release: '?str|null', art: '?str|null', costs: '!arr', steps: 'arr', dailyLimit: 'num|null', weeklyLimit: 'num|null', purchaseLimit: 'num|null', lapLimit: 'num|null',
      rateNotice: 'any|null', notes: 'str|null', provenance: 'any|null', source: 'str|null', approx: 'bool', mixed: 'bool', featured: 'arr', pool: '?arr', free: '*any', inside: '*any', parts: '*any' },
    of: { costs: { label: '!str', draws: 'num', bonus: '*any', guarantee: '*any' }, steps: { step: 'num', label: '!str', draws: 'num', guarantee: 'any|null', bonus: '*any' }, pool: { t: '!str', uid: '*str', name: 'str|null', icon: 'str|null', rarity: '*num', count: 'num', chance: 'num', key: '*any' } },
  },
  eoShop: {
    label: 'Exvius Offline shop', page: r => `shop/eo-${r.slug}`, side: 'offline', files: /^data\/offline\/shops\/[^/]+\.json$/,
    fields: { slug: '!str', name: '!str', currency: 'obj', resetMonths: 'num|null', products: '?arr' },
    of: { products: { k: '!str', id: '*str', name: '!str', icon: 'str|null', n: 'num', price: 'num', limit: 'num|null' } },
    within: { currency: { k: 'str', id: 'str|null', name: 'str', icon: '*str', n: 'num' } },
  },
  visionCard: {
    label: 'vision card', page: r => `vc/${r.id}`, files: /^data\/visioncards\/[^/]+\.json$/,
    fields: { ...named, nameJp: 'str|null', server: 'str', icon: '?str|null', desc: 'str|null', music: 'any|null', maxLevel: 'num', acquisition: 'str|null', units: 'arr', stats: '?arr', skills: 'arr', how: 'arr', get: 'arr', sources: 'arr', jpName: '*str', descJp: '*str', descOwn: '*bool' },
    of: { stats: { k: '!str', min: 'num', max: 'num' }, skills: { level: 'num', name: 'str', effects: 'arr' }, sources: { label: '!str', url: 'str', read: '*str' } },
  },
  esper: {
    label: 'esper', page: r => `esper/${r.id}`, files: /^data\/espers\/[^/]+\.json$/,
    fields: { ...named, nameJp: 'str|null', server: 'str', thumb: '?str|null', magicite: 'obj', role: 'str|null', primary: 'str|null', growth: 'str|null', location: 'str|null', ranks: '!arr', board: 'arr', boardSp: 'num', totals: 'obj', lore: 'str|null', guide: 'obj|null', how: 'arr', sources: 'arr' },
    within: { totals: { stats: 'obj', resist: 'obj' }, 'ranks.stats': PAIRS, 'ranks.resist': { element: 'obj', status: 'obj' } },
    of: { ranks: { rank: 'num', stats: 'obj', sp: 'num', levels: 'num', curve: 'arr', face: '?str|null', resist: 'obj', evocation: 'obj|null', art: '?str|null' }, sources: { label: '!str', url: 'str', read: '*str' } },
  },
};
export const kindOf = path => Object.keys(TEMPLATES).find(k => TEMPLATES[k].files.test(path)) || null;
// 'type|null' with its mark -> { mark, type, nul }
export const spec = s => { const m = /^([!?*]?)(\w+)(\|null)?$/.exec(s); return { mark: m[1], type: m[2], nul: !!m[3] }; };
const EMPTY = { str: () => '', num: () => 0, bool: () => false, arr: () => [], obj: () => ({}), any: () => null, pair: () => [0, 0] };
function fields(rec, tpl) {
  for (const k in tpl) {
    const v = rec[k];
    if (v !== undefined && v !== null) {
      // a list where the page walks a list, an object where it reads one; anything else is kept as it is
      const t = spec(tpl[k]).type;
      if (((t === 'arr' || t === 'pair') && !Array.isArray(v)) || (t === 'obj' && (typeof v !== 'object' || Array.isArray(v)))) rec[k] = EMPTY[t]();
      continue;
    }
    const f = spec(tpl[k]);
    if (f.mark === '*') continue;
    if (v === undefined || !f.nul) rec[k] = f.nul ? null : EMPTY[f.type]();
  }
}
// a record as its page expects it: what is missing becomes empty. Records that follow the template stay as they are
export function fill(path, rec) {
  const T = rec && typeof rec === 'object' && !Array.isArray(rec) ? TEMPLATES[kindOf(path)] : null;
  if (!T) return rec;
  if (T.grouped) { for (const id in rec) if (rec[id] && typeof rec[id] === 'object') one(rec[id], T); return rec; } // many records in one file, by id
  return one(rec, T);
}
function one(rec, T) {
  fields(rec, T.fields);
  for (const k in T.of || {}) if (Array.isArray(rec[k])) { rec[k] = rec[k].filter(x => x && typeof x === 'object'); for (const x of rec[k]) fields(x, T.of[k]); }
  for (const k in T.within || {}) {
    const [a, b] = k.split('.');
    for (const x of b ? (Array.isArray(rec[a]) ? rec[a] : []) : [rec]) { const o = x[b || a]; if (o && typeof o === 'object' && !Array.isArray(o)) fields(o, T.within[k]); }
  }
  return rec;
}
