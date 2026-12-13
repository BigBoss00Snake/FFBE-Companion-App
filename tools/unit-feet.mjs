// unit-feet.mjs: how far a form's feet are from the middle of its pictures (tools/ffbe-feet.py), for the unit file's form.
// feetOf(id, still) -> { x: { idle, anim, battle, still, k? } } in picture pixels, or {} when the feet are close enough to the
// middle that nobody would notice (under 5px). The page slides the unit by it, so it stands on the middle of its stand; the
// stand itself never moves (owner, 2026-12-12). k: drawn this much smaller, for the few whose weapon would then reach past
// the panel's edge or into the name.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const REACH = 165; // px from the stand's middle to the panel's edge (and to the name), at the size units are drawn
const size = w => Math.min(w * 2.4, 320) / w; // the same rule as animatedSprite in site/app/units.js

export function feetReader(root) {
  const f = path.join(root, 'tools', 'cache', 'unit-feet.json'), all = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
  return (id, still = `forms/${id}.png`) => {
    const poses = { idle: all[`idle/${id}.webp`], anim: all[`anim/${id}.webp`], battle: all[`battle/${id}.png`], still: all[still] };
    if (![poses.idle, poses.anim].some(x => x && Math.abs(x[0]) >= 5)) return {};
    const k = Math.min(1, ...Object.values(poses).filter(Boolean).flatMap(([x, , , w, l, r]) => [REACH / ((l + x) * size(w)), REACH / ((r - x) * size(w))]).filter(v => v > 0));
    return { x: { ...Object.fromEntries(Object.entries(poses).map(([p, v]) => [p, v?.[0] ?? 0])), ...(k < 0.99 ? { k: +k.toFixed(2) } : {}) } };
  };
}
