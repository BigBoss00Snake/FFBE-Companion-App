// skillkey.js: which of the data/skills files holds a skill. Shared by the page and tools/ffbe-skills.mjs.
export const BUCKETS = 128;
export function skillBucket(name) { let h = 7; for (const c of String(name)) h = (h * 31 + c.codePointAt(0)) % 1000003; return h % BUCKETS; }
// the game's own picture of a skill ("20" or a file's name); none: its kind's (l Limit Burst: the one icon the game has for all of them, m magic)
export const skillIcon = (n, k = '') => (n ? `assets/icons/cdn-${/^\d+$/.test(n) ? `ability_${n}` : n}.png` : k.includes('l') ? 'assets/icons/cdn-limit_00000.png' : k.includes('m') ? 'assets/img/icon-magic-attacker.webp' : 'assets/img/ability-54.webp');
export const skillHref = name => `#/skill/${encodeURIComponent(name)}`;
