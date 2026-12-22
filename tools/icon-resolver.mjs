// icon-resolver.mjs: find the game's own icon for an item, a key item or a name, from Exvius Offline's master tables and
// the end-of-service content-server dumps (tools/cache/cdn/x-gl, x-jp; see tools/ffbe-cdn.md).
//
// The chain (2026-12-10): an item's F_ITEM_MST row (tL6G9egd = item id) and a key item's F_IMPORTANT_ITEM_MST row
// (2dfixko3 = key item id) both name an image number (0HUPxDf1); F_ICON_MST maps that number to the icon's file name
// (qtkvrS60, e.g. item_1050414.png) and also carries the item's Japanese name (G4L0YIB2), which is how Japan-only shop
// currencies the datamine has no id for are matched. The file itself comes from the dumps, Global first, and is copied
// to site/games/ffbe/assets/icons/cdn-<file>, the name tools/ffbe-fill.mjs already uses.
// The three tables are fetched once into tools/cache/offline/text/ with tools/remote-zip.py (README, Exvius Offline).
import fs from 'node:fs';
import path from 'node:path';

export function iconResolver(ROOT) {
  const TXT = path.join(ROOT, 'tools', 'cache', 'offline', 'text');
  const X = ['x-eo', 'x-gl', 'x-jp'].map(d => path.join(ROOT, 'tools', 'cache', 'cdn', d));
  const ICONS = path.join(ROOT, 'site', 'games', 'ffbe', 'assets', 'icons');
  const nd = f => { try { return fs.readFileSync(path.join(TXT, f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; } };
  const have = X.map(d => new Set(fs.existsSync(d) ? fs.readdirSync(d) : []));
  const fileOfImage = new Map(), fileOfJp = new Map(), fileOfNorm = new Map(), famCount = new Map();
  // names compared without brackets, the "(仮称)" (working title) mark and spaces: "「決戦ノ斉歌」の討伐証" = "(仮称)決戦ノ斉歌の討伐証"
  const norm = jp => String(jp).replace(/[（(]仮称[)）]/g, '').replace(/[「」『』\s　]/g, '');
  // a family: the part after the last "」の" ("…」のメモリーフラグメント"), whose members share one icon
  const fam = jp => (String(jp).match(/」の([^」]+)$/) || [])[1] || null;
  for (const r of nd('F_ICON_MST.ndjson')) {
    if (!r.qtkvrS60) continue;
    fileOfImage.set(String(r['0HUPxDf1']), r.qtkvrS60);
    if (r.G4L0YIB2 && !fileOfJp.has(r.G4L0YIB2)) fileOfJp.set(r.G4L0YIB2, r.qtkvrS60);
    if (r.G4L0YIB2 && !fileOfNorm.has(norm(r.G4L0YIB2))) fileOfNorm.set(norm(r.G4L0YIB2), r.qtkvrS60);
    const f = r.G4L0YIB2 && fam(r.G4L0YIB2);
    if (f) { const c = famCount.get(f) || new Map(); c.set(r.qtkvrS60, (c.get(r.qtkvrS60) || 0) + 1); famCount.set(f, c); }
  }
  const imageOfItem = new Map(nd('F_ITEM_MST.ndjson').map(r => [String(r.tL6G9egd), String(r['0HUPxDf1'])]));
  const imageOfKey = new Map(nd('F_IMPORTANT_ITEM_MST.ndjson').map(r => [String(r['2dfixko3']), String(r['0HUPxDf1'])]));
  // English names (the offline app's text tables) -> item / key item ids, for records that kept only a name
  const idOf = (f, m = new Map()) => { for (const r of nd(f)) { const id = r.key.slice(r.key.lastIndexOf('_') + 1), n = r.v?.[0]; if (n && !m.has(n)) m.set(n, id); } return m; };
  const itemByName = idOf('F_TEXT_ITEM_NAME.ndjson'), keyByName = idOf('F_TEXT_IMPORTANT_ITEM_NAME.ndjson');
  const fallback = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'icon-fallbacks.json'), 'utf8')); } catch { return {}; } })();
  const copied = new Set();
  // an icon file name -> the site path of our copy (made on first use), or null when no dump has it
  const asset = file => {
    if (!file) return null;
    if (file.startsWith('assets/')) return file; // already one of the site's icons (icon-fallbacks.json)
    const i = have.findIndex(s => s.has(file));
    if (i < 0) return null;
    const out = `cdn-${file}`;
    if (!copied.has(out)) {
      if (!fs.existsSync(path.join(ICONS, out))) fs.copyFileSync(path.join(X[i], file), path.join(ICONS, out));
      copied.add(out);
    }
    return `assets/icons/${out}`;
  };
  return {
    item: id => asset(fileOfImage.get(imageOfItem.get(String(id).replace(/^[iem]/, '')))),
    keyItem: id => asset(fileOfImage.get(imageOfKey.get(String(id)))),
    jpName: jp => asset(fileOfJp.get(jp) || fileOfNorm.get(norm(jp))),
    // a member of a family whose own icon is unknown takes the family's most used icon (all Memory Fragments share one)
    family: jp => { const c = famCount.get(fam(jp)); return c ? asset([...c.entries()].sort((a, b) => b[1] - a[1])[0][0]) : null; },
    // an English name: the offline item of that name, else the key item of that name
    name: n => asset(fileOfImage.get(imageOfItem.get(itemByName.get(n)))) || asset(fileOfImage.get(imageOfKey.get(keyByName.get(n)))),
    // no icon of its own anywhere: a sibling's, the newest item of the same name without its bracketed edition that has one
    // ("SPECIAL Summon Ticket (June 2025)" takes another SPECIAL Summon Ticket's); the same rule the reward icons use
    sibling: n => {
      const base = String(n).replace(/\s*\([^()]*\)\s*$/, '').trim();
      if (!base || base.startsWith('_')) return null;
      const cands = base === n ? [] : [...itemByName.entries()].filter(([nm]) => nm === base || nm.startsWith(base + ' (')).sort((x, y) => +y[1] - +x[1]);
      for (const [, id] of cands) { const a = asset(fileOfImage.get(imageOfItem.get(id))); if (a) return a; }
      const suf = Object.keys(fallback._suffix || {}).filter(k => k !== '_about').sort((a, b) => b.length - a.length).find(k => base.endsWith(' ' + k) || base === k);
      const pre = Object.keys(fallback._prefix || {}).filter(k => k !== '_about').find(k => String(n).startsWith(k));
      return asset(fallback[base]) || asset(fallback[n]) || (suf ? asset(fallback._suffix[suf]) : null) || (pre ? asset(fallback._prefix[pre]) : null);
    },
    // a key item's English name by its id (records the offline build could only call "Item 70")
    keyName: id => { for (const [n, k] of keyByName) if (k === String(id)) return n; return null; },
    file: asset,
    stats: () => ({ images: fileOfImage.size, items: imageOfItem.size, keyItems: imageOfKey.size, copied: copied.size }),
  };
}
