// eo-cards.mjs: the vision cards only Exvius Offline has, in the same layout as every other card's file (used by ffbe-extras.mjs).
//   F_VISION_CARD_MST              stats (level 1, last level), last level
//   F_VISION_CARD_LV_ACQUIRE_MST   which ability at which level (1Zsh27mS)
//   F_VISION_CARD_ABILITY_ACT_COND which abilities work only for some units (a4hXTIm0), and its text "Requirement: … Category Unit"
//   the offline units' files       the EX step that gives the card (awaken › gives, tools/eo-units.mjs)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { skillReader } from './eo-skills.mjs';

const nd = f => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l)) : []);
const STAT = { em5hx4FX: 'HP', L0MX7edB: 'MP', o7Ynu1XP: 'ATK', '6tyb58Kc': 'DEF', Y9H6TWnv: 'MAG', sa8Ewx3H: 'SPR' };
const OWN = /^8731990\d\d$/;

export function offlineCards(ROOT) {
  const OFF = path.join(ROOT, 'tools', 'cache', 'offline'), GAME = path.join(ROOT, 'site', 'games', 'ffbe'), UN = path.join(GAME, 'data', 'offline', 'units');
  const T = f => nd(path.join(OFF, 'text', `${f}.ndjson`)), P = f => nd(path.join(OFF, 'packs', `${f}.ndjson`));
  const cards = T('F_VISION_CARD_MST').filter(r => OWN.test(r['5giCMUd2'])); if (!cards.length) return [];
  const text = f => new Map(T(f).map(r => [r.key.slice(r.key.lastIndexOf('_') + 1), r.v?.[0]]));
  const names = text('F_TEXT_VISION_CARD_NAME'), long = text('F_TEXT_VISION_CARD_EXPLAIN_LONG'), music = text('F_TEXT_VISION_CARD_BGM'), who = text('F_TEXT_VISION_CARD_ABILITY_ACT_COND');
  const levels = P('F_VISION_CARD_LV_ACQUIRE_MST'), conds = P('F_VISION_CARD_ABILITY_ACT_COND_MST'), skills = skillReader(ROOT);
  const pin = JSON.parse(readFileSync(path.join(ROOT, 'tools', 'exvius-offline.json'), 'utf8'));
  const units = (existsSync(UN) ? readdirSync(UN) : []).map(f => JSON.parse(readFileSync(path.join(UN, f), 'utf8'))).filter(u => !u.shiftOf);
  return cards.map(r => {
    const id = r['5giCMUd2'], only = new Map();
    for (const c of conds.filter(c => c['5giCMUd2'] === id)) for (const a of c.a4hXTIm0.split(',')) only.set(a, (who.get(id) || '').replace(/^Requirement:\s*/, '').replace(/\s*Category Unit$/, '') || 'some units');
    const from = units.flatMap(u => u.awaken.filter(a => a.gives?.includes(id)).map(a => ({ u, step: +a.to.replace(/\D/g, '') }))).filter((x, i, l) => l.findIndex(y => y.u === x.u && y.step === x.step) === i);
    const icon = ['webp', 'png'].map(e => `assets/visioncards/vc-${id}.${e}`).find(p => existsSync(path.join(GAME, p))) || null;
    return { id, name: names.get(id) || r.G4L0YIB2, nameJp: null, server: 'EO', icon,
      desc: (long.get(id) || '').split(/\s*(?=Lv\. \d+:)/)[0].trim() || null, // its text goes on with the abilities, listed below
      music: music.get(id) || null, maxLevel: +r.aU3o2D4t || 1, acquisition: from.length ? 'Unit awakening' : null,
      units: [...new Set(from.map(x => x.u))].map(u => ({ name: u.name, uid: u.id })),
      stats: Object.entries(STAT).map(([k, s]) => { const [min, max] = String(r[k]).split(',').map(Number); return { k: s, min: min || 0, max: max || 0 }; }).filter(x => x.min || x.max),
      skills: levels.filter(l => l['5giCMUd2'] === id).sort((a, b) => a['7wV3QZ80'] - b['7wV3QZ80']).flatMap(l => l['1Zsh27mS'].split(',').filter(Boolean).map(a => { const s = skills.ability(a), w = only.get(a);
        return { level: +l['7wV3QZ80'], name: (s.name || `Ability ${a}`).replace(/^\[VC\]\s*/, ''), effects: s.effects.map(e => { e = e.replace(/^Lv\. \d+:\s*/, ''); if (!w) return e;
          const x = e.startsWith(`${w} units `) ? e.slice(w.length + 7) : e; return `[${w}] ${x[0].toUpperCase()}${x.slice(1)}`; }) }; })), // (the mark says who already)
      how: [], get: from.map(({ u, step }) => ({ kind: 'awaken', uid: u.id, unit: u.name, icon: u.icon, step, n: 1, server: 'EO' })),
      sources: [{ label: `Exvius Offline ${pin.version} (its vision card, ability and EX tables, art)`, url: `https://github.com/${pin.repo}` }] };
  });
}
